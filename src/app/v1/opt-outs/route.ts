import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { gharsetuStore } from "@/lib/mock/store";
import { toE164 } from "@/lib/utils/phone-normalize";

const OptOutSchema = z.object({
  phone: z.string().min(7, "Phone number is required"),
  channel: z.enum(["call", "whatsapp", "sms", "email", "all"]).default("all"),
  scope: z.enum(["tenant", "global"]).default("tenant"),
  reason: z.string().default("Customer requested opt-out (STOP keyword)"),
});

/**
 * POST /v1/opt-outs
 * Records an opt-out (e.g. from SMS/WhatsApp 'STOP' or verbal 'do not call' request).
 * Instantly cascades to revoke matching consent records.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const parsed = OptOutSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const phoneE164 = toE164(data.phone);

    const optOut = gharsetuStore.recordOptOut({
      phone_e164: phoneE164,
      channel: data.channel,
      scope: data.scope,
      reason: data.reason,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Opt-out recorded and matching channel consents revoked immediately.",
        optOut,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /v1/opt-outs error:", error);
    return NextResponse.json({ error: "Failed to record opt-out." }, { status: 500 });
  }
}

/**
 * GET /v1/opt-outs
 */
export async function GET() {
  try {
    return NextResponse.json({ total: gharsetuStore.optOuts.length, optOuts: gharsetuStore.optOuts });
  } catch (error) {
    console.error("GET /v1/opt-outs error:", error);
    return NextResponse.json({ error: "Failed to fetch opt-outs." }, { status: 500 });
  }
}
