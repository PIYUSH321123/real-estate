import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext, parseBudgetToPaise } from "@/lib/crm-db";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();
    const newStage = body.newStage ? String(body.newStage) : "";
    const lostReason = body.lostReason ? String(body.lostReason) : undefined;
    const lostFeedback = body.lostFeedback ? String(body.lostFeedback) : undefined;

    if (!newStage) {
      return NextResponse.json({ error: "newStage is required" }, { status: 400 });
    }
    if (newStage === "Lost" && !lostReason) {
      return NextResponse.json(
        { error: "A lost reason is required when marking a lead as Lost." },
        { status: 400 }
      );
    }

    const existing = await db.lead.findFirst({
      where: { id, companyId: ctx.companyId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const updated = await db.lead.update({
      where: { id: existing.id },
      data: {
        status: newStage,
        lostReason: lostReason ?? existing.lostReason,
      },
    });

    await db.leadActivity.create({
      data: {
        leadId: existing.id,
        type: "stage_change",
        title: `Moved to ${newStage}`,
        description: `Lead moved from "${existing.status}" to "${newStage}" by ${ctx.userName}${lostReason ? ` (${lostReason})` : ""}${lostFeedback ? ` - Notes: ${lostFeedback}` : ""}.`,
        operator: ctx.userName,
      },
    });

    await db.chatterMessage.create({
      data: {
        leadId: existing.id,
        type: "system_log",
        channel: "system",
        content:
          newStage === "Lost"
            ? `Deal marked as Lost by ${ctx.userName}. Reason: ${lostReason || "Unspecified"}`
            : `Lead stage progressed from "${existing.status}" to "${newStage}" by ${ctx.userName}.`,
        authorId: ctx.userId,
        authorName: ctx.userName,
        authorRole: ctx.userRole,
      },
    });

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "lead",
        entityId: existing.id,
        action: "STAGE_CHANGE",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          stage: { from: existing.status, to: newStage },
        },
      },
    });

    if (newStage === "Booked / Won" || newStage === "Won" || newStage === "Booking") {
      const existingDeal = await db.deal.findFirst({
        where: { companyId: ctx.companyId, leadId: existing.id },
      });
      if (!existingDeal) {
        const dealPaise =
          existing.budgetPaise || BigInt(parseBudgetToPaise(existing.budgetDisplay || ""));
        const brokeragePaise = (dealPaise * BigInt(2)) / BigInt(100);
        await db.deal.create({
          data: {
            companyId: ctx.companyId,
            leadId: existing.id,
            dealValuePaise: dealPaise,
            brokeragePaise,
            propertyTitle: existing.bhk
              ? `${existing.bhk} in ${existing.locality || "Selected Locality"}`
              : existing.locality || "Closed Property",
            locality: existing.locality || "",
            commissionRate: 2.0,
            agentName: existing.assignedAgentName || ctx.userName,
            agentSplit: "₹0",
            status: "Pending",
          },
        });
      }
    }

    return NextResponse.json({
      success: true,
      lead: updated,
      message: `Lead moved to ${newStage}`,
    });
  } catch (error) {
    console.error("Failed to update lead stage:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
