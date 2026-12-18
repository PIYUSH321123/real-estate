import { z } from "zod";

/**
 * Single configurable MahaRERA agent registration regex.
 * Applied after trimming, uppercasing, and stripping spaces/dashes.
 */
export const MAHARERA_AGENT_REGEX = /^[A-Z]\d{8,14}$/;

/**
 * Standard 15-character Indian GSTIN regex.
 */
export const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/**
 * Indian phone number in +91 + 10 digits format (after stripping spaces/hyphens).
 */
export const INDIA_PHONE_REGEX = /^\+91\d{10}$/;

/**
 * Indian outbound Caller ID (+91 DID, mobile, or TRAI 1600-series transactional prefix).
 */
export const INDIA_CALLER_ID_REGEX = /^\+91(?:[6-9]\d{9}|1600\d{6,8}|[1-9]\d{9})$/;

const GSTIN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function normalizeMahaRera(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, "");
}

export function normalizeGstin(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function normalizeIndiaPhone(value: string): string {
  return value.trim().replace(/[\s-]+/g, "");
}

/**
 * Validates standard Indian GSTIN mod-36 check digit (15th character).
 */
export function verifyGstinChecksum(rawGstin: string): boolean {
  const gstin = normalizeGstin(rawGstin);
  if (!GSTIN_REGEX.test(gstin)) return false;

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const codePoint = GSTIN_ALPHABET.indexOf(gstin[i]);
    if (codePoint < 0) return false;
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }
  const expectedIndex = (36 - (sum % 36)) % 36;
  return GSTIN_ALPHABET[expectedIndex] === gstin[14];
}

export const AgencyProfileSchema = z
  .object({
    legalName: z
      .string()
      .trim()
      .min(2, "Registered legal entity name must be at least 2 characters.")
      .max(160, "Legal name cannot exceed 160 characters."),
    reraNumber: z
      .string()
      .transform((v) => normalizeMahaRera(v))
      .refine((v) => v === "" || MAHARERA_AGENT_REGEX.test(v), {
        message: "MahaRERA No. must start with a letter followed by 8–14 digits (e.g. A52100012345).",
      }),
    gstin: z
      .string()
      .transform((v) => normalizeGstin(v))
      .refine((v) => v === "" || (GSTIN_REGEX.test(v) && verifyGstinChecksum(v)), {
        message: "Enter a valid 15-character GSTIN passing checksum (e.g. 27ABCDE1234F1Z5).",
      }),
    principalBroker: z
      .string()
      .trim()
      .max(120, "Principal broker name cannot exceed 120 characters.")
      .refine((v) => v === "" || v.length >= 2, {
        message: "Principal broker name must be at least 2 characters when provided.",
      }),
    phone: z
      .string()
      .transform((v) => normalizeIndiaPhone(v))
      .refine((v) => v === "" || INDIA_PHONE_REGEX.test(v), {
        message: "Official phone must be in +91XXXXXXXXXX format (+91 followed by 10 digits).",
      }),
    email: z
      .string()
      .trim()
      .max(160, "Email cannot exceed 160 characters.")
      .refine((v) => v === "" || z.string().email().safeParse(v).success, {
        message: "Enter a valid official email address.",
      }),
    address: z
      .string()
      .trim()
      .max(500, "Office HQ address cannot exceed 500 characters.")
      .refine((v) => v === "" || v.length >= 5, {
        message: "Office HQ address must be at least 5 characters when provided.",
      }),
    autoWatermarkRera: z.boolean(),
    defaultLanguage: z.enum(["en", "hi", "mr"]),
    outboundCallerId: z
      .string()
      .optional()
      .default("")
      .transform((v) => normalizeIndiaPhone(v))
      .refine((v) => v === "" || INDIA_CALLER_ID_REGEX.test(v), {
        message: "Caller ID must be in +91XXXXXXXXXX or +911600XXXXXX format.",
      }),
  })
  .strict();

export type AgencyProfileData = z.infer<typeof AgencyProfileSchema>;

export const DEFAULT_AGENCY_PROFILE: AgencyProfileData = {
  legalName: "",
  reraNumber: "",
  gstin: "",
  principalBroker: "",
  phone: "",
  email: "",
  address: "",
  autoWatermarkRera: true,
  defaultLanguage: "en",
  outboundCallerId: "",
};
