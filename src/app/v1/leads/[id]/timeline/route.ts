import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";

/**
 * GET /v1/leads/[id]/timeline
 * Returns reverse-chronological Activity + Chatter + Enquiry timeline for the lead (LM-6).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const lead = gharsetuStore.leads.find((l) => l && l.id === id);

    if (!lead) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    const timeline = gharsetuStore.getLeadTimeline(id);

    return NextResponse.json(
      {
        leadId: id,
        total: timeline.length,
        timeline,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /v1/leads/[id]/timeline error:", error);
    return NextResponse.json({ error: "Failed to retrieve lead timeline." }, { status: 500 });
  }
}
