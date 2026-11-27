/**
 * Normalizes Indian phone numbers to the canonical last 10 digits.
 * Strips country codes (+91, 0, 91), spaces, dashes, parentheses.
 */
export function normalizePhone(raw: string): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  // Return the last 10 digits
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

/**
 * Normalizes phone numbers strictly into E.164 standard format (+91XXXXXXXXXX for India).
 * Example: "98123 45678" -> "+919812345678"
 * Example: "+91 98123 45678" -> "+919812345678"
 */
export function toE164(raw: string): string {
  if (!raw) return "";
  const cleaned = raw.trim();
  // If already starts with +, clean internal spaces and dashes
  if (cleaned.startsWith("+")) {
    const countryPlus = cleaned.slice(1).replace(/\D/g, "");
    return `+${countryPlus}`;
  }
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return `+91${digits.slice(1)}`;
  }
  return digits.length > 0 ? `+${digits}` : "";
}

/**
 * Formats a 10-digit Indian mobile number for presentation.
 * Example: "9890145210" -> "+91 98901 45210"
 */
export function formatPhoneDisplay(raw: string): string {
  const norm = normalizePhone(raw);
  if (norm.length !== 10) return raw;
  return `+91 ${norm.slice(0, 5)} ${norm.slice(5)}`;
}

/**
 * Validates whether a normalized string is a valid 10-digit Indian mobile number.
 * Valid Indian mobiles start with 6, 7, 8, or 9.
 */
export function isValidIndianMobile(raw: string): boolean {
  const norm = normalizePhone(raw);
  return /^[6-9]\d{9}$/.test(norm);
}
