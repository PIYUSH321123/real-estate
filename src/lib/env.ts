import { z } from "zod";

/**
 * Runtime environment schema for PropPilot Real Estate CRM.
 * Distinguishes core platform requirements from optional integration providers
 * so local/demo deployments fall back gracefully while production readiness
 * checks report exact missing keys.
 */
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Core App & Multi-Tenancy
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NEXT_PUBLIC_ROOT_DOMAIN: z.string().min(1).optional(),
  NEXT_PUBLIC_APP_NAME: z.string().min(1).optional(),
  API_BASE_URL: z.string().url().optional(),

  // Security & Auth
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),

  // Super Admin Bootstrap
  SUPER_ADMIN_NAME: z.string().min(1).optional(),
  SUPER_ADMIN_EMAIL: z.string().email().optional(),
  SUPER_ADMIN_PASSWORD: z.string().min(6).optional(),

  // Supabase PostgreSQL (Prisma)
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: z.string().min(1).optional(),

  // Supabase Client / Storage / Auth
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_JWKS_URL: z.string().url().optional(),

  // Twilio India Telephony & DLT
  TWILIO_ACCOUNT_SID: z.string().startsWith("AC").optional(),
  TWILIO_AUTH_TOKEN: z.string().min(1).optional(),
  TWILIO_PHONE_NUMBER: z.string().min(1).optional(),
  TWILIO_WHATSAPP_NUMBER: z.string().min(1).optional(),
  TWILIO_API_KEY: z.string().startsWith("SK").optional(),
  TWILIO_API_SECRET: z.string().min(1).optional(),
  TWILIO_TWIML_APP_SID: z.string().startsWith("AP").optional(),
  TWILIO_DLT_ENTITY_ID: z.string().min(1).optional(),
  TWILIO_DLT_SENDER_ID: z.string().min(1).optional(),

  // Meta Lead Ads OAuth
  META_CLIENT_ID: z.string().min(1).optional(),
  META_CLIENT_SECRET: z.string().min(1).optional(),
  META_APP_ID: z.string().min(1).optional(),
  META_APP_SECRET: z.string().min(1).optional(),
  META_REDIRECT_URI: z.string().url().optional(),
  META_WEBHOOK_VERIFY_TOKEN: z.string().min(1).optional(),

  // AI Voice Qualification Studio Providers
  OPENAI_API_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GROQ_API_KEY: z.string().min(1).optional(),
  DEEPGRAM_API_KEY: z.string().min(1).optional(),
  ELEVENLABS_API_KEY: z.string().min(1).optional(),
  SARVAM_API_KEY: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export interface EnvSubsystemStatus {
  configured: boolean;
  mode: "live" | "partial" | "mock";
  missingKeys: string[];
}

export interface EnvReadinessReport {
  environment: string;
  productionReady: boolean;
  warnings: string[];
  subsystems: {
    database: EnvSubsystemStatus;
    security: EnvSubsystemStatus;
    multiTenant: EnvSubsystemStatus;
    supabaseApi: EnvSubsystemStatus;
    twilioVoice: EnvSubsystemStatus;
    twilioSoftphone: EnvSubsystemStatus;
    twilioDltSms: EnvSubsystemStatus;
    metaAds: EnvSubsystemStatus;
    aiVoiceStudio: EnvSubsystemStatus;
  };
}

function normalizeOptional(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.includes("[YOUR-PASSWORD]") ||
    trimmed.includes("[PROJECT_REF]") ||
    trimmed.includes("REPLACE_WITH_") ||
    trimmed.startsWith("ACxxxx") ||
    trimmed.startsWith("SKxxxx") ||
    trimmed.startsWith("APxxxx")
  ) {
    return undefined;
  }
  return trimmed;
}

function checkKeys(keys: string[]): { present: string[]; missing: string[] } {
  const present: string[] = [];
  const missing: string[] = [];
  for (const key of keys) {
    if (normalizeOptional(process.env[key])) {
      present.push(key);
    } else {
      missing.push(key);
    }
  }
  return { present, missing };
}

function buildStatus(keys: string[], minRequiredForPartial = 1): EnvSubsystemStatus {
  const { present, missing } = checkKeys(keys);
  if (missing.length === 0) {
    return { configured: true, mode: "live", missingKeys: [] };
  }
  if (present.length >= minRequiredForPartial) {
    return { configured: false, mode: "partial", missingKeys: missing };
  }
  return { configured: false, mode: "mock", missingKeys: missing };
}

/**
 * Evaluates all environment subsystems without leaking secret values.
 */
