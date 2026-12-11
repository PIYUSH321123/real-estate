import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import twilio from "twilio";
import db from "@/lib/db";
import {
  getClientIp,
  hashOtpCode,
  isTwilioSmsConfigured,
  isTwilioVerifyConfigured,
  normalizeIndianMobile,
  OTP_EXPIRY_MINUTES,
  OTP_RATE_LIMIT_MAX_SENDS,
  OTP_RATE_LIMIT_WINDOW_MINUTES,
} from "@/lib/buyer-auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawPhone = String(body.phone || "");
    const normalized = normalizeIndianMobile(rawPhone);

    if (!normalized.valid) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit Indian mobile number (+91)." },
        { status: 400 }
      );
    }

    const phoneE164 = normalized.e164;
    const ipAddress = getClientIp(req);
    const windowStart = new Date(Date.now() - OTP_RATE_LIMIT_WINDOW_MINUTES * 60 * 1000);

    // Rate-limit sends per phone (3 per 10 minutes)
    const recentPhoneSends = await db.otpAttempt.count({
      where: {
        phone: phoneE164,
        createdAt: { gte: windowStart },
      },
    });
    if (recentPhoneSends >= OTP_RATE_LIMIT_MAX_SENDS) {
      return NextResponse.json(
        {
          error: `Too many OTP requests for this number. Please wait ${OTP_RATE_LIMIT_WINDOW_MINUTES} minutes.`,
        },
        { status: 429 }
      );
    }

    // Rate-limit sends per IP (3 per 10 minutes when IP is known)
    if (ipAddress !== "unknown") {
      const recentIpSends = await db.otpAttempt.count({
        where: {
          ipAddress,
          createdAt: { gte: windowStart },
        },
      });
      if (recentIpSends >= OTP_RATE_LIMIT_MAX_SENDS) {
        return NextResponse.json(
          {
            error: `Too many OTP requests from this network. Please wait ${OTP_RATE_LIMIT_WINDOW_MINUTES} minutes.`,
          },
          { status: 429 }
        );
      }
    }

    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    // 1. Live Twilio Verify (preferred when TWILIO_VERIFY_SERVICE_SID is configured)
    if (isTwilioVerifyConfigured()) {
      const client = twilio(
        process.env.TWILIO_ACCOUNT_SID!,
        process.env.TWILIO_AUTH_TOKEN!
      );
      await client.verify.v2
        .services(process.env.TWILIO_VERIFY_SERVICE_SID!)
        .verifications.create({ to: phoneE164, channel: "sms" });

      await db.otpAttempt.create({
        data: {
          phone: phoneE164,
          ipAddress,
          codeHash: null,
          provider: "twilio_verify",
          attempts: 0,
          expiresAt,
        },
      });

      return NextResponse.json(
        {
          success: true,
          expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
          message: "Verification code sent to your mobile number.",
        },
        { status: 200 }
      );
    }

    // 2. Live Twilio Programmable SMS fallback (when Verify SID is absent but Twilio SMS is configured)
    if (isTwilioSmsConfigured()) {
      const generatedCode = String(crypto.randomInt(100000, 1000000));
      const codeHash = hashOtpCode(phoneE164, generatedCode);

      const client = twilio(
        process.env.TWILIO_ACCOUNT_SID!,
        process.env.TWILIO_AUTH_TOKEN!
      );
      await client.messages.create({
        to: phoneE164,
        from: process.env.TWILIO_PHONE_NUMBER!,
        body: `Your verification code is ${generatedCode}. It expires in ${OTP_EXPIRY_MINUTES} minutes.`,
      });

      await db.otpAttempt.create({
        data: {
          phone: phoneE164,
          ipAddress,
          codeHash,
          provider: "twilio_sms",
          attempts: 0,
          expiresAt,
        },
      });

      return NextResponse.json(
        {
          success: true,
          expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
          message: "Verification code sent to your mobile number.",
        },
        { status: 200 }
      );
    }

    // 3. Production safeguard: NEVER fake OTP delivery when no SMS provider is configured
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "OTP verification provider is not configured. Contact support." },
        { status: 503 }
      );
    }

    // 4. DEV-ONLY MOCK (Explicitly disabled when NODE_ENV === "production"; never logs or returns the code)
    const devOnlyCode = process.env.DEV_MOCK_OTP_CODE?.trim() || "000000";
    const devCodeHash = hashOtpCode(phoneE164, devOnlyCode);

    await db.otpAttempt.create({
      data: {
        phone: phoneE164,
        ipAddress,
        codeHash: devCodeHash,
        provider: "dev_mock",
        attempts: 0,
        expiresAt,
      },
    });

    return NextResponse.json(
      {
        success: true,
        devMock: true,
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        message: "Verification code dispatched (dev mock mode).",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to send OTP:", error);
    return NextResponse.json(
      { error: "Unable to send verification code right now." },
      { status: 500 }
    );
  }
}
