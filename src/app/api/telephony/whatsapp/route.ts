import { NextRequest, NextResponse } from "next/server";
import { TelephonyService } from "@/lib/services/telephony-service";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { toPhone, message, mediaUrl, leadId, companyId, agentName } = body;

    if (!toPhone || !message) {
      return NextResponse.json(
        { success: false, error: "Missing required fields (toPhone, message)" },
        { status: 400 }
      );
    }

    const result = await TelephonyService.sendWhatsApp({
      toPhone,
      message,
      mediaUrl,
      leadId,
      companyId,
      agentName,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to dispatch WhatsApp" },
      { status: 500 }
    );
  }
}
