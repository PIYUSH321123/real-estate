/**
 * Lightweight PII-scrubbing error capture utility.
 * Forwards server exceptions to Sentry's HTTP store endpoint when SENTRY_DSN is
 * configured; falls back cleanly to structured stderr logs when unconfigured.
 */

const PHONE_RE = /(?:\+91[\s-]?)?[6-9]\d{9}\b/g;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._\-+/=]+/gi;

export function scrubPii(input: string): string {
  return input
    .replace(PHONE_RE, "[REDACTED_PHONE]")
    .replace(EMAIL_RE, "[REDACTED_EMAIL]")
    .replace(BEARER_RE, "$1 [REDACTED_TOKEN]");
}

interface ParsedSentryDsn {
  storeUrl: string;
  publicKey: string;
}

export function parseSentryDsn(raw?: string): ParsedSentryDsn | null {
  if (!raw || !raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    const projectId = u.pathname.replace(/^\/+/, "");
    if (!u.username || !projectId) return null;
    return {
      storeUrl: `${u.protocol}//${u.host}/api/${projectId}/store/`,
      publicKey: u.username,
    };
  } catch {
    return null;
  }
}

export async function captureError(
  error: unknown,
  context: { area: string; companyId?: string; statusCode?: number } = { area: "server" }
): Promise<void> {
  const errObj = error instanceof Error ? error : new Error(String(error));
  const cleanMessage = scrubPii(errObj.message || "Unknown error");
  const cleanStack = scrubPii(errObj.stack || "");

  console.error(`[Monitor:${context.area}]`, cleanMessage, {
    companyId: context.companyId || null,
    statusCode: context.statusCode || 500,
  });

  const dsn = parseSentryDsn(process.env.SENTRY_DSN);
  if (!dsn) return;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    await fetch(dsn.storeUrl, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.publicKey}, sentry_client=realestate-crm/1.0`,
      },
      body: JSON.stringify({
        platform: "node",
        level: "error",
        environment: process.env.NODE_ENV || "production",
        message: cleanMessage,
        tags: {
          area: context.area,
          ...(context.companyId ? { companyId: context.companyId } : {}),
        },
        exception: {
          values: [
            {
              type: errObj.name || "Error",
              value: cleanMessage,
              stacktrace: cleanStack ? { frames: [{ filename: cleanStack.slice(0, 600) }] } : undefined,
            },
          ],
        },
      }),
    });
    clearTimeout(timer);
  } catch {
    // Monitoring delivery failure must never crash application routes.
  }
}
