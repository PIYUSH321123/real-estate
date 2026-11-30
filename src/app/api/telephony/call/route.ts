import { NextRequest, NextResponse } from "next/server";
import { TelephonyService } from "@/lib/services/telephony-service";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { agentPhone, leadPhone, leadId, leadName, companyId, agentId, agentName } = body;

    if (!agentPhone || !leadPhone || !leadId || !companyId) {
      return NextResponse.json(
        { success: false, error: "Missing required fields (agentPhone, leadPhone, leadId, companyId)" },
        { status: 400 }
      );
    }

    const result = await TelephonyService.initiateClickToCall({
      agentPhone,
      leadPhone,
      leadId,
      leadName,
      companyId,
      agentId: agentId || "agent-default",
      agentName,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to initiate click to call" },
      { status: 500 }
    );
  }
}
