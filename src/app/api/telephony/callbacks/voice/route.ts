import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { readTwilioRequest } from "@/lib/telephony/verify-twilio";

export async function POST(req: NextRequest) {
  try {
    const { valid, params } = await readTwilioRequest(req);
    if (!valid) {
      console.warn("[Twilio Voice Callback] Rejected request: invalid Twilio signature");
      return NextResponse.json({ error: "Invalid Twilio signature" }, { status: 403 });
    }

    // Ignore any companySlug or companyId from query string or body.
    const callSid = (params.CallSid || "").trim();
    const callStatus = (params.CallStatus || "").trim();
    const durationSec = params.CallDuration || "0";

    if (!callSid) {
      return NextResponse.json({ received: true });
    }

    const callLog = await db.callLog.findUnique({
      where: { callSid },
      select: { id: true, companyId: true, leadId: true },
    });

    if (!callLog) {
      return NextResponse.json({ received: true });
    }

    const parsedDuration = Number.parseInt(durationSec, 10) || 0;
    const minutes = Math.floor(parsedDuration / 60);
    const seconds = parsedDuration % 60;
    const durationFormatted = `${minutes}m ${String(seconds).padStart(2, "0")}s`;

    await db.callLog.updateMany({
      where: { id: callLog.id, companyId: callLog.companyId },
      data: {
        status: callStatus || "completed",
        duration: durationFormatted,
        summary: `Call ${callStatus || "updated"} (${durationFormatted})`,
      },
    });

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[Twilio Callback Error]:", error);
    return NextResponse.json(
      { received: false, error: "Callback processing failed" },
      { status: 500 }
    );
  }
}
