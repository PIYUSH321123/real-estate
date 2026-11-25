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
