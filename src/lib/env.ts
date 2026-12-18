import { z } from "zod";
import { isPlaceholderValue, isWeakJwtSecret } from "@/lib/auth/jwt-secret";

/**
 * Runtime environment schema for PropPilot Real Estate CRM.
 * Distinguishes core platform requirements from optional integration providers
 * so local/demo deployments fall back gracefully while production readiness
 * checks report exact missing keys.
 */
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Core App & Multi-Tenancy
  APP_BASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NEXT_PUBLIC_PRODUCTION_URL: z.string().url().optional(),
  NEXT_PUBLIC_ROOT_DOMAIN: z.string().min(1).optional(),
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default("Real Estate CRM"),
  NEXT_PUBLIC_LEGAL_ENTITY: z.string().min(1).default("Real Estate Advisory"),
  NEXT_PUBLIC_TAGLINE: z.string().min(1).default("Real Estate Sales & Advisory Platform"),
  NEXT_PUBLIC_CITY: z.string().min(1).default("Pune"),
  NEXT_PUBLIC_FAMILIES_GUIDED: z.coerce.number().int().min(0).default(0),
  NEXT_PUBLIC_FREE_CAB: z.string().default("false"),
  NEXT_PUBLIC_DEFAULT_TENANT_SLUG: z.string().default(""),
  NEXT_PUBLIC_SUPPORT_EMAIL: z.string().default(""),
  NEXT_PUBLIC_SUPPORT_PHONE: z.string().default(""),
  NEXT_PUBLIC_SUPPORT_PHONE_DISPLAY: z.string().default(""),
  NEXT_PUBLIC_WHATSAPP_PHONE: z.string().default(""),
  NEXT_PUBLIC_RERA_ID: z.string().default(""),
  NEXT_PUBLIC_RERA_AUTHORITY: z.string().default("MahaRERA"),
  NEXT_PUBLIC_RERA_URL: z.string().default("https://maharerait.maharashtra.gov.in/"),
  NEXT_PUBLIC_BROKERAGE_BADGE: z.string().default("Direct Inventory"),
  NEXT_PUBLIC_BROKERAGE_CLAIM: z.string().default("Direct Developer Inventory"),
  NEXT_PUBLIC_OFFICE_LINE1: z.string().default(""),
  NEXT_PUBLIC_OFFICE_LINE2: z.string().default(""),
  NEXT_PUBLIC_OFFICE_LOCALITY: z.string().default(""),
  NEXT_PUBLIC_OFFICE_STATE: z.string().default(""),
  NEXT_PUBLIC_OFFICE_PINCODE: z.string().default(""),
  NEXT_PUBLIC_OFFICE_MAPS_URL: z.string().default(""),
  API_BASE_URL: z.string().url().optional(),

  // Security & Auth
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  INTEGRATION_ENCRYPTION_KEY: z.string().min(32).optional(),
  TURNSTILE_SECRET_KEY: z.string().min(1).optional(),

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
  SUPABASE_DOCS_BUCKET: z.string().min(1).default("crm-documents"),
  SUPABASE_JWKS_URL: z.string().url().optional(),

  // Twilio India Telephony & DLT
  TWILIO_ACCOUNT_SID: z.string().startsWith("AC").optional(),
  TWILIO_AUTH_TOKEN: z.string().min(1).optional(),
  TWILIO_VERIFY_SERVICE_SID: z.string().startsWith("VA").optional(),
  TWILIO_PHONE_NUMBER: z.string().min(1).optional(),
  TWILIO_WHATSAPP_NUMBER: z.string().min(1).optional(),
  TWILIO_API_KEY: z.string().startsWith("SK").optional(),
  TWILIO_API_KEY_SID: z.string().startsWith("SK").optional(),
  TWILIO_API_SECRET: z.string().min(1).optional(),
  TWILIO_API_KEY_SECRET: z.string().min(1).optional(),
  TWILIO_TWIML_APP_SID: z.string().startsWith("AP").optional(),
  TWILIO_DLT_ENTITY_ID: z.string().min(1).optional(),
  TWILIO_DLT_SENDER_ID: z.string().min(1).optional(),
  TWILIO_MESSAGING_SERVICE_SID: z.string().startsWith("MG").optional(),
  ALLOWED_CALL_COUNTRIES: z.string().default("IN"),
  TELEPHONY_COMPANY_DAILY_CAP: z.coerce.number().int().positive().default(100),
  TELEPHONY_USER_HOURLY_LIMIT: z.coerce.number().int().positive().default(20),
  COMPLIANCE_MIN_ANSWER_RATE_PCT: z.coerce.number().min(0).max(100).default(20),
  COMPLIANCE_MAX_BLOCK_RATE_PCT: z.coerce.number().min(0).max(100).default(10),
  COMPLIANCE_CALL_METRICS_WINDOW_DAYS: z.coerce.number().int().positive().default(30),

  // Meta Lead Ads OAuth
  META_CLIENT_ID: z.string().min(1).optional(),
  META_CLIENT_SECRET: z.string().min(1).optional(),
  META_APP_ID: z.string().min(1).optional(),
  META_APP_SECRET: z.string().min(1).optional(),
  META_REDIRECT_URI: z.string().url().optional(),
  META_WEBHOOK_VERIFY_TOKEN: z.string().min(1).optional(),

  // AI Voice Qualification Studio Providers
  AI_VOICE_USER_RATE_LIMIT: z.coerce.number().int().positive().default(30),
  STT_PROVIDER: z.string().min(1).optional(),
  STT_API_KEY: z.string().min(1).optional(),
  // Optional override ("gemini" | "openai" | "groq"); auto-detected when omitted
  LLM_PROVIDER: z.string().min(1).optional(),
  LLM_API_KEY: z.string().min(1).optional(),
  TTS_PROVIDER: z.string().min(1).optional(),
  TTS_API_KEY: z.string().min(1).optional(),
  // OPENAI_API_KEY is optional (Gemini via GEMINI_API_KEY / GEMINI_API_KEYS / AIza... is supported directly)
  OPENAI_API_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_API_KEYS: z.string().min(1).optional(),
  // Optional Gemini model override (defaults to "gemini-3.8-flash")
  GEMINI_MODEL: z.string().min(1).optional(),
  GROQ_API_KEY: z.string().min(1).optional(),
  DEEPGRAM_API_KEY: z.string().min(1).optional(),
  DEEPGRAM_TTS_MODEL: z.string().min(1).optional(),
  ELEVENLABS_API_KEY: z.string().min(1).optional(),
  ELEVENLABS_VOICE_ID: z.string().min(1).optional(),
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
  if (isPlaceholderValue(trimmed)) {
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
    "NEXT_PUBLIC_APP_URL",
  ]);
  const hasSoftphoneKey = Boolean(
    normalizeOptional(process.env.TWILIO_API_KEY_SID) ||
      normalizeOptional(process.env.TWILIO_API_KEY)
  );
  const hasSoftphoneSecret = Boolean(
    normalizeOptional(process.env.TWILIO_API_KEY_SECRET) ||
      normalizeOptional(process.env.TWILIO_API_SECRET)
  );
  const softphoneMissing: string[] = [];
  if (!normalizeOptional(process.env.TWILIO_ACCOUNT_SID)) softphoneMissing.push("TWILIO_ACCOUNT_SID");
  if (!hasSoftphoneKey) softphoneMissing.push("TWILIO_API_KEY_SID");
  if (!hasSoftphoneSecret) softphoneMissing.push("TWILIO_API_KEY_SECRET");
  if (!normalizeOptional(process.env.TWILIO_TWIML_APP_SID)) softphoneMissing.push("TWILIO_TWIML_APP_SID");
  const twilioSoftphone: EnvSubsystemStatus = {
    configured: softphoneMissing.length === 0,
    mode:
      softphoneMissing.length === 0
        ? "live"
        : softphoneMissing.length < 4
          ? "partial"
          : "mock",
    missingKeys: softphoneMissing,
  };
  const twilioDltSms = buildStatus(["TWILIO_DLT_ENTITY_ID", "TWILIO_DLT_SENDER_ID"]);

  const hasMetaId = Boolean(normalizeOptional(process.env.META_CLIENT_ID));
  const hasMetaSecret = Boolean(normalizeOptional(process.env.META_CLIENT_SECRET));
  const hasEncryptionKey = Boolean(normalizeOptional(process.env.INTEGRATION_ENCRYPTION_KEY));
  const metaMissing: string[] = [];
  if (!hasMetaId) metaMissing.push("META_CLIENT_ID");
  if (!hasMetaSecret) metaMissing.push("META_CLIENT_SECRET");
  if (!normalizeOptional(process.env.META_REDIRECT_URI)) metaMissing.push("META_REDIRECT_URI");
  if (!hasEncryptionKey) metaMissing.push("INTEGRATION_ENCRYPTION_KEY");

  const metaAds: EnvSubsystemStatus = {
    configured: metaMissing.length === 0,
    mode: metaMissing.length === 0 ? "live" : hasMetaId || hasMetaSecret ? "partial" : "mock",
    missingKeys: metaMissing,
  };

  const hasLlm = Boolean(
    normalizeOptional(process.env.LLM_API_KEY) ||
      normalizeOptional(process.env.OPENAI_API_KEY) ||
      normalizeOptional(process.env.GEMINI_API_KEY) ||
      normalizeOptional(process.env.GEMINI_API_KEYS) ||
      normalizeOptional(process.env.GROQ_API_KEY)
  );
  const hasStt = Boolean(
    normalizeOptional(process.env.STT_API_KEY) ||
      normalizeOptional(process.env.DEEPGRAM_API_KEY)
  );
  const hasTts = Boolean(
    normalizeOptional(process.env.TTS_API_KEY) ||
      normalizeOptional(process.env.ELEVENLABS_API_KEY) ||
      normalizeOptional(process.env.SARVAM_API_KEY)
  );
  const aiMissing: string[] = [];
  if (!hasLlm) aiMissing.push("LLM_API_KEY | OPENAI_API_KEY | GEMINI_API_KEY | GEMINI_API_KEYS | GROQ_API_KEY");
  if (!hasStt) aiMissing.push("STT_API_KEY | DEEPGRAM_API_KEY");
  if (!hasTts) aiMissing.push("TTS_API_KEY | ELEVENLABS_API_KEY | SARVAM_API_KEY");

  const aiVoiceStudio: EnvSubsystemStatus = {
    configured: aiMissing.length === 0,
    mode: aiMissing.length === 0 ? "live" : hasLlm || hasStt || hasTts ? "partial" : "mock",
    missingKeys: aiMissing,
  };

  const warnings: string[] = [];
  const jwt = normalizeOptional(process.env.JWT_SECRET);
  if (!jwt || isWeakJwtSecret(jwt)) {
    warnings.push("JWT_SECRET should be a strong random string of at least 32 characters.");
  }
  if (process.env.NODE_ENV === "production" && !normalizeOptional(process.env.SUPER_ADMIN_PASSWORD)) {
    warnings.push("SUPER_ADMIN_PASSWORD is not explicitly set; set a strong password for production.");
  }

  const productionReady =
    database.configured &&
    security.configured &&
    supabaseApi.configured &&
    twilioVoice.configured &&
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
 * Validates core and production-required environment variables without exposing secret values.
 * In production (or when `strict: true`), throws with the missing/invalid variable NAMES.
 * In development/test, logs a warning and returns the validation issues.
 */
