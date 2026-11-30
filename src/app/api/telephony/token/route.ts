import { NextRequest, NextResponse } from "next/server";
import { TelephonyService } from "@/lib/services/telephony-service";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const identity = searchParams.get("identity") || `agent_${Date.now()}`;

    const result = TelephonyService.generateVoiceToken(identity);
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to generate voice token" },
      { status: 500 }
    );
  }
}
