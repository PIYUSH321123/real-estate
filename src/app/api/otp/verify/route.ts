import { NextRequest, NextResponse } from "next/server";
import twilio from "twilio";
import db from "@/lib/db";
import {
  getClientIp,
  isTwilioVerifyConfigured,
  normalizeIndianMobile,
  OTP_EXPIRY_MINUTES,
  OTP_MAX_VERIFY_ATTEMPTS,
  setBuyerSessionCookie,
  verifyOtpHash,
} from "@/lib/buyer-auth";
import { checkLoginRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawPhone = String(body.phone || "");
    const rawCode = String(body.code || "").trim();
    const rawName = String(body.name || "").trim();

    const normalized = normalizeIndianMobile(rawPhone);
    if (!normalized.valid) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit Indian mobile number (+91)." },
        { status: 400 }
      );
    }

    if (!/^\d{4,8}$/.test(rawCode)) {
      return NextResponse.json(
        { error: "Please enter the numeric verification code sent to your phone." },
        { status: 400 }
      );
    }

    const phoneE164 = normalized.e164;
    const clientIp = getClientIp(req);
    const rate = await checkLoginRateLimit({
      scope: "otp_verify",
      identifier: phoneE164,
      ipAddress: clientIp,
      maxAttempts: 5,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please wait and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds || 600) },
        }
      );
    }

    const now = new Date();

    const latestAttempt = await db.otpAttempt.findFirst({
      where: {
        phone: phoneE164,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!latestAttempt) {
      return NextResponse.json(
        { error: "Verification code has expired or was not requested. Please request a new code." },
        { status: 400 }
      );
    }

    if (latestAttempt.attempts >= OTP_MAX_VERIFY_ATTEMPTS) {
      return NextResponse.json(
        { error: "Too many failed attempts. Please request a new verification code." },
        {
          status: 429,
          headers: { "Retry-After": String(OTP_EXPIRY_MINUTES * 60) },
        }
      );
    }

    await db.otpAttempt.update({
      where: { id: latestAttempt.id },
      data: { attempts: { increment: 1 } },
    });

    let isCodeValid = false;

    if (latestAttempt.provider === "twilio_verify") {
      if (!isTwilioVerifyConfigured()) {
        return NextResponse.json(
          { error: "OTP verification provider is not configured." },
          { status: 503 }
        );
      }
      const client = twilio(
        process.env.TWILIO_ACCOUNT_SID!,
        process.env.TWILIO_AUTH_TOKEN!
      );
      const check = await client.verify.v2
        .services(process.env.TWILIO_VERIFY_SERVICE_SID!)
        .verificationChecks.create({ to: phoneE164, code: rawCode });
      isCodeValid = check.status === "approved";
    } else if (latestAttempt.provider === "dev_mock") {
      // Strictly reject dev mock attempts in production
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "OTP verification provider is not configured in production." },
          { status: 503 }
        );
      }
      isCodeValid = Boolean(
        latestAttempt.codeHash && verifyOtpHash(phoneE164, rawCode, latestAttempt.codeHash)
      );
    } else if (latestAttempt.provider === "twilio_sms") {
      isCodeValid = Boolean(
        latestAttempt.codeHash && verifyOtpHash(phoneE164, rawCode, latestAttempt.codeHash)
      );
    }

    if (!isCodeValid) {
      return NextResponse.json(
        { error: "Invalid verification code. Please check and try again." },
        { status: 400 }
      );
    }

    await db.otpAttempt.update({
      where: { id: latestAttempt.id },
      data: { consumedAt: now },
    });

    const existingBuyer = await db.buyer.findUnique({
      where: { phone: phoneE164 },
    });

    const buyerName = rawName.length >= 2 ? rawName : existingBuyer?.name || "Verified Buyer";

    const buyer = await db.buyer.upsert({
      where: { phone: phoneE164 },
      update: {
        name: buyerName,
        verifiedAt: now,
      },
      create: {
        name: buyerName,
        phone: phoneE164,
        verifiedAt: now,
      },
    });

    await setBuyerSessionCookie({
      id: buyer.id,
      name: buyer.name,
      phone: buyer.phone,
    });

    return NextResponse.json(
      {
        verified: true,
        buyer: {
          id: buyer.id,
          name: buyer.name,
          phone: buyer.phone,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to verify OTP:", error);
    return NextResponse.json(
      { error: "Unable to verify code right now." },
      { status: 500 }
    );
  }
}
