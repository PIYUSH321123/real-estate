import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

const AssignSchema = z.object({
  agentName: z.string().min(1, "Agent name is required"),
  leadIds: z.array(z.string()).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const rawBody = await req.json();
    const parsed = AssignSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { agentName, leadIds } = parsed.data;
    const targets = leadIds && leadIds.length > 0 ? leadIds : [id];

    const res = await db.lead.updateMany({
      where: { id: { in: targets }, companyId: ctx.companyId },
      data: { assignedAgentName: agentName },
    });

    return NextResponse.json({
      success: true,
      count: res.count,
      message: `Successfully assigned ${res.count} lead(s) to ${agentName}.`,
    });
  } catch (error) {
    console.error("POST /v1/leads/[id]/assign error:", error);
    return NextResponse.json({ error: "Failed to assign leads." }, { status: 500 });
  }
}
