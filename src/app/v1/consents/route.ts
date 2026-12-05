import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toE164 } from "@/lib/utils/phone-normalize";

const ConsentSchema = z.object({
  phone: z.string().min(7, "Phone number is required"),
  channel: z.enum(["call", "whatsapp", "sms", "email"]).default("call"),
  purpose: z.enum(["service", "promotional"]).default("service"),
  proof: z
    .object({
      text_version: z.string().default("v3"),
      url: z.string().optional(),
      ip: z.string().optional(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rawBody = await req.json();
    const parsed = ConsentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const phoneE164 = toE164(data.phone);

    const consent = await db.consent.create({
      data: {
        companyId: ctx.companyId,
        phoneE164,
        channels: [data.channel],
        purpose: data.purpose,
        textVersion: data.proof?.text_version || "v3",
        url: data.proof?.url || `${process.env.NEXT_PUBLIC_APP_URL || ""}/lead-form`,
        ip: data.proof?.ip || null,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Consent record registered successfully.",
        consent,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /v1/consents error:", error);
    return NextResponse.json({ error: "Failed to record consent." }, { status: 500 });
  }
}

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const consents = await db.consent.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { capturedAt: "desc" },
    });
    return NextResponse.json({ total: consents.length, consents });
  } catch (error) {
    console.error("GET /v1/consents error:", error);
    return NextResponse.json({ error: "Failed to fetch consents." }, { status: 500 });
  }
}
