import { NextRequest } from "next/server";
import twilio from "twilio";

export interface TwilioRequestVerification {
  valid: boolean;
  params: Record<string, string>;
}

/**
 * Parses a Twilio webhook form payload and verifies `x-twilio-signature`
 * strictly against `NEXT_PUBLIC_APP_URL + pathname + search` (never `req.url`).
 * There is intentionally no bypass flag or skip-verification env var.
 */
export async function readTwilioRequest(
  req: NextRequest
): Promise<TwilioRequestVerification> {
  const params: Record<string, string> = {};

  if (req.method === "POST") {
    const formData = await req.formData().catch(() => null);
    if (formData) {
      for (const [key, value] of formData.entries()) {
        params[key] = typeof value === "string" ? value : "";
      }
    }
  }

  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const signature = req.headers.get("x-twilio-signature")?.trim();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");

  if (!authToken || !signature || !appUrl) {
    return { valid: false, params };
  }

  const canonicalUrl = `${appUrl}${req.nextUrl.pathname}${req.nextUrl.search}`;

  try {
    const valid = twilio.validateRequest(authToken, signature, canonicalUrl, params);
    return { valid, params };
  } catch {
    return { valid: false, params };
  }
}
