import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";
import { LeadStage, UserRole } from "@/types/real-estate";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { newStage, actorName = "Sameer Khan", actorRole = "SALES_AGENT", lostReason, lostFeedback } = body;

    if (!newStage) {
      return NextResponse.json({ error: "newStage is required" }, { status: 400 });
    }

    const result = gharsetuStore.moveLeadStage(
      id,
      newStage as LeadStage,
      actorName,
      actorRole as UserRole,
      lostReason,
      lostFeedback
    );

    if (!result.success) {
      return NextResponse.json({ error: result.message }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      lead: result.lead,
      message: `Lead moved to ${newStage}`,
    });
  } catch (error) {
    console.error("Failed to update lead stage:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
