/**
 * UUID generation and collision-safe slug utilities for properties and agent mini-sites.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function generateUuid(): string {
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  // Fallback RFC 4122 v4 generator for environments without crypto.randomUUID
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isUuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return UUID_REGEX.test(value.trim());
}

export function slugifyText(input: string, fallback = "item"): string {
  const cleaned = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  return cleaned || fallback;
}

export function normalizeEditableSlug(input: string): string {
  return slugifyText(input, "");
}

export function generateUniqueSlug(
  baseText: string,
  existingSlugs: Iterable<string>,
  fallbackPrefix = "listing"
): string {
  const existing = new Set(Array.from(existingSlugs, (s) => s.toLowerCase().trim()));
  const base = slugifyText(baseText, fallbackPrefix);

  if (!existing.has(base)) {
    return base;
  }

  let counter = 2;
  while (existing.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}
