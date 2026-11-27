import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { gharsetuStore } from "@/lib/mock/store";
import { toE164 } from "@/lib/utils/phone-normalize";

const ConsentSchema = z.object({
  phone: z.string().min(7, "Phone number is required"),
  contactId: z.string().optional(),
  channel: z.enum(["call", "whatsapp", "sms", "email"]).default("call"),
  purpose: z.enum(["service", "promotional"]).default("service"),
  source: z.string().default("Web Form"),
  proof: z
    .object({
      text_version: z.string().default("v3"),
      url: z.string().optional(),
      ip: z.string().optional(),
      timestamp: z.string().optional(),
    })
    .optional(),
});

/**
 * POST /v1/consents
 * Records or updates an explicit customer consent record.
 */
export async function POST(req: NextRequest) {
  try {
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

    const contact =
      (data.contactId ? gharsetuStore.contacts.find((c) => c.id === data.contactId) : undefined) ||
      gharsetuStore.findContactByPhone(phoneE164);

    const consent = gharsetuStore.recordConsent({
      contactId: contact?.id || `cont-${Date.now()}`,
      phone_e164: phoneE164,
      channel: data.channel,
      purpose: data.purpose,
      source: data.source,
      proof: {
        text_version: data.proof?.text_version || "v3",
        url: data.proof?.url || "https://proppilot.in/lead-form",
        ip: data.proof?.ip || "103.212.144.12",
        timestamp: data.proof?.timestamp || new Date().toISOString(),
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

/**
 * GET /v1/consents
 */
export async function GET() {
  try {
    return NextResponse.json({ total: gharsetuStore.consents.length, consents: gharsetuStore.consents });
  } catch (error) {
    console.error("GET /v1/consents error:", error);
    return NextResponse.json({ error: "Failed to fetch consents." }, { status: 500 });
  }
}
