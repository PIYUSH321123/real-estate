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

  const { baseUrl, isLocalhost } = getServerAppBaseUrl();
  if (!baseUrl || (strict && isLocalhost)) {
    issues.push("APP_BASE_URL (or NEXT_PUBLIC_APP_URL)");
  }

  if (issues.length > 0) {
    if (strict) {
      throw new Error(
        `Invalid production environment configuration. Missing or invalid variables: ${issues.join(", ")}`
      );
    }
    console.warn(
      `[Env] Startup configuration check — missing or incomplete environment variable names: ${issues.join(", ")}`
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

export interface SetupChecklistItem {
  key: string;
  title: string;
  category: "Core & Domain" | "Telephony & WhatsApp" | "Marketing & AI" | "Storage & Security";
  status: "Configured" | "Partial" | "Missing";
  missingEnvVars: string[];
  requiredVars: string[];
  unlocks: string;
  relatedHref: string;
  isRequiredForProd: boolean;
}

export interface SetupChecklistReport {
  items: SetupChecklistItem[];
  summary: {
    total: number;
    configured: number;
    partial: number;
    missing: number;
  };
  environment: string;
}

/**
 * Generates an Admin Setup Checklist reporting ONLY variable names and status flags — never secret values.
 */
export function getSetupChecklist(): SetupChecklistReport {
  const { baseUrl, isLocalhost } = getServerAppBaseUrl();
  const baseUrlMissing: string[] = [];
  if (!baseUrl || isLocalhost) {
    if (!normalizeOptional(process.env.APP_BASE_URL)) baseUrlMissing.push("APP_BASE_URL");
    if (!normalizeOptional(process.env.NEXT_PUBLIC_APP_URL)) baseUrlMissing.push("NEXT_PUBLIC_APP_URL");
  }
  if (!normalizeOptional(process.env.NEXT_PUBLIC_ROOT_DOMAIN)) {
    baseUrlMissing.push("NEXT_PUBLIC_ROOT_DOMAIN");
  }

  const hasSoftphoneKey = Boolean(
    normalizeOptional(process.env.TWILIO_API_KEY_SID)?.startsWith("SK") ||
      normalizeOptional(process.env.TWILIO_API_KEY)?.startsWith("SK")
  );
  const hasSoftphoneSecret = Boolean(
    normalizeOptional(process.env.TWILIO_API_KEY_SECRET) ||
      normalizeOptional(process.env.TWILIO_API_SECRET)
  );
  const softphoneMissing: string[] = [];
  if (!normalizeOptional(process.env.TWILIO_ACCOUNT_SID)?.startsWith("AC")) softphoneMissing.push("TWILIO_ACCOUNT_SID");
  if (!hasSoftphoneKey) softphoneMissing.push("TWILIO_API_KEY_SID");
  if (!hasSoftphoneSecret) softphoneMissing.push("TWILIO_API_KEY_SECRET");
  if (!normalizeOptional(process.env.TWILIO_TWIML_APP_SID)?.startsWith("AP")) softphoneMissing.push("TWILIO_TWIML_APP_SID");

  const twilioCoreMissing = checkKeys([
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "TWILIO_PHONE_NUMBER",
  ]).missing;

  const whatsappMissing = checkKeys(["TWILIO_WHATSAPP_NUMBER"]).missing;
  const dltMissing = checkKeys([
    "TWILIO_DLT_ENTITY_ID",
    "TWILIO_DLT_SENDER_ID",
    "TWILIO_MESSAGING_SERVICE_SID",
  ]).missing;

  const metaMissing: string[] = [];
  if (!normalizeOptional(process.env.META_CLIENT_ID) && !normalizeOptional(process.env.META_APP_ID)) {
    metaMissing.push("META_CLIENT_ID");
  }
  if (!normalizeOptional(process.env.META_CLIENT_SECRET) && !normalizeOptional(process.env.META_APP_SECRET)) {
    metaMissing.push("META_CLIENT_SECRET");
  }
  if (!normalizeOptional(process.env.META_REDIRECT_URI)) metaMissing.push("META_REDIRECT_URI");
  if (!normalizeOptional(process.env.INTEGRATION_ENCRYPTION_KEY)) metaMissing.push("INTEGRATION_ENCRYPTION_KEY");
  if (!normalizeOptional(process.env.META_WEBHOOK_VERIFY_TOKEN)) metaMissing.push("META_WEBHOOK_VERIFY_TOKEN");

  const aiMissing: string[] = [];
  const hasLlm = Boolean(
    normalizeOptional(process.env.GEMINI_API_KEY) ||
      normalizeOptional(process.env.GEMINI_API_KEYS) ||
      normalizeOptional(process.env.OPENAI_API_KEY) ||
      normalizeOptional(process.env.LLM_API_KEY) ||
      normalizeOptional(process.env.GROQ_API_KEY)
  );
  const hasStt = Boolean(normalizeOptional(process.env.DEEPGRAM_API_KEY) || normalizeOptional(process.env.STT_API_KEY));
  const hasTts = Boolean(
    normalizeOptional(process.env.ELEVENLABS_API_KEY) ||
      normalizeOptional(process.env.SARVAM_API_KEY) ||
      normalizeOptional(process.env.TTS_API_KEY)
  );
  if (!hasLlm) aiMissing.push("GEMINI_API_KEY");
  if (!hasStt) aiMissing.push("DEEPGRAM_API_KEY");
  if (!hasTts) aiMissing.push("SARVAM_API_KEY / ELEVENLABS_API_KEY");

  const storageMissing: string[] = [];
  if (!normalizeOptional(process.env.SUPABASE_URL) && !normalizeOptional(process.env.NEXT_PUBLIC_SUPABASE_URL)) {
    storageMissing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (!normalizeOptional(process.env.SUPABASE_SECRET_KEY) && !normalizeOptional(process.env.SUPABASE_SERVICE_ROLE_KEY)) {
    storageMissing.push("SUPABASE_SECRET_KEY");
  }

  const securityMissing: string[] = [];
  const jwt = normalizeOptional(process.env.JWT_SECRET);
  if (!jwt || isWeakJwtSecret(jwt)) securityMissing.push("JWT_SECRET");
  if (!normalizeOptional(process.env.TURNSTILE_SECRET_KEY)) securityMissing.push("TURNSTILE_SECRET_KEY");
  if (!normalizeOptional(process.env.UPSTASH_REDIS_REST_URL)) securityMissing.push("UPSTASH_REDIS_REST_URL");
  if (!normalizeOptional(process.env.UPSTASH_REDIS_REST_TOKEN)) securityMissing.push("UPSTASH_REDIS_REST_TOKEN");

  const toStatus = (missing: string[], totalVars: number): "Configured" | "Partial" | "Missing" => {
    if (missing.length === 0) return "Configured";
    if (missing.length < totalVars) return "Partial";
    return "Missing";
  };

  const items: SetupChecklistItem[] = [
    {
      key: "app_base_url",
      title: "Production Base URL & Multi-Tenant Domain",
      category: "Core & Domain",
      status: toStatus(baseUrlMissing, 3),
      missingEnvVars: baseUrlMissing,
      requiredVars: ["APP_BASE_URL", "NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_ROOT_DOMAIN"],
      unlocks: "Production QR codes, buyer consent request links, document upload links, and tenant subdomains.",
      relatedHref: "/lead-sources",
      isRequiredForProd: true,
    },
    {
      key: "twilio_core",
      title: "Twilio Voice & PSTN Click-to-Call",
      category: "Telephony & WhatsApp",
      status: toStatus(twilioCoreMissing, 3),
      missingEnvVars: twilioCoreMissing,
      requiredVars: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_PHONE_NUMBER"],
      unlocks: "Live outbound PSTN Click-to-Call bridging and webhook status callbacks.",
      relatedHref: "/calls",
      isRequiredForProd: true,
    },
    {
      key: "twilio_softphone",
      title: "Browser WebRTC Softphone Token",
      category: "Telephony & WhatsApp",
      status: toStatus(softphoneMissing, 4),
      missingEnvVars: softphoneMissing,
      requiredVars: ["TWILIO_ACCOUNT_SID", "TWILIO_API_KEY_SID", "TWILIO_API_KEY_SECRET", "TWILIO_TWIML_APP_SID"],
      unlocks: "Direct browser microphone calling from Leads and Calls hub.",
      relatedHref: "/calls",
      isRequiredForProd: false,
    },
    {
      key: "twilio_whatsapp",
      title: "WhatsApp Business Messaging",
      category: "Telephony & WhatsApp",
      status: toStatus(whatsappMissing, 1),
      missingEnvVars: whatsappMissing,
      requiredVars: ["TWILIO_WHATSAPP_NUMBER"],
      unlocks: "Pre-approved template dispatch, Smart Match alerts, Document upload nudges, and Loan quote sharing.",
      relatedHref: "/whatsapp",
      isRequiredForProd: false,
    },
    {
      key: "twilio_dlt",
      title: "TRAI India DLT SMS Registration",
      category: "Telephony & WhatsApp",
      status: toStatus(dltMissing, 3),
      missingEnvVars: dltMissing,
      requiredVars: ["TWILIO_DLT_ENTITY_ID", "TWILIO_DLT_SENDER_ID", "TWILIO_MESSAGING_SERVICE_SID"],
      unlocks: "DLT-compliant transactional & service SMS delivery inside India.",
      relatedHref: "/compliance",
      isRequiredForProd: false,
    },
    {
      key: "meta_oauth",
      title: "Meta Lead Ads OAuth & Webhooks",
      category: "Marketing & AI",
      status: toStatus(metaMissing, 5),
      missingEnvVars: metaMissing,
      requiredVars: [
        "META_CLIENT_ID",
        "META_CLIENT_SECRET",
        "META_REDIRECT_URI",
        "INTEGRATION_ENCRYPTION_KEY",
        "META_WEBHOOK_VERIFY_TOKEN",
      ],
      unlocks: "Live Facebook/Instagram Lead Ads OAuth connection and real-time webhook lead sync.",
      relatedHref: "/lead-sources",
      isRequiredForProd: false,
    },
    {
      key: "ai_voice",
      title: "AI Voice Qualification Studio (LLM / STT / TTS)",
      category: "Marketing & AI",
      status: toStatus(aiMissing, 3),
      missingEnvVars: aiMissing,
      requiredVars: ["GEMINI_API_KEY", "DEEPGRAM_API_KEY", "SARVAM_API_KEY / ELEVENLABS_API_KEY"],
      unlocks: "Real-time AI voice qualification, Deepgram transcription, and Indian dialect TTS playback.",
      relatedHref: "/ai-voice",
      isRequiredForProd: false,
    },
    {
      key: "document_storage",
      title: "Private Document Vault Storage",
      category: "Storage & Security",
      status: toStatus(storageMissing, 2),
      missingEnvVars: storageMissing,
      requiredVars: ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"],
      unlocks: "Private Supabase Storage uploads and short-lived signed KYC document downloads.",
      relatedHref: "/documents",
      isRequiredForProd: true,
    },
    {
      key: "security_ratelimit",
      title: "Auth Signing, Turnstile CAPTCHA & Redis Rate Limit",
      category: "Storage & Security",
      status: toStatus(securityMissing, 4),
      missingEnvVars: securityMissing,
      requiredVars: ["JWT_SECRET", "TURNSTILE_SECRET_KEY", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
      unlocks: "Distributed serverless rate limits, production bot verification, and session integrity.",
      relatedHref: "/data-backup",
      isRequiredForProd: true,
    },
  ];

  const configured = items.filter((i) => i.status === "Configured").length;
  const partial = items.filter((i) => i.status === "Partial").length;
  const missing = items.filter((i) => i.status === "Missing").length;

  return {
    items,
    summary: { total: items.length, configured, partial, missing },
    environment: process.env.NODE_ENV || "development",
  };
}
