import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES } from "@/lib/auth/rbac";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import {
  AiVoiceConfigError,
  AiVoiceQualificationEngine,
  ExtractedBantEntities,
  getAiVoiceProviderConfig,
} from "@/lib/services/ai-voice-qualification";
import { COMPLIANCE_THRESHOLDS, getIstDate } from "@/lib/services/compliance-gate";
import { evaluateServerCompliance } from "@/lib/services/compliance-server";

const simulateSchema = z
  .object({
    personaId: z.string().trim().max(64).optional(),
    language: z.string().trim().max(32).optional(),
    userMessage: z.string().trim().min(1).max(2000),
    history: z
      .array(
        z
          .object({
            speaker: z.enum(["ai", "user"]),
            text: z.string().max(2000),
            time: z.string().max(64).optional(),
            timestamp: z.string().max(64).optional(),
          })
          .strict()
      )
      .max(20)
      .optional(),
    existingEntities: z
      .object({
        bhk: z.string().max(64).optional(),
        locality: z.string().max(120).optional(),
        budget: z.string().max(64).optional(),
        purpose: z.string().max(120).optional(),
        timeline: z.string().max(120).optional(),
        loanNeeded: z.string().max(120).optional(),
        siteVisitSlot: z.string().max(120).optional(),
        score: z.number().min(0).max(100).optional(),
        isQualified: z.boolean().optional(),
        recommendedAction: z
          .enum([
            "Schedule Site Visit",
            "Send WhatsApp Brochure",
            "Follow-up Next Week",
            "Disqualify",
          ])
          .optional(),
      })
      .strict()
      .optional(),
    leadId: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    const providerConfig = getAiVoiceProviderConfig();

    if (process.env.NODE_ENV === "production" && !providerConfig.llm.configured) {
      return NextResponse.json(
        { success: false, code: "AI_VOICE_UNCONFIGURED", error: "AI voice not configured" },
        { status: 503 }
      );
    }

    const maxRequests =
      Number.parseInt(process.env.AI_VOICE_USER_RATE_LIMIT || "30", 10) || 30;
    const rate = await checkScopedRateLimit({
      scope: "ai_voice_simulate",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: maxRequests,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Rate limit exceeded. Please try again in a few minutes." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = simulateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid AI voice simulation payload." },
        { status: 400 }
      );
    }

    const {
      personaId = "hindi-female",
      language = "Hindi",
      userMessage,
      history = [],
      existingEntities = {},
      leadId,
    } = parsed.data;

    // Enforce TRAI compliance gate & calling window before starting AI qualification
    if (leadId) {
      const targetLead = await db.lead.findFirst({
        where: { id: leadId, companyId: session.companyId },
        select: { id: true, name: true, mobile: true, phoneE164: true, contactId: true },
      });
      if (!targetLead) {
        return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
      }

      const compliance = await evaluateServerCompliance({
        companyId: session.companyId,
        phoneE164: targetLead.phoneE164 || targetLead.mobile,
        contactId: targetLead.contactId || targetLead.id,
        contactName: targetLead.name,
        leadId: targetLead.id,
        channel: "call",
        purpose: "service",
        triggeredBy: "AI Voice Qualification",
      });
      if (!compliance.allowed) {
        return NextResponse.json(
          {
            success: false,
            code: compliance.decision === "Deferred" ? "COMPLIANCE_DEFERRED" : "COMPLIANCE_BLOCKED",
            error: compliance.reason,
            checks: compliance.checks,
          },
          { status: 403 }
        );
      }
    } else if (process.env.NODE_ENV === "production") {
      const ist = getIstDate();
      if (
        ist.hours < COMPLIANCE_THRESHOLDS.IST_WINDOW_START_HOUR ||
        ist.hours >= COMPLIANCE_THRESHOLDS.IST_WINDOW_END_HOUR
      ) {
        return NextResponse.json(
          {
            success: false,
            code: "COMPLIANCE_DEFERRED",
            error: `Outside calling window (${ist.timeString}); permitted 09:00–21:00 IST`,
          },
          { status: 403 }
        );
      }
    }

    const turnResult = await AiVoiceQualificationEngine.generateQualificationTurn({
      personaId,
      language,
      userMessage,
      history,
      leadId,
      companyId: session.companyId,
      existingEntities: existingEntities as Partial<ExtractedBantEntities>,
    });

    if (leadId) {
      const fullTranscript = [
        ...history.map((h) => `${h.speaker.toUpperCase()}: ${h.text}`),
        `USER: ${userMessage}`,
        `AI: ${turnResult.aiResponse}`,
      ].join("\n");

      await AiVoiceQualificationEngine.persistQualificationOutcome(
        leadId,
        session.companyId,
        turnResult.entities,
        fullTranscript
      );
    }

    return NextResponse.json({
      success: true,
      aiResponse: turnResult.aiResponse,
      entities: turnResult.entities,
      provider: turnResult.provider,
      mock: turnResult.mock,
      timestamp: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    });
  } catch (error: unknown) {
    if (error instanceof AiVoiceConfigError) {
      return NextResponse.json(
        { success: false, code: "AI_VOICE_UNCONFIGURED", error: error.message },
        { status: 503 }
      );
    }
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    if (error instanceof Error && error.message === "Lead not found in company") {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }
    console.error("[AI Voice Simulate Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process turn" },
      { status: 500 }
    );
  }
}
