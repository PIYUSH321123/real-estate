export const KNOWN_WEAK_JWT_SECRETS = new Set([
  "proppilot_real_estate_crm_jwt_secret_key_2026_super_secure",
  "secret",
  "changeme",
  "default_secret",
  "jwt_secret",
  "dev_secret",
  "supersecret",
  "your-jwt-secret",
]);

export function isPlaceholderValue(value: string): boolean {
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  return (
    !trimmed ||
    trimmed.includes("[YOUR-PASSWORD]") ||
    trimmed.includes("[PROJECT_REF]") ||
    trimmed.includes("REPLACE_WITH_") ||
    trimmed.includes("_your_") ||
    lower.startsWith("your_") ||
    lower.startsWith("your-") ||
    trimmed.startsWith("ACxxxx") ||
    trimmed.startsWith("SKxxxx") ||
    trimmed.startsWith("APxxxx") ||
    trimmed.startsWith("VAxxxx") ||
    trimmed.includes("XXXXXXXX")
  );
}

export function isWeakJwtSecret(secret?: string): boolean {
  if (!secret) return true;
  const trimmed = secret.trim();
  if (trimmed.length < 32) return true;
  if (isPlaceholderValue(trimmed)) return true;
  if (KNOWN_WEAK_JWT_SECRETS.has(trimmed)) return true;
  return false;
}

/**
 * Returns the HS256 JWT signing secret string, failing closed in production when
 * missing, placeholder, default, or shorter than 32 characters.
 */
export function getRequiredJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || isPlaceholderValue(secret)) {
    throw new Error("JWT_SECRET environment variable is required");
  }
  if (process.env.NODE_ENV === "production" && isWeakJwtSecret(secret)) {
    throw new Error(
      "JWT_SECRET is weak or uses a known default in production (must be >= 32 random characters)"
    );
  }
  return secret;
}

export function getJwtSecretBytes(): Uint8Array {
  return new TextEncoder().encode(getRequiredJwtSecret());
}

/**
 * Non-throwing lookup for middleware/proxy: returns null (fail-closed) when
 * JWT_SECRET is missing or insecure in production.
 */
export function tryGetJwtSecretBytes(): Uint8Array | null {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || isPlaceholderValue(secret)) return null;
  if (process.env.NODE_ENV === "production" && isWeakJwtSecret(secret)) {
    return null;
  }
  return new TextEncoder().encode(secret);
}
