import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES, hasPermission } from "@/lib/auth/rbac";
import { parseBudgetToPaise } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import { validateStageTransition } from "@/lib/services/lead-stage-rules";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    if (!hasPermission(session.role, "leads:edit")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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
      where: { id, companyId: session.companyId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const transition = validateStageTransition({
      fromStage: existing.status,
      toStage: newStage,
      lostReason,
    });
    if (!transition.allowed || !transition.canonicalTo) {
      return NextResponse.json(
        {
          error: transition.error || "Invalid stage transition.",
          code: transition.noOp ? "STAGE_UNCHANGED" : "INVALID_TRANSITION",
        },
        { status: 400 }
      );
    }
    const resolvedTargetStage = transition.canonicalTo;

    const canViewAll =
      hasPermission(session.role, "leads:view_all") ||
      hasPermission(session.role, "leads:view_team");
    if (!canViewAll) {
      const isAssigned =
        existing.assignedTherapistId === session.userId ||
        (existing.assignedAgentName || "").toLowerCase().trim() ===
          session.name.toLowerCase().trim();
      if (!isAssigned) {
        return NextResponse.json(
          { error: "Forbidden: Staff may only update leads assigned to them." },
          { status: 403 }
        );
      }
    }

    const updatedRes = await db.lead.updateMany({
      where: { id: existing.id, companyId: session.companyId },
      data: {
        status: resolvedTargetStage,
        lostReason: lostReason ?? existing.lostReason,
      },
    });
    if (updatedRes.count !== 1) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }
    const updated = await db.lead.findFirst({
      where: { id: existing.id, companyId: session.companyId },
      select: { id: true, status: true, lostReason: true },
    });

    await db.leadActivity.create({
      data: {
        leadId: existing.id,
        type: "stage_change",
        title: `Moved to ${resolvedTargetStage}`,
        description: `Lead moved from "${existing.status}" to "${resolvedTargetStage}" by ${session.name}${lostReason ? ` (${lostReason})` : ""}${lostFeedback ? ` - Notes: ${lostFeedback}` : ""}.`,
        operator: session.name,
      },
    });

    await db.chatterMessage.create({
      data: {
        leadId: existing.id,
        type: "system_log",
        channel: "system",
        content:
          resolvedTargetStage === "Lost"
            ? `Deal marked as Lost by ${session.name}. Reason: ${lostReason || "Unspecified"}`
            : `Lead stage progressed from "${existing.status}" to "${resolvedTargetStage}" by ${session.name}.`,
        authorId: session.userId,
        authorName: session.name,
        authorRole: session.role,
      },
    });

    await db.auditLog.create({
      data: {
        companyId: session.companyId,
        entityType: "lead",
        entityId: existing.id,
        action: "STAGE_CHANGE",
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        changes: {
          stage: { from: existing.status, to: newStage },
        },
      },
    });

    if (newStage === "Booked / Won" || newStage === "Won" || newStage === "Booking") {
      const existingDeal = await db.deal.findFirst({
        where: { companyId: session.companyId, leadId: existing.id },
      });
      if (!existingDeal) {
        const dealPaise =
          existing.budgetPaise || BigInt(parseBudgetToPaise(existing.budgetDisplay || ""));
        const brokeragePaise = (dealPaise * BigInt(2)) / BigInt(100);
        await db.deal.create({
          data: {
            companyId: session.companyId,
            leadId: existing.id,
            dealValuePaise: dealPaise,
            brokeragePaise,
            propertyTitle: existing.bhk
              ? `${existing.bhk} in ${existing.locality || "Selected Locality"}`
              : existing.locality || "Closed Property",
            locality: existing.locality || "",
            commissionRate: 2.0,
            agentName: existing.assignedAgentName || session.name,
            agentSplit: "₹0",
            status: "Pending",
          },
        });
      }
    }

    return NextResponse.json(
      toJsonSafe({
        success: true,
        lead: updated,
        message: `Lead moved to ${newStage}`,
      })
    );
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed to update lead stage:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
