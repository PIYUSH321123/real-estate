/**
 * Server-side phone masking helper.
 * Example: "+919890145210" -> "+91 98XXX XX210"
 */
export function maskPhone(phone?: string | null): string {
  if (!phone) return "";
  const cleaned = phone.trim();
  if (cleaned.length <= 6) return "******";

  if (cleaned.startsWith("+91")) {
    const digits = cleaned.slice(3).replace(/\D/g, "");
    if (digits.length === 10) {
      return `+91 ${digits.slice(0, 2)}XXX XX${digits.slice(-3)}`;
    }
  }

  const visibleStart = cleaned.slice(0, Math.min(4, cleaned.length));
  const visibleEnd = cleaned.slice(-3);
  return `${visibleStart}*****${visibleEnd}`;
}
