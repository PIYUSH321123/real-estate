import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES, hasPermission } from "@/lib/auth/rbac";
import { canViewFullPhoneForCompany } from "@/lib/auth/phone-mask-policy";
import { maskPhone } from "@/lib/mask";
import { formatRupeeShort, parseBudgetToPaise } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import { evaluateLeadComplianceSnapshot } from "@/lib/services/compliance-server";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { LeadSource, LeadStatus } from "@/types/real-estate";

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
        companyId: true,
        contactId: true,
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
        assignedTherapist: { select: { id: true, name: true } },
        activities: { orderBy: { createdAt: "desc" }, take: 50 },
        crmActivities: { orderBy: { dueDate: "asc" }, take: 50 },
        chatterMessages: { orderBy: { createdAt: "asc" }, take: 50 },
      },
    });

    if (!leadRow) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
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
    const budgetPaiseVal =
      leadRow.budgetPaise !== null && leadRow.budgetPaise !== undefined
        ? toJsonSafe(leadRow.budgetPaise)
        : parseBudgetToPaise(leadRow.budgetDisplay || "");
    const budgetPaiseNum = Number(budgetPaiseVal) || 0;
    const scoreMeta = calculateLeadScore({
      status: leadRow.status as LeadStatus,
      budgetDisplay: leadRow.budgetDisplay || "",
      budgetPaise: budgetPaiseNum,
      bhk: leadRow.bhk || "",
      locality: leadRow.locality || "",
      source: leadRow.source as LeadSource,
      notes: leadRow.notes || undefined,
      activities: leadRow.activities.map((a) => ({
        id: a.id,
        leadId: a.leadId,
        type: a.type as "note",
        title: a.title,
        description: a.description,
        createdAt: a.createdAt.toISOString(),
      })),
    });
    const complianceSummary = await evaluateLeadComplianceSnapshot({
      companyId: session.companyId,
      phoneE164: rawPhone || "",
      contactId: leadRow.contactId,
      purpose: "service",
    });

    const lead = {
      id: leadRow.id,
      tenantId: leadRow.companyId,
      contactId: leadRow.contactId || undefined,
      name: leadRow.name,
      mobile: visiblePhone,
      phone: visiblePhone,
      email: leadRow.email || undefined,
      budgetDisplay: leadRow.budgetDisplay || formatRupeeShort(budgetPaiseNum, true),
      budgetPaise: budgetPaiseVal,
      bhk: leadRow.bhk || "",
      locality: leadRow.locality || "",
      city: leadRow.city || "",
      source: leadRow.source,
      assignedAgent: leadRow.assignedAgentName || leadRow.assignedTherapist?.name || "Unassigned",
      assignedAgentId: leadRow.assignedTherapistId || undefined,
      status: leadRow.status,
      lostReason: leadRow.lostReason || undefined,
      score: scoreMeta.score,
      heat: scoreMeta.heat,
      scoreReason: scoreMeta.reason,
      notes: leadRow.notes || undefined,
      createdAt: leadRow.createdAt.toISOString(),
      updatedAt: leadRow.updatedAt.toISOString(),
      complianceSummary,
    };

    return NextResponse.json({
      lead,
      activities: leadRow.activities,
      crmActivities: leadRow.crmActivities,
      chatter: leadRow.chatterMessages,
    });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed to fetch lead details:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
