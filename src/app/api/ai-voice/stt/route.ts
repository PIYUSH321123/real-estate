import { NextRequest, NextResponse } from "next/server";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES } from "@/lib/auth/rbac";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { createSttProvider } from "@/lib/services/ai-voice-qualification";

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);

    const maxRequests =
      Number.parseInt(process.env.AI_VOICE_USER_RATE_LIMIT || "30", 10) || 30;
    const rate = await checkScopedRateLimit({
      scope: "ai_voice_stt",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: maxRequests,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Rate limit exceeded. Please wait before transcribing more audio." },
        { status: 429 }
      );
    }

    const stt = createSttProvider();
    if (!stt) {
      return NextResponse.json(
        {
          success: false,
          code: "AI_VOICE_STT_UNCONFIGURED",
          error: "STT provider is not configured (set DEEPGRAM_API_KEY or STT_API_KEY).",
        },
        { status: 503 }
      );
    }

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json(
        { success: false, error: "Multipart form data with audio file is required." },
        { status: 400 }
      );
    }

    const audioEntry = formData.get("audio");
    const languageEntry = formData.get("language");
    const language =
      typeof languageEntry === "string" && languageEntry.trim()
        ? languageEntry.trim().slice(0, 32)
        : "English";

    if (!(audioEntry instanceof Blob) || audioEntry.size === 0) {
      return NextResponse.json(
        { success: false, error: "Non-empty audio recording is required." },
        { status: 400 }
      );
    }

    if (audioEntry.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { success: false, error: "Audio recording exceeds 5 MB limit." },
        { status: 413 }
      );
    }

    const audioBuffer = await audioEntry.arrayBuffer();
    const mimeType = audioEntry.type || "audio/webm";
    const { transcript } = await stt.transcribe({
      audio: audioBuffer,
      mimeType,
      language,
    });

    return NextResponse.json({
      success: true,
      transcript,
      provider: stt.name,
    });
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("[AI Voice STT Error]:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Failed to transcribe audio." },
      { status: 502 }
    );
  }
}
