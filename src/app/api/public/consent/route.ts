import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { verifyConsentRequestToken } from "@/lib/consent-token";
import { getClientIp } from "@/lib/buyer-auth";
import { checkScopedRateLimit } from "@/lib/rate-limit";

const submitConsentSchema = z
  .object({
    token: z.string().trim().min(16).max(2048),
    channels: z
      .array(z.enum(["call", "whatsapp", "sms"]))
      .min(1, "Select at least one communication channel"),
    accepted: z.literal(true),
  })
  .strict();

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  const verified = await verifyConsentRequestToken(token);
  if (!verified) {
    return NextResponse.json({ error: "Consent link is invalid or expired." }, { status: 400 });
  }

  const company = await db.company.findUnique({
    where: { id: verified.companyId },
    select: { name: true },
  });

  const lead = await db.lead.findFirst({
    where: { id: verified.leadId, companyId: verified.companyId },
    select: { id: true, name: true },
  });

  if (!lead || !company) {
    return NextResponse.json({ error: "Consent target not found." }, { status: 404 });
  }

  return NextResponse.json({
    valid: true,
    companyName: company.name,
    firstName: lead.name.split(" ")[0] || "Customer",
    formId: verified.formId,
  });
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = submitConsentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please accept consent terms and choose at least one channel." },
        { status: 400 }
      );
    }

    const verified = await verifyConsentRequestToken(parsed.data.token);
    if (!verified) {
      return NextResponse.json(
        { error: "This consent link is invalid or has expired." },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(req);
    const rate = await checkScopedRateLimit({
      scope: "public_consent_submit",
      key: `${verified.companyId}:${verified.leadId}:${clientIp}`,
      ipAddress: clientIp !== "unknown" ? clientIp : undefined,
      maxAttempts: 5,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many consent submissions. Please wait a moment." },
        { status: 429 }
      );
    }

    const lead = await db.lead.findFirst({
      where: { id: verified.leadId, companyId: verified.companyId },
      select: { id: true, name: true, phoneE164: true, mobile: true },
    });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    }

    const recordedIp = clientIp !== "unknown" ? clientIp : null;
    const captureUrl = `/consent/${verified.formId}`;

    const consent = await db.consent.create({
      data: {
        companyId: verified.companyId,
        phoneE164: verified.phoneE164,
        channels: parsed.data.channels,
        purpose: "service",
        textVersion: "v3",
        url: captureUrl,
        ip: recordedIp,
      },
    });

    if (parsed.data.channels.includes("whatsapp")) {
      await db.lead.updateMany({
        where: { id: lead.id, companyId: verified.companyId },
        data: { whatsappOptIn: true },
      });
    }

    await db.leadActivity.create({
      data: {
        leadId: lead.id,
        type: "form",
        title: "Customer Consent Verified",
        description: `Opt-in captured for ${parsed.data.channels.join(", ")} via ${captureUrl}${
          recordedIp ? ` from IP ${recordedIp}` : ""
        }.`,
        operator: "Customer Self-Service",
      },
    });

    return NextResponse.json({
      success: true,
      consentId: consent.id,
      capturedAt: consent.capturedAt.toISOString(),
      channels: consent.channels,
      formId: verified.formId,
    });
  } catch (error) {
    console.error("POST /api/public/consent error:", error);
    return NextResponse.json({ error: "Unable to record consent." }, { status: 500 });
  }
}
