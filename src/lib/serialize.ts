/**
 * Recursively converts BigInt (to Number within safe integer range, else string)
 * and Date (to ISO string) so NextResponse.json() never throws on BigInt values.
 * Does NOT patch BigInt.prototype.toJSON globally.
 */
export function toJsonSafe<T>(value: T): T {
  if (typeof value === "bigint") {
    if (
      value >= BigInt(Number.MIN_SAFE_INTEGER) &&
      value <= BigInt(Number.MAX_SAFE_INTEGER)
    ) {
      return Number(value) as unknown as T;
    }
    return value.toString() as unknown as T;
  }

  if (value instanceof Date) {
    return value.toISOString() as unknown as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => toJsonSafe(item)) as unknown as T;
  }

  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = toJsonSafe(v);
      }
    }
    return out as T;
  }

  return value;
}
