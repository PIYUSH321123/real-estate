import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { gharsetuStore } from "@/lib/mock/store";

const AssignSchema = z.object({
  agentName: z.string().min(1, "Agent name is required"),
  leadIds: z.array(z.string()).optional(),
  actorName: z.string().optional().default("Admin"),
});

/**
 * POST /v1/leads/[id]/assign
 * Supports assigning the target lead, or bulk assigning an array of leadIds if supplied.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const rawBody = await req.json();
    const parsed = AssignSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { agentName, leadIds, actorName } = parsed.data;

    // Bulk assignment case
    if (leadIds && leadIds.length > 0) {
      const assigned = gharsetuStore.bulkAssignLeads(leadIds, agentName, actorName);
      return NextResponse.json(
        {
          success: true,
          count: assigned.length,
          message: `Successfully assigned ${assigned.length} leads to ${agentName}.`,
          leads: assigned,
        },
        { status: 200 }
      );
    }

    // Single lead assignment
    const updatedLead = gharsetuStore.assignLead(id, agentName, actorName);
    if (!updatedLead) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    return NextResponse.json(
      {
        success: true,
        message: `Lead ${id} assigned to ${agentName}.`,
        lead: updatedLead,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /v1/leads/[id]/assign error:", error);
    return NextResponse.json({ error: "Failed to assign lead." }, { status: 500 });
  }
}
