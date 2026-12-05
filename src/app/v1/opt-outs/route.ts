import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toE164 } from "@/lib/utils/phone-normalize";

const OptOutSchema = z.object({
  phone: z.string().min(7, "Phone number is required"),
  channel: z.enum(["call", "whatsapp", "sms", "email", "all"]).default("all"),
  reason: z.string().default("Customer requested opt-out (STOP keyword)"),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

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

    const optOut = await db.optOut.create({
      data: {
        companyId: ctx.companyId,
        phoneE164,
        channels: [data.channel],
        reason: data.reason,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Opt-out recorded immediately.",
        optOut,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /v1/opt-outs error:", error);
    return NextResponse.json({ error: "Failed to record opt-out." }, { status: 500 });
  }
}

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const optOuts = await db.optOut.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { optedOutAt: "desc" },
    });
    return NextResponse.json({ total: optOuts.length, optOuts });
  } catch (error) {
    console.error("GET /v1/opt-outs error:", error);
    return NextResponse.json({ error: "Failed to fetch opt-outs." }, { status: 500 });
  }
}
