import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES } from "@/lib/auth/rbac";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import {
  DEFAULT_AI_VOICE_SETTINGS,
  findUnknownMergeTags,
  GREETING_MAX_LENGTH,
  OBJECTION_MAX_LENGTH,
} from "@/lib/ai-voice/defaults";
import { getAiVoiceProviderConfig } from "@/lib/services/ai-voice-qualification";

const aiVoiceSettingsSchema = z
  .object({
    greetingScript: z.string().trim().min(1).max(GREETING_MAX_LENGTH),
    objectionNotes: z.string().trim().max(OBJECTION_MAX_LENGTH),
    qualifyBhk: z.boolean(),
    qualifyBudget: z.boolean(),
    qualifyPurpose: z.boolean(),
    qualifyTimeline: z.boolean(),
    qualifyFinancing: z.boolean(),
    qualifySiteVisit: z.boolean(),
  })
  .strict();

export async function GET() {
  try {
    const session = await requireRole(...CANONICAL_ROLES);

    const rate = await checkScopedRateLimit({
      scope: "ai_voice_settings_get",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: 60,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many requests. Wait a moment." },
        { status: 429 }
      );
    }

    const row = await db.aiVoiceSettings.findUnique({
      where: { companyId: session.companyId },
      select: {
        greetingScript: true,
        objectionNotes: true,
        qualifyBhk: true,
        qualifyBudget: true,
        qualifyPurpose: true,
        qualifyTimeline: true,
        qualifyFinancing: true,
        qualifySiteVisit: true,
        updatedAt: true,
      },
    });

    const ttsCfg = getAiVoiceProviderConfig().tts;
    const ttsCapabilities = {
      provider: ttsCfg.provider,
      configured: ttsCfg.configured,
      supportsPace:
        ttsCfg.configured && (ttsCfg.provider === "elevenlabs" || ttsCfg.provider === "sarvam"),
    };

    if (!row) {
      return NextResponse.json({
        success: true,
        settings: DEFAULT_AI_VOICE_SETTINGS,
        isCustom: false,
        ttsCapabilities,
      });
    }

    return NextResponse.json({
      success: true,
      settings: {
        greetingScript: row.greetingScript,
        objectionNotes: row.objectionNotes,
        qualifyBhk: row.qualifyBhk,
        qualifyBudget: row.qualifyBudget,
        qualifyPurpose: row.qualifyPurpose,
        qualifyTimeline: row.qualifyTimeline,
        qualifyFinancing: row.qualifyFinancing,
        qualifySiteVisit: row.qualifySiteVisit,
      },
      updatedAt: row.updatedAt.toISOString(),
      isCustom: true,
      ttsCapabilities,
    });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("[AI Voice Settings GET Error]:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Failed to load voice script settings." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);

    const rate = await checkScopedRateLimit({
      scope: "ai_voice_settings_put",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: 30,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many requests. Wait a moment." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = aiVoiceSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid script settings. Check greeting/objection length limits.",
        },
        { status: 400 }
      );
    }

    const unknownTags = findUnknownMergeTags(
      parsed.data.greetingScript,
      parsed.data.objectionNotes
    );
    if (unknownTags.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Unsupported merge tags: ${unknownTags.join(", ")}. Allowed tags: {lead_name}, {property_name}.`,
        },
        { status: 400 }
      );
    }

    const saved = await db.aiVoiceSettings.upsert({
      where: { companyId: session.companyId },
      update: {
        greetingScript: parsed.data.greetingScript,
        objectionNotes: parsed.data.objectionNotes,
        qualifyBhk: parsed.data.qualifyBhk,
        qualifyBudget: parsed.data.qualifyBudget,
        qualifyPurpose: parsed.data.qualifyPurpose,
        qualifyTimeline: parsed.data.qualifyTimeline,
        qualifyFinancing: parsed.data.qualifyFinancing,
        qualifySiteVisit: parsed.data.qualifySiteVisit,
      },
      create: {
        companyId: session.companyId,
        greetingScript: parsed.data.greetingScript,
        objectionNotes: parsed.data.objectionNotes,
        qualifyBhk: parsed.data.qualifyBhk,
        qualifyBudget: parsed.data.qualifyBudget,
        qualifyPurpose: parsed.data.qualifyPurpose,
        qualifyTimeline: parsed.data.qualifyTimeline,
        qualifyFinancing: parsed.data.qualifyFinancing,
        qualifySiteVisit: parsed.data.qualifySiteVisit,
      },
      select: {
        greetingScript: true,
        objectionNotes: true,
        qualifyBhk: true,
        qualifyBudget: true,
        qualifyPurpose: true,
        qualifyTimeline: true,
        qualifyFinancing: true,
        qualifySiteVisit: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      settings: {
        greetingScript: saved.greetingScript,
        objectionNotes: saved.objectionNotes,
        qualifyBhk: saved.qualifyBhk,
        qualifyBudget: saved.qualifyBudget,
        qualifyPurpose: saved.qualifyPurpose,
        qualifyTimeline: saved.qualifyTimeline,
        qualifyFinancing: saved.qualifyFinancing,
        qualifySiteVisit: saved.qualifySiteVisit,
      },
      updatedAt: saved.updatedAt.toISOString(),
      isCustom: true,
    });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("[AI Voice Settings PUT Error]:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Failed to save voice script settings." },
      { status: 500 }
    );
  }
}
