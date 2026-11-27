import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";
import { matchPropertiesForLead } from "@/lib/services/property-matching";

/**
 * GET /v1/leads/[id]/matches
 * Evaluates PropPilot PI-2 matching algorithm against live inventory for the lead.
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

    const matches = matchPropertiesForLead(lead, gharsetuStore.properties);

    return NextResponse.json(
      {
        leadId: id,
        total: matches.length,
        matches,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /v1/leads/[id]/matches error:", error);
    return NextResponse.json({ error: "Failed to calculate property matches." }, { status: 500 });
  }
}