export function validateEnv(options: { strict?: boolean } = {}) {
  const isProd = process.env.NODE_ENV === "production";
  const strict = options.strict ?? isProd;
  const issues: string[] = [];

  const rawAppBaseUrl =
    normalizeOptional(process.env.APP_BASE_URL) ||
    normalizeOptional(process.env.NEXT_PUBLIC_PRODUCTION_URL) ||
    normalizeOptional(process.env.NEXT_PUBLIC_APP_URL);
  if (
    !rawAppBaseUrl ||
    rawAppBaseUrl.includes("localhost") ||
    rawAppBaseUrl.includes("127.0.0.1")
  ) {
    issues.push("APP_BASE_URL");
  }

  if (!normalizeOptional(process.env.DATABASE_URL)) {
    issues.push("DATABASE_URL");
  }

  const jwtRaw = normalizeOptional(process.env.JWT_SECRET);
  if (!jwtRaw || isWeakJwtSecret(jwtRaw)) {
    issues.push("JWT_SECRET (missing, weak/default, or < 32 chars)");
  }

  const hasSupabaseUrl = Boolean(
    normalizeOptional(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
      normalizeOptional(process.env.SUPABASE_URL)
  );
  if (!hasSupabaseUrl) {
    issues.push("NEXT_PUBLIC_SUPABASE_URL | SUPABASE_URL");
  }

  const hasSupabaseAnon = Boolean(
    normalizeOptional(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
      normalizeOptional(process.env.SUPABASE_PUBLISHABLE_KEY)
  );
  if (!hasSupabaseAnon) {
    issues.push("NEXT_PUBLIC_SUPABASE_ANON_KEY | SUPABASE_PUBLISHABLE_KEY");
  }

  const hasSupabaseSecret = Boolean(
    normalizeOptional(process.env.SUPABASE_SECRET_KEY) ||
      normalizeOptional(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
  if (!hasSupabaseSecret) {
    issues.push("SUPABASE_SECRET_KEY | SUPABASE_SERVICE_ROLE_KEY");
  }

  const twilioSid = normalizeOptional(process.env.TWILIO_ACCOUNT_SID);
  if (!twilioSid || !twilioSid.startsWith("AC")) {
    issues.push("TWILIO_ACCOUNT_SID");
  }
  if (!normalizeOptional(process.env.TWILIO_AUTH_TOKEN)) {
    issues.push("TWILIO_AUTH_TOKEN");
  }
  if (
    !normalizeOptional(process.env.TWILIO_PHONE_NUMBER) &&
    !normalizeOptional(process.env.TWILIO_VERIFY_SERVICE_SID)
  ) {
    issues.push("TWILIO_PHONE_NUMBER (or TWILIO_VERIFY_SERVICE_SID)");
  }

  const rawApiKeySid =
    normalizeOptional(process.env.TWILIO_API_KEY_SID) ||
    normalizeOptional(process.env.TWILIO_API_KEY);
  if (rawApiKeySid && !rawApiKeySid.startsWith("SK")) {
    issues.push("TWILIO_API_KEY_SID (must start with SK)");
  }

  const adminEmail = normalizeOptional(process.env.SUPER_ADMIN_EMAIL);
  if (!adminEmail || !z.string().email().safeParse(adminEmail).success) {
    issues.push("SUPER_ADMIN_EMAIL");
  }
  const adminPassword = normalizeOptional(process.env.SUPER_ADMIN_PASSWORD);
  if (!adminPassword || adminPassword.length < 8) {
    issues.push("SUPER_ADMIN_PASSWORD");
  }

  if (issues.length > 0) {
    if (strict) {
      throw new Error(
        `Invalid production environment configuration. Missing or invalid variables: ${issues.join(", ")}`
      );
    }
    console.warn(
      `[Env] Non-production startup warning — missing or incomplete environment variables: ${issues.join(", ")}`
    );
  }

  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success && strict) {
    const schemaIssues = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .filter(Boolean);
    if (schemaIssues.length > 0) {
      throw new Error(
        `Invalid environment configuration schema fields: ${Array.from(new Set(schemaIssues)).join(", ")}`
      );
    }
  }

  return { valid: issues.length === 0 && parsed.success, issues, parsed };
}

/**
 * Resolves the canonical server base URL for shareable QR codes and webhook URLs.
 * Prefers APP_BASE_URL -> NEXT_PUBLIC_PRODUCTION_URL -> NEXT_PUBLIC_APP_URL -> "".
 */
export function getServerAppBaseUrl(): {
  baseUrl: string;
  isLocalhost: boolean;
  sourceEnvKey: "APP_BASE_URL" | "NEXT_PUBLIC_PRODUCTION_URL" | "NEXT_PUBLIC_APP_URL" | "none";
} {
  const candidates: Array<{
    key: "APP_BASE_URL" | "NEXT_PUBLIC_PRODUCTION_URL" | "NEXT_PUBLIC_APP_URL";
    value: string | undefined;
  }> = [
    { key: "APP_BASE_URL", value: normalizeOptional(process.env.APP_BASE_URL) },
    {
      key: "NEXT_PUBLIC_PRODUCTION_URL",
      value: normalizeOptional(process.env.NEXT_PUBLIC_PRODUCTION_URL),
    },
    { key: "NEXT_PUBLIC_APP_URL", value: normalizeOptional(process.env.NEXT_PUBLIC_APP_URL) },
  ];

  for (const item of candidates) {
    if (item.value) {
      const cleaned = item.value.replace(/\/+$/, "");
      const isLocalhost =
        cleaned.includes("localhost") || cleaned.includes("127.0.0.1");
      return {
        baseUrl: cleaned,
        isLocalhost,
        sourceEnvKey: item.key,
      };
    }
  }

  return {
    baseUrl: "",
    isLocalhost: true,
    sourceEnvKey: "none",
  };
}
