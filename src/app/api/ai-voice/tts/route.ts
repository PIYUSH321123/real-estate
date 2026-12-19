import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES } from "@/lib/auth/rbac";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { createTtsProvider } from "@/lib/services/ai-voice-qualification";

const ttsRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(1500),
    language: z.string().trim().max(32).optional(),
    personaId: z.string().trim().max(64).optional(),
    voiceId: z.string().trim().max(64).optional(),
    pace: z.number().min(0.7).max(1.5).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);

    const maxRequests =
      Number.parseInt(process.env.AI_VOICE_USER_RATE_LIMIT || "30", 10) || 30;
    const rate = await checkScopedRateLimit({
      scope: "ai_voice_tts",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: maxRequests,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Rate limit exceeded. Please wait before synthesizing more audio." },
        { status: 429 }
      );
    }

    const tts = createTtsProvider();
    if (!tts) {
      return NextResponse.json(
        {
          success: false,
          code: "AI_VOICE_TTS_UNCONFIGURED",
          error:
            "TTS provider is not configured (set TTS_API_KEY, ELEVENLABS_API_KEY, or SARVAM_API_KEY).",
        },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = ttsRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid TTS payload." },
        { status: 400 }
      );
    }

    const { text, language = "Hindi", voiceId, pace } = parsed.data;
    const result = await tts.synthesize({
      text,
      language,
      voiceId,
      pace,
    });

    return NextResponse.json({
      success: true,
      audioBase64: result.audioBase64,
      mimeType: result.mimeType,
      provider: tts.name,
    });
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("[AI Voice TTS Error]:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Failed to synthesize speech." },
      { status: 502 }
    );
  }
}
