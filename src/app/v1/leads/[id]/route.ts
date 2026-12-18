import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES, hasPermission } from "@/lib/auth/rbac";
import { canViewFullPhoneForCompany } from "@/lib/auth/phone-mask-policy";
import { maskPhone } from "@/lib/mask";
import { formatRupeeShort, parseBudgetToPaise } from "@/lib/crm-db";
import { validateStageTransition } from "@/lib/services/lead-stage-rules";

const PatchLeadSchema = z
  .object({
    stage: z.string().trim().min(1).max(64).optional(),
    status: z.string().trim().min(1).max(64).optional(),
    lost_reason: z.string().trim().max(255).optional(),
    assignedAgent: z.string().trim().max(120).optional(),
    assignedAgentId: z.string().trim().max(64).optional(),
    budgetDisplay: z.string().trim().max(64).optional(),
    bhk: z.string().trim().max(64).optional(),
    locality: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    const canViewAll =
      hasPermission(session.role, "leads:view_all") ||
      hasPermission(session.role, "leads:view_team");
    const canViewFullPhone = await canViewFullPhoneForCompany(session.companyId, session.role);
    const isStaff = !canViewAll;
    const { id } = await params;

    const leadRow = await db.lead.findFirst({
      where: { id, companyId: session.companyId },
      select: {
        id: true,
        name: true,
        mobile: true,
        phone: true,
        phoneE164: true,
        email: true,
        city: true,
        bhk: true,
        locality: true,
        budgetPaise: true,
        budgetDisplay: true,
        score: true,
        source: true,
        status: true,
        lostReason: true,
        notes: true,
        assignedTherapistId: true,
        assignedAgentName: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!leadRow) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    if (isStaff) {
      const isAssigned =
        leadRow.assignedTherapistId === session.userId ||
        (leadRow.assignedAgentName || "").toLowerCase().trim() ===
          session.name.toLowerCase().trim();
      if (!isAssigned) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const rawPhone = leadRow.phone || leadRow.phoneE164 || leadRow.mobile;
    const visiblePhone = !canViewFullPhone ? maskPhone(rawPhone) : rawPhone;
    const budgetPaiseNum = leadRow.budgetPaise
      ? Number(leadRow.budgetPaise)
      : parseBudgetToPaise(leadRow.budgetDisplay || "");

    return NextResponse.json({
      lead: {
        id: leadRow.id,
        name: leadRow.name,
        mobile: visiblePhone,
        phone: visiblePhone,
        email: leadRow.email || undefined,
        city: leadRow.city || "",
        bhk: leadRow.bhk || "",
        locality: leadRow.locality || "",
        budgetDisplay: leadRow.budgetDisplay || formatRupeeShort(budgetPaiseNum, true),
        score: leadRow.score,
        source: leadRow.source,
        status: leadRow.status,
        lostReason: leadRow.lostReason || undefined,
        notes: leadRow.notes || undefined,
        assignedAgent: leadRow.assignedAgentName || "Unassigned",
        assignedAgentId: leadRow.assignedTherapistId || undefined,
        createdAt: leadRow.createdAt.toISOString(),
        updatedAt: leadRow.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("GET /v1/leads/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch lead." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    if (!hasPermission(session.role, "leads:edit")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const canViewAll =
      hasPermission(session.role, "leads:view_all") ||
      hasPermission(session.role, "leads:view_team");
    const canReassign = hasPermission(session.role, "leads:reassign");
    const { id } = await params;

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchLeadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existing = await db.lead.findFirst({
      where: { id, companyId: session.companyId },
      select: { id: true, status: true, assignedTherapistId: true, assignedAgentName: true },
    });
    if (!existing) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    const data = parsed.data;
    if (!canViewAll) {
      const isAssigned =
        existing.assignedTherapistId === session.userId ||
        (existing.assignedAgentName || "").toLowerCase().trim() ===
          session.name.toLowerCase().trim();
      if (!isAssigned) {
        return NextResponse.json(
          { error: "Forbidden: Staff may only edit leads assigned to them." },
          { status: 403 }
        );
      }
    }

    if (!canReassign && (data.assignedAgent !== undefined || data.assignedAgentId !== undefined)) {
      return NextResponse.json(
        { error: "Forbidden: Only managers or admins may reassign leads." },
        { status: 403 }
      );
    }

    let nextAssignedId: string | undefined;
    let nextAssignedName: string | undefined;
    if (canReassign && (data.assignedAgentId || data.assignedAgent)) {
      const targetUser = await db.user.findFirst({
        where: {
          companyId: session.companyId,
          isActive: true,
          ...(data.assignedAgentId ? { id: data.assignedAgentId } : { name: data.assignedAgent }),
        },
        select: { id: true, name: true },
      });
      if (!targetUser) {
        return NextResponse.json(
          { error: "Assigned agent not found in your company." },
          { status: 400 }
        );
      }
      nextAssignedId = targetUser.id;
      nextAssignedName = targetUser.name;
    }

    const nextStageRaw = data.stage || data.status;
    let nextStage: string | undefined;
    if (nextStageRaw !== undefined) {
      const transition = validateStageTransition({
        fromStage: existing.status,
        toStage: nextStageRaw,
        lostReason: data.lost_reason,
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
      nextStage = transition.canonicalTo;
    }

    const result = await db.lead.updateMany({
      where: { id, companyId: session.companyId },
      data: {
        ...(nextStage ? { status: nextStage } : {}),
        ...(data.lost_reason ? { lostReason: data.lost_reason } : {}),
        ...(nextAssignedId ? { assignedTherapistId: nextAssignedId } : {}),
        ...(nextAssignedName ? { assignedAgentName: nextAssignedName } : {}),
        ...(data.budgetDisplay ? { budgetDisplay: data.budgetDisplay } : {}),
        ...(data.bhk ? { bhk: data.bhk } : {}),
        ...(data.locality ? { locality: data.locality } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
    });

    if (result.count !== 1) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    return NextResponse.json({ success: true, id });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("PATCH /v1/leads/[id] error:", error);
    return NextResponse.json({ error: "Failed to update lead." }, { status: 500 });
  }
}