export function getEnvReadinessReport(): EnvReadinessReport {
  const database = buildStatus(["DATABASE_URL", "DIRECT_URL"]);
  const security = buildStatus(["JWT_SECRET"]);
  const multiTenant = buildStatus(["NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_ROOT_DOMAIN"]);

  const hasSupabaseUrl = Boolean(
    normalizeOptional(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
      normalizeOptional(process.env.SUPABASE_URL)
  );
  const hasSupabaseAnon = Boolean(
    normalizeOptional(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
      normalizeOptional(process.env.SUPABASE_PUBLISHABLE_KEY)
  );
  const hasSupabaseSecret = Boolean(
    normalizeOptional(process.env.SUPABASE_SECRET_KEY) ||
      normalizeOptional(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
  const supabaseMissing: string[] = [];
  if (!hasSupabaseUrl) supabaseMissing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!hasSupabaseAnon) supabaseMissing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!hasSupabaseSecret) supabaseMissing.push("SUPABASE_SECRET_KEY");

  const supabaseApi: EnvSubsystemStatus = {
    configured: supabaseMissing.length === 0,
    mode:
      supabaseMissing.length === 0
        ? "live"
        : hasSupabaseUrl
          ? "partial"
          : "mock",
    missingKeys: supabaseMissing,
  };

  const twilioVoice = buildStatus([
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "TWILIO_PHONE_NUMBER",
  ]);
  const twilioSoftphone = buildStatus([
    "TWILIO_API_KEY",
    "TWILIO_API_SECRET",
    "TWILIO_TWIML_APP_SID",
  ]);
  const twilioDltSms = buildStatus(["TWILIO_DLT_ENTITY_ID", "TWILIO_DLT_SENDER_ID"]);

  const hasMetaId = Boolean(
    normalizeOptional(process.env.META_CLIENT_ID) || normalizeOptional(process.env.META_APP_ID)
  );
  const hasMetaSecret = Boolean(
    normalizeOptional(process.env.META_CLIENT_SECRET) ||
      normalizeOptional(process.env.META_APP_SECRET)
  );
  const metaMissing: string[] = [];
  if (!hasMetaId) metaMissing.push("META_CLIENT_ID");
  if (!hasMetaSecret) metaMissing.push("META_CLIENT_SECRET");
  if (!normalizeOptional(process.env.META_REDIRECT_URI)) metaMissing.push("META_REDIRECT_URI");

  const metaAds: EnvSubsystemStatus = {
    configured: metaMissing.length === 0,
    mode: metaMissing.length === 0 ? "live" : hasMetaId || hasMetaSecret ? "partial" : "mock",
    missingKeys: metaMissing,
  };

  const hasLlm = Boolean(
    normalizeOptional(process.env.OPENAI_API_KEY) ||
      normalizeOptional(process.env.GEMINI_API_KEY) ||
      normalizeOptional(process.env.GROQ_API_KEY)
  );
  const hasStt = Boolean(normalizeOptional(process.env.DEEPGRAM_API_KEY));
  const hasTts = Boolean(
    normalizeOptional(process.env.ELEVENLABS_API_KEY) ||
      normalizeOptional(process.env.SARVAM_API_KEY)
  );
  const aiMissing: string[] = [];
  if (!hasLlm) aiMissing.push("OPENAI_API_KEY | GEMINI_API_KEY | GROQ_API_KEY");
  if (!hasStt) aiMissing.push("DEEPGRAM_API_KEY");
  if (!hasTts) aiMissing.push("ELEVENLABS_API_KEY | SARVAM_API_KEY");

  const aiVoiceStudio: EnvSubsystemStatus = {
    configured: aiMissing.length === 0,
    mode: aiMissing.length === 0 ? "live" : hasLlm || hasStt || hasTts ? "partial" : "mock",
    missingKeys: aiMissing,
  };

  const warnings: string[] = [];
  const jwt = normalizeOptional(process.env.JWT_SECRET);
  if (!jwt || jwt.length < 32) {
    warnings.push("JWT_SECRET should be a random string of at least 32 characters.");
  }
  if (
    process.env.NODE_ENV === "production" &&
    jwt === "proppilot_real_estate_crm_jwt_secret_key_2026_super_secure"
  ) {
    warnings.push("Default development JWT_SECRET is active in production; rotate it immediately.");
  }
  if (process.env.NODE_ENV === "production" && !normalizeOptional(process.env.SUPER_ADMIN_PASSWORD)) {
    warnings.push("SUPER_ADMIN_PASSWORD is not explicitly set; set a strong password for production.");
  }

  const productionReady =
    database.configured &&
    security.configured &&
    multiTenant.configured &&
    warnings.length === 0;

  return {
    environment: process.env.NODE_ENV || "development",
    productionReady,
    warnings,
    subsystems: {
      database,
      security,
      multiTenant,
      supabaseApi,
      twilioVoice,
      twilioSoftphone,
      twilioDltSms,
      metaAds,
      aiVoiceStudio,
    },
  };
}

/**
 * Validates core environment variables via Zod. Throws only when `strict` is true.
 */
export function validateEnv(options: { strict?: boolean } = {}) {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success && options.strict) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid production environment configuration: ${formatted}`);
  }
  return parsed;
}
