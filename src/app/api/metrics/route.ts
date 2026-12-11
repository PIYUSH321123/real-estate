import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES, hasPermission } from "@/lib/auth/rbac";
import { formatRupeeShort, parseBudgetToPaise } from "@/lib/crm-db";
import { MetricsService } from "@/lib/services/metrics-service";
import {
  Deal,
  DealPayoutStatus,
  FollowUpTask,
  Lead,
  LeadSource,
  LeadStatus,
  SiteVisit,
  SiteVisitStatus,
  TaskPriority,
  TaskStatus,
  TaskType,
} from "@/types/real-estate";

export async function GET(req: NextRequest) {
  try {
    // Derive role, userId, and companyId strictly from verified session
    const session = await requireRole(...CANONICAL_ROLES);
    const canViewAll =
      hasPermission(session.role, "leads:view_all") ||
      hasPermission(session.role, "leads:view_team");
    const isStaff = !canViewAll;

    const { searchParams } = new URL(req.url);
    const rawPeriod = searchParams.get("period");
    const period: "today" | "7d" | "30d" =
      rawPeriod === "today" || rawPeriod === "30d" ? rawPeriod : "7d";

    const [dbLeads, dbVisits, dbFollowUps, dbDeals] = await Promise.all([
      db.lead.findMany({
        where: {
          companyId: session.companyId,
          ...(isStaff
            ? {
                OR: [{ assignedTherapistId: session.userId }, { assignedAgentName: session.name }],
              }
            : {}),
        },
        select: {
          id: true,
          name: true,
          status: true,
          budgetPaise: true,
          budgetDisplay: true,
          bhk: true,
          locality: true,
          source: true,
          assignedAgentName: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      db.siteVisit.findMany({
        where: {
          companyId: session.companyId,
          ...(isStaff
            ? { OR: [{ agentId: session.userId }, { agentName: session.name }] }
            : {}),
        },
        select: {
          id: true,
          leadId: true,
          propertyId: true,
          scheduledDate: true,
          scheduledTime: true,
          status: true,
          agentName: true,
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      db.followUpTask.findMany({
        where: {
          companyId: session.companyId,
          ...(isStaff
            ? { OR: [{ agentId: session.userId }, { agentName: session.name }] }
            : {}),
        },
        select: {
          id: true,
          leadId: true,
          leadName: true,
          task: true,
          taskType: true,
          agentName: true,
          dueDate: true,
          status: true,
          priority: true,
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      db.deal.findMany({
        where: {
          companyId: session.companyId,
          ...(isStaff ? { agentName: session.name } : {}),
        },
        select: {
          id: true,
          dealValuePaise: true,
          brokeragePaise: true,
          propertyTitle: true,
          locality: true,
          builder: true,
          commissionRate: true,
          agentSplit: true,
          agentName: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
    ]);

    const leads: Lead[] = dbLeads.map((l) => {
      const budgetPaiseNum = l.budgetPaise
        ? Number(l.budgetPaise)
        : parseBudgetToPaise(l.budgetDisplay || "");
      return {
        id: l.id,
        name: l.name,
        mobile: "",
        budgetDisplay: l.budgetDisplay || formatRupeeShort(budgetPaiseNum, true),
        budgetPaise: budgetPaiseNum,
        bhk: l.bhk || "",
        locality: l.locality || "",
        city: "",
        source: (l.source as LeadSource) || "Website",
        assignedAgent: l.assignedAgentName || session.name,
        status: (l.status as LeadStatus) || "New",
        score: 0,
        heat: "Warm",
        createdAt: l.createdAt.toISOString(),
      };
    });

    const siteVisits: SiteVisit[] = dbVisits.map((v) => ({
      id: v.id,
      leadId: v.leadId,
      leadName: "",
      leadMobile: "",
      propertyId: v.propertyId,
      propertyTitle: "",
      locality: "",
      date: v.scheduledDate,
      time: v.scheduledTime,
      status: (v.status as SiteVisitStatus) || "Confirmed",
      agentName: v.agentName || session.name,
    }));

    const followUps: FollowUpTask[] = dbFollowUps.map((t) => ({
      id: t.id,
      leadId: t.leadId || "",
      leadName: t.leadName,
      task: t.task,
      taskType: (t.taskType as TaskType) || "general",
      agentName: t.agentName,
      dueDate: t.dueDate,
      status: (t.status as TaskStatus) || "Due today",
      priority: (t.priority as TaskPriority) || "Medium",
    }));

    const deals: Deal[] = dbDeals.map((d) => ({
      id: d.id,
      leadName: "",
      propertyTitle: d.propertyTitle || "",
      locality: d.locality || "",
      builder: d.builder || "",
      dealValue: formatRupeeShort(d.dealValuePaise, true),
      commissionRate: d.commissionRate ?? 2.0,
      commissionAmount: formatRupeeShort(d.brokeragePaise, true),
      agentSplit: d.agentSplit || "₹0",
      agentName: d.agentName || session.name,
      status: (d.status as DealPayoutStatus) || "Pending",
      date: d.createdAt.toISOString().split("T")[0],
    }));

    const metrics = MetricsService.computeMetrics(leads, siteVisits, followUps, deals, {
      period,
      role: isStaff ? "agent" : "owner",
      currentUserName: session.name,
    });

    return NextResponse.json(metrics, { status: 200 });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed to compute metrics:", error);
    return NextResponse.json({ error: "Failed to load metrics." }, { status: 500 });
  }
}
