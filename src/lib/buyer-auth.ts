import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { signJWT, verifyJWT } from "@/lib/auth-server";
import { getRequiredJwtSecret } from "@/lib/auth/jwt-secret";
import { extractTrustedClientIp } from "@/lib/rate-limit";

export const BUYER_COOKIE_NAME = "buyer_session";
export const BUYER_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const OTP_EXPIRY_MINUTES = 10;
export const OTP_RATE_LIMIT_MAX_SENDS = 3;
export const OTP_RATE_LIMIT_WINDOW_MINUTES = 10;
export const OTP_MAX_VERIFY_ATTEMPTS = 5;

export interface BuyerSessionPayload {
  buyerId: string;
  name: string;
  phone: string; // E.164 +91XXXXXXXXXX
}

/**
 * Validates and normalizes an Indian mobile number (+91, 10 digits starting 6-9).
 */
export function normalizeIndianMobile(raw: string): {
  valid: boolean;
  digits10: string;
  e164: string;
} {
  const digitsOnly = (raw || "").replace(/\D/g, "");
  let digits10 = digitsOnly;
  if (digitsOnly.length === 12 && digitsOnly.startsWith("91")) {
    digits10 = digitsOnly.slice(2);
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith("0")) {
    digits10 = digitsOnly.slice(1);
  }

  const valid = /^[6-9]\d{9}$/.test(digits10);
  return {
    valid,
    digits10: valid ? digits10 : "",
    e164: valid ? `+91${digits10}` : "",
  };
}

export function getClientIp(req: NextRequest): string {
  return extractTrustedClientIp((name) => req.headers.get(name));
}

function getOtpHmacKey(): string {
  return getRequiredJwtSecret();
}

export function hashOtpCode(phoneE164: string, code: string): string {
  return crypto
    .createHmac("sha256", getOtpHmacKey())
    .update(`${phoneE164}:${code.trim()}`)
    .digest("hex");
}

export function verifyOtpHash(phoneE164: string, code: string, storedHash: string): boolean {
  try {
    const computed = Buffer.from(hashOtpCode(phoneE164, code), "hex");
    const expected = Buffer.from(storedHash, "hex");
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}

export function isTwilioVerifyConfigured(): boolean {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const verifySid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  return Boolean(sid && sid.startsWith("AC") && token && verifySid && verifySid.startsWith("VA"));
}

export function isTwilioSmsConfigured(): boolean {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_PHONE_NUMBER?.trim();
  return Boolean(sid && sid.startsWith("AC") && token && from);
}

export async function setBuyerSessionCookie(buyer: {
  id: string;
  name: string;
  phone: string;
}): Promise<void> {
  const token = await signJWT(
    {
      type: "buyer",
      buyerId: buyer.id,
      name: buyer.name,
      phone: buyer.phone,
    },
    "30d"
  );

  const cookieStore = await cookies();
  cookieStore.set(BUYER_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: BUYER_SESSION_MAX_AGE_SECONDS,
    path: "/",
  });
}

export async function clearBuyerSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(BUYER_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
}

export async function getBuyerSession(): Promise<BuyerSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(BUYER_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifyJWT(token);
  if (!payload || payload.type !== "buyer" || !payload.buyerId || !payload.phone) {
    return null;
  }

  return {
    buyerId: String(payload.buyerId),
    name: String(payload.name || ""),
    phone: String(payload.phone),
  };
}
