import { maskPhoneNumber } from "@/lib/auth/rbac";

export const TIMELINE_ACTIVITY_TYPES = [
  "call",
  "whatsapp",
  "site_visit",
  "note",
  "stage_change",
  "brochure_view",
  "task",
] as const;

export const LOGGABLE_ACTIVITY_TYPES = [
  "call",
  "note",
  "site_visit",
  "whatsapp",
] as const;

export type LoggableActivityType = (typeof LOGGABLE_ACTIVITY_TYPES)[number];

export const ACTIVITY_KPI_TOOLTIPS = {
  CALLS: "Total 'call' LeadActivity records matching your tenant, role access, and selected date range.",
  WHATSAPP: "Total 'whatsapp' LeadActivity records matching your tenant, role access, and selected date range.",
  SITE_VISITS: "Total 'site_visit' LeadActivity records matching your tenant, role access, and selected date range.",
  STAGE_CHANGES: "Total 'stage_change' LeadActivity records matching your tenant, role access, and selected date range.",
} as const;

const INDIA_MOBILE_GLOBAL_REGEX = /(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g;

/**
 * Redacts phone numbers inside free-text notes/descriptions using `maskPhoneNumber`.
 */
export function redactPhonesInText(text: string): string {
  if (!text) return text;
  return text.replace(INDIA_MOBILE_GLOBAL_REGEX, (match) => {
    const digits = match.replace(/\D/g, "");
    const normalized = digits.length === 10 ? `+91${digits}` : `+${digits}`;
    return maskPhoneNumber(normalized);
  });
}

/**
 * Recursively masks phone numbers inside AuditLog.changes JSON values.
 */
export function redactPhonesInJson(value: unknown): unknown {
  if (typeof value === "string") {
    return redactPhonesInText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactPhonesInJson(item));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (
        typeof v === "string" &&
        /phone|mobile|contact|caller/i.test(k) &&
        /\d{6,}/.test(v)
      ) {
        out[k] = maskPhoneNumber(v);
      } else {
        out[k] = redactPhonesInJson(v);
      }
    }
    return out;
  }
  return value;
}

/**
 * Parses an IST YYYY-MM-DD boundary date string safely.
 */
export function parseIstDateBoundary(
  dateStr: string | null | undefined,
  endOfDay: boolean
): Date | undefined {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) return undefined;
  const iso = `${dateStr.trim()}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+05:30`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

/**
 * Validates an activity timestamp (`occurredAt`). Rejects invalid dates, dates older than 5 years,
 * and any future timestamp (+2 min clock skew tolerance).
 */
export function validateOccurredAt(
  rawIso?: string | null,
  nowMs = Date.now()
): { valid: boolean; date: Date; error?: string } {
  if (!rawIso || rawIso.trim() === "") {
    return { valid: true, date: new Date(nowMs) };
  }
  const parsed = new Date(rawIso.trim());
  if (Number.isNaN(parsed.getTime())) {
    return { valid: false, date: new Date(nowMs), error: "Invalid activity date/time." };
  }
  const maxAllowedMs = nowMs + 2 * 60 * 1000;
  if (parsed.getTime() > maxAllowedMs) {
    return {
      valid: false,
      date: parsed,
      error: "Activity date/time cannot be in the future.",
    };
  }
  const minAllowedMs = nowMs - 5 * 365 * 24 * 3600 * 1000;
  if (parsed.getTime() < minAllowedMs) {
    return {
      valid: false,
      date: parsed,
      error: "Activity date/time is too far in the past.",
    };
  }
  return { valid: true, date: parsed };
}

/**
 * Decodes an opaque cursor `"<iso>|<id>"` cleanly.
 */
export function decodeTimeCursor(cursorRaw?: string | null): { createdAt: Date; id: string } | null {
  if (!cursorRaw || !cursorRaw.includes("|")) return null;
  const [iso, id] = cursorRaw.split("|");
  if (!iso || !id || id.length > 64) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return { createdAt: dt, id };
}

export function encodeTimeCursor(createdAt: Date, id: string): string {
  return `${createdAt.toISOString()}|${id}`;
}
