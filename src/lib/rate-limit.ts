import { headers } from "next/headers";
import db from "@/lib/db";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(key: string, maxAttempts: number, windowSeconds: number): Promise<RateLimitResult>;
}

/**
 * Validates basic IPv4/IPv6 syntax to prevent arbitrary header string injection.
 */
function sanitizeIpCandidate(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  if (/^[0-9a-fA-F:.]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * Extracts a trusted client IP from request headers without trusting spoofable
 * client-supplied leftmost `x-forwarded-for` values.
 *
 * Order of precedence on Vercel / reverse proxies:
 * 1. `x-vercel-forwarded-for` (set by Vercel Edge proxy, overwrites client header)
 * 2. `cf-connecting-ip` (set by Cloudflare Edge)
 * 3. `x-real-ip` (set by trusted reverse proxy)
 * 4. Rightmost entry in `x-forwarded-for` (appended by the trusted edge proxy,
 *    immune to prepended spoofed client IPs)
 */
export function extractTrustedClientIp(getHeader: (name: string) => string | null | undefined): string {
  const vercelIp = sanitizeIpCandidate(getHeader("x-vercel-forwarded-for")?.split(",").pop());
  if (vercelIp) return vercelIp;

  const cfIp = sanitizeIpCandidate(getHeader("cf-connecting-ip"));
  if (cfIp) return cfIp;

  const realIp = sanitizeIpCandidate(getHeader("x-real-ip"));
  if (realIp) return realIp;

  const forwarded = getHeader("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      const candidate = sanitizeIpCandidate(parts[i]);
      if (candidate) return candidate;
    }
  }

  return "unknown";
}

/**
 * Extracts trusted client IP inside Next.js Server Actions & Route Handlers.
 */
export async function getActionClientIp(): Promise<string> {
  try {
    const h = await headers();
    return extractTrustedClientIp((name) => h.get(name));
  } catch {
    return "unknown";
  }
}

/**
 * Upstash Redis REST sliding/fixed-window rate limiter (`UPSTASH_REDIS_REST_URL` +
 * `UPSTASH_REDIS_REST_TOKEN`). Works across serverless/edge instances with zero extra packages.
 */
export class UpstashRedisRateLimiter implements RateLimiter {
  constructor(
    private readonly url: string,
    private readonly token: string
  ) {}

  async consume(key: string, maxAttempts: number, windowSeconds: number): Promise<RateLimitResult> {
    const endpoint = `${this.url.replace(/\/$/, "")}/pipeline`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, windowSeconds, "NX"],
        ["TTL", key],
      ]),
    });

    if (!res.ok) {
      throw new Error(`Upstash Redis HTTP ${res.status}`);
    }

    const data = (await res.json()) as Array<{ result?: number; error?: string }>;
    const count = Number(data?.[0]?.result ?? 0);
    const ttl = Number(data?.[2]?.result ?? windowSeconds);
    const retryAfterSeconds = ttl > 0 ? ttl : windowSeconds;

    if (count > maxAttempts) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - count),
      retryAfterSeconds: 0,
    };
  }
}

let hasWarnedInMemoryFallback = false;

/**
 * DEV-ONLY IN-MEMORY FALLBACK RATE LIMITER.
 * NOT SAFE FOR MULTI-INSTANCE SERVERLESS PRODUCTION — configure
 * `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for production deployments.
 */
export class InMemoryDevRateLimiter implements RateLimiter {
  private readonly store = new Map<string, { count: number; resetAt: number }>();

  async consume(key: string, maxAttempts: number, windowSeconds: number): Promise<RateLimitResult> {
    if (process.env.NODE_ENV === "production" && !hasWarnedInMemoryFallback) {
      hasWarnedInMemoryFallback = true;
      console.warn(
        "[RateLimit] WARNING: Using in-memory dev fallback rate limiter in production. Configure UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN."
      );
    }

    const now = Date.now();
    const existing = this.store.get(key);
    if (!existing || existing.resetAt <= now) {
      this.store.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
      return {
        allowed: true,
        remaining: Math.max(0, maxAttempts - 1),
        retryAfterSeconds: 0,
      };
    }

    if (existing.count >= maxAttempts) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - existing.count),
      retryAfterSeconds: 0,
    };
  }
}

const devFallbackLimiter = new InMemoryDevRateLimiter();

export function getRateLimiter(): RateLimiter {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    return new UpstashRedisRateLimiter(url, token);
  }
  return devFallbackLimiter;
}

export function resetDevRateLimiterForTests(): void {
  if (process.env.NODE_ENV !== "production") {
    (devFallbackLimiter as unknown as { store: Map<string, unknown> }).store.clear();
  }
}

export async function checkScopedRateLimit(options: {
  scope: string;
  key: string;
  ipAddress?: string;
  maxAttempts: number;
  windowMinutes: number;
}): Promise<RateLimitResult> {
  const { scope, key, maxAttempts, windowMinutes } = options;
  const windowSeconds = Math.max(1, Math.round(windowMinutes * 60));
  const redisKey = `rl:${scope}:${key.slice(0, 200)}`;
  const limiter = getRateLimiter();

  try {
    return await limiter.consume(redisKey, maxAttempts, windowSeconds);
  } catch (err) {
    console.warn(`[RateLimit:${scope}] Primary limiter failed; using dev fallback:`, err);
    return devFallbackLimiter.consume(redisKey, maxAttempts, windowSeconds);
  }
}

/**
 * Enforces BOTH per-IP AND per-identifier limits independently so attackers cannot
 * bypass per-IP+email buckets by rotating either email or spoofed headers.
 */
export async function checkLoginRateLimit(options: {
  scope: "company_login" | "super_admin_login" | "patient_login" | "otp_verify";
  identifier: string;
  ipAddress: string;
  maxAttempts: number;
  windowMinutes: number;
}): Promise<RateLimitResult> {
  const normalizedId = options.identifier.toLowerCase().trim() || "anonymous";
  const normalizedIp = options.ipAddress || "unknown";

  const [ipRes, idRes] = await Promise.all([
    checkScopedRateLimit({
      scope: `${options.scope}:ip`,
      key: normalizedIp,
      ipAddress: normalizedIp,
      maxAttempts: options.maxAttempts,
      windowMinutes: options.windowMinutes,
    }),
    checkScopedRateLimit({
      scope: `${options.scope}:id`,
      key: normalizedId,
      ipAddress: normalizedIp,
      maxAttempts: options.maxAttempts,
      windowMinutes: options.windowMinutes,
    }),
  ]);

  if (!ipRes.allowed || !idRes.allowed) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(ipRes.retryAfterSeconds, idRes.retryAfterSeconds, 1),
    };
  }

  return {
    allowed: true,
    remaining: Math.min(ipRes.remaining, idRes.remaining),
    retryAfterSeconds: 0,
  };
}

/**
 * Checks per-company daily outbound call cap against PostgreSQL `CallLog`.
 */
export async function checkCompanyDailyCallCap(companyId: string): Promise<{
  allowed: boolean;
  count: number;
  cap: number;
}> {
  const parsedCap = Number.parseInt(process.env.TELEPHONY_COMPANY_DAILY_CAP || "100", 10);
  const cap = Number.isFinite(parsedCap) && parsedCap > 0 ? parsedCap : 100;

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const count = await db.callLog.count({
    where: {
      companyId,
      createdAt: { gte: startOfDay },
    },
  });

  return {
    allowed: count < cap,
    count,
    cap,
  };
}
