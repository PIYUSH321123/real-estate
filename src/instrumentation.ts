export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      return;
    }

    const { validateEnv } = await import("@/lib/env");
    validateEnv();

    if (process.env.NODE_ENV !== "production") {
      const { getAiVoiceProviderConfig } = await import(
        "@/lib/services/ai-voice-qualification"
      );
      getAiVoiceProviderConfig();
    }

    const { bootstrapSuperAdmin } = await import("@/lib/bootstrap");
    await bootstrapSuperAdmin();
  }
}
