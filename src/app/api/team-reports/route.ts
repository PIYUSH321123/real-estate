import { NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertUserInCompany,
  handleTenantGuardError,
  NotFoundError,
  requirePermission,
} from "@/lib/tenant-guard";
import { checkScopedRateLimit } from "@/lib/rate-limit";

const VALID_RANGES = ["today", "7d", "30d", "quarter"] as const;
type DateRangeKey = (typeof VALID_RANGES)[number];

/**
 * Total Active Agents policy: active users (isActive = true) in the company with sales-facing roles,
 * explicitly including ADMIN (who frequently acts as principal closer in real estate brokerages).
 */
const ACTIVE_SALES_ROLES = new Set(["ADMIN", "SALES_MANAGER", "SALES_AGENT"]);

const ReallocateLeadsSchema = z
  .object({
    sourceAgentId: z.string().trim().min(1).max(64).optional(),
    sourceAgent: z.string().trim().min(1).max(120),
    targetAgentId: z.string().trim().min(1).max(64).optional(),
    targetAgent: z.string().trim().min(1).max(120),
    count: z.coerce.number().int().min(1).max(100).optional().default(5),
  })
  .strict();

function getIstDateString(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getIstRangeStart(range: DateRangeKey): { startDate: Date; label: string } {
  const now = new Date();
  const istToday = getIstDateString(now); // YYYY-MM-DD in Asia/Kolkata
  const [yStr, mStr, dStr] = istToday.split("-");
  const year = Number(yStr);
  const month = Number(mStr); // 1-12
  const day = Number(dStr);

  // Build IST midnight in UTC (IST = UTC + 05:30)
  const istMidnightUtc = (y: number, m: number, d: number) =>
    new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - 330 * 60 * 1000);

  if (range === "today") {
    return { startDate: istMidnightUtc(year, month, day), label: "Today" };
  }
  if (range === "7d") {
    const start = istMidnightUtc(year, month, day);
    start.setUTCDate(start.getUTCDate() - 6);
    return { startDate: start, label: "Last 7 Days" };
  }
  if (range === "quarter") {
    // Indian FY quarters: Q1 Apr-Jun, Q2 Jul-Sep, Q3 Oct-Dec, Q4 Jan-Mar
    let qStartMonth = 1;
    if (month >= 4 && month <= 6) qStartMonth = 4;
    else if (month >= 7 && month <= 9) qStartMonth = 7;
    else if (month >= 10 && month <= 12) qStartMonth = 10;
    return { startDate: istMidnightUtc(year, qStartMonth, 1), label: "This Quarter" };
  }
  // Default 30d
  const start = istMidnightUtc(year, month, day);
  start.setUTCDate(start.getUTCDate() - 29);
  return { startDate: start, label: "Last 30 Days" };
}

function isDueTask(
  task: { status: string; dueDate: string },
  todayIst: string
): boolean {
  if (task.status === "Completed" || task.status === "Overdue" || task.status === "Due today") {
    return true;
  }
  const duePrefix = (task.dueDate || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(duePrefix) && duePrefix <= todayIst;
}

function isOnTimeCompletedTask(task: {
  status: string;
  dueDate: string;
  overdueDays: number;
  completedAt: Date | null;
}): boolean {
  if (task.status !== "Completed") return false;
  if (task.overdueDays > 0) return false;
  const duePrefix = (task.dueDate || "").slice(0, 10);
  if (task.completedAt && /^\d{4}-\d{2}-\d{2}$/.test(duePrefix)) {
    const completedIst = getIstDateString(task.completedAt);
    return completedIst <= duePrefix;
  }
  return true;
}

export async function GET(req?: Request) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "team_reports:view");

    const canViewCompanyWide =
      hasPermission(ctx.userRole, "team_reports:manage") ||
      hasPermission(ctx.userRole, "reports:view_all");

    const rawRange = req
      ? new URL(req.url).searchParams.get("range") || "30d"
      : "30d";
    const range: DateRangeKey = (VALID_RANGES as readonly string[]).includes(rawRange)
      ? (rawRange as DateRangeKey)
      : "30d";
    const { startDate: rangeStart, label: rangeLabel } = getIstRangeStart(range);
    const todayIst = getIstDateString(new Date());

    const selfLeadWhere = {
      companyId: ctx.companyId,
      OR: [
        { assignedTherapistId: ctx.userId },
        { assignedAgentName: { equals: ctx.userName, mode: "insensitive" as const } },
      ],
    };

    const [
      company,
      allUsers,
      leads,
      openLeadsAllTime,
      siteVisits,
      deals,
      followUps,
      callLogs,
      campaigns,
    ] = await Promise.all([
      db.company.findUnique({
        where: { id: ctx.companyId },
        select: { name: true, reraId: true },
      }),
      db.user.findMany({
        where: canViewCompanyWide
          ? { companyId: ctx.companyId }
          : { id: ctx.userId, companyId: ctx.companyId },
        select: {
          id: true,
          name: true,
          role: true,
          isActive: true,
          deactivatedAt: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      db.lead.findMany({
        where: {
          ...(canViewCompanyWide ? { companyId: ctx.companyId } : selfLeadWhere),
          createdAt: { gte: rangeStart },
        },
        select: {
          id: true,
          name: true,
          source: true,
          status: true,
          assignedTherapistId: true,
          assignedAgentName: true,
        },
      }),
      // All currently open leads for exact re-allocation preview (not date-limited)
      canViewCompanyWide
        ? db.lead.findMany({
            where: {
              companyId: ctx.companyId,
              status: { notIn: ["Lost", "Won", "Booked / Won"] },
            },
            select: {
              id: true,
              assignedTherapistId: true,
              assignedAgentName: true,
            },
          })
        : Promise.resolve([]),
      db.siteVisit.findMany({
        where: {
          ...(canViewCompanyWide
            ? { companyId: ctx.companyId }
            : {
                companyId: ctx.companyId,
                OR: [
                  { agentId: ctx.userId },
                  { agentName: { equals: ctx.userName, mode: "insensitive" as const } },
                ],
              }),
          createdAt: { gte: rangeStart },
        },
        select: {
          id: true,
          leadId: true,
          agentId: true,
          agentName: true,
        },
      }),
      db.deal.findMany({
        where: {
          ...(canViewCompanyWide
            ? { companyId: ctx.companyId }
            : {
                companyId: ctx.companyId,
                agentName: { equals: ctx.userName, mode: "insensitive" as const },
              }),
          createdAt: { gte: rangeStart },
        },
        select: {
          id: true,
          leadId: true,
          status: true,
          agentName: true,
          dealValuePaise: true,
        },
      }),
      db.followUpTask.findMany({
        where: {
          ...(canViewCompanyWide
            ? { companyId: ctx.companyId }
            : {
                companyId: ctx.companyId,
                OR: [
                  { agentId: ctx.userId },
                  { agentName: { equals: ctx.userName, mode: "insensitive" as const } },
                ],
              }),
          createdAt: { gte: rangeStart },
        },
        select: {
          id: true,
          agentId: true,
          agentName: true,
          dueDate: true,
          status: true,
          overdueDays: true,
          completedAt: true,
        },
      }),
      db.callLog.findMany({
        where: {
          ...(canViewCompanyWide
            ? { companyId: ctx.companyId }
            : {
                companyId: ctx.companyId,
                agentName: { equals: ctx.userName, mode: "insensitive" as const },
              }),
          createdAt: { gte: rangeStart },
        },
        select: {
          id: true,
          agentName: true,
        },
      }),
      canViewCompanyWide
        ? db.campaign.findMany({
            where: { companyId: ctx.companyId, createdAt: { gte: rangeStart } },
            select: {
              source: true,
              campaignName: true,
              leadsCount: true,
              convertedCount: true,
              revenue: true,
              budget: true,
            },
          })
        : Promise.resolve([]),
    ]);

    // Total Active Agents = active users in this tenant with sales-facing roles (ADMIN included)
    const activeSalesUsers = allUsers.filter(
      (u) => u.isActive && ACTIVE_SALES_ROLES.has(String(u.role))
    );
    const activeAgentsCount = activeSalesUsers.length;

    // Scoped KPIs
    const totalLeads = leads.length;
    const contacted = leads.filter((l) => l.status !== "New").length;
    const visits = siteVisits.length;
    const negotiations = leads.filter(
      (l) =>
        l.status === "Negotiation" ||
        l.status === "Booking" ||
        l.status === "Won" ||
        l.status === "Booked / Won"
    ).length;

    const validDeals = deals.filter(
      (d) =>
        d.status !== "Cancelled" &&
        d.status !== "CANCELLED" &&
        d.status !== "Draft" &&
        d.status !== "DRAFT"
    );
    const closedDealsCount = validDeals.length;
    const grossDealPaise = validDeals.reduce(
      (sum, d) => sum + Number(d.dealValuePaise || 0),
      0
    );
    const grossVolumeDisplay =
      validDeals.length === 0 || grossDealPaise <= 0
        ? "—"
        : formatRupeeShort(grossDealPaise, true);

    const dueTasks = followUps.filter((t) => isDueTask(t, todayIst));
    const onTimeTasks = dueTasks.filter((t) => isOnTimeCompletedTask(t));
    const overdueTasksCount = dueTasks.filter((t) => t.status === "Overdue").length;
    const followUpCompliancePct =
      dueTasks.length > 0
        ? Math.round((onTimeTasks.length / dueTasks.length) * 100)
        : null;

    const siteVisitConversionPct =
      totalLeads > 0 ? Number(((visits / totalLeads) * 100).toFixed(1)) : null;

    const funnel = [
      {
        label: "Leads Captured",
        count: totalLeads,
        pct: totalLeads > 0 ? 100 : null,
      },
      {
        label: "Contacted",
        count: contacted,
        pct: totalLeads > 0 ? Math.round((contacted / totalLeads) * 100) : null,
      },
      {
        label: "Site Visits Scheduled",
        count: visits,
        pct: totalLeads > 0 ? Math.round((visits / totalLeads) * 100) : null,
      },
      {
        label: "In Negotiation / Booking",
        count: negotiations,
        pct: totalLeads > 0 ? Math.round((negotiations / totalLeads) * 100) : null,
      },
      {
        label: "Deals Closed & Won",
        count: closedDealsCount,
        pct: totalLeads > 0 ? Math.round((closedDealsCount / totalLeads) * 100) : null,
      },
    ];

    const countOpenLeadsForUser = (userId: string, userName: string) =>
      openLeadsAllTime.filter(
        (l) =>
          l.assignedTherapistId === userId ||
          (l.assignedAgentName || "").toLowerCase() === userName.toLowerCase()
      ).length;

    // Leaderboard includes only ACTIVE members (deactivated users excluded from active rankings & assign targets)
    const activeUsers = allUsers.filter((u) => u.isActive);
    const agentLeaderboard = activeUsers
      .map((u) => {
        const uNameLower = u.name.toLowerCase();
        const activeLeadsInRange = leads.filter(
          (l) =>
            (l.assignedTherapistId === u.id ||
              (l.assignedAgentName || "").toLowerCase() === uNameLower) &&
            l.status !== "Lost" &&
            l.status !== "Won" &&
            l.status !== "Booked / Won"
        ).length;

        const openLeadsTotal = canViewCompanyWide
          ? countOpenLeadsForUser(u.id, u.name)
          : activeLeadsInRange;

        const agentVisits = siteVisits.filter(
          (v) =>
            v.agentId === u.id || (v.agentName || "").toLowerCase() === uNameLower
        ).length;

        const agentDeals = validDeals.filter(
          (d) => (d.agentName || "").toLowerCase() === uNameLower
        );
        const totalPaise = agentDeals.reduce(
          (sum, d) => sum + Number(d.dealValuePaise || 0),
          0
        );

        const agentTasks = followUps.filter(
          (t) => t.agentId === u.id || (t.agentName || "").toLowerCase() === uNameLower
        );
        const agentDueTasks = agentTasks.filter((t) => isDueTask(t, todayIst));
        const agentOnTime = agentDueTasks.filter((t) => isOnTimeCompletedTask(t));
        const slaAdherence =
          agentDueTasks.length > 0
            ? Math.round((agentOnTime.length / agentDueTasks.length) * 100)
            : null;

        const callsLogged = callLogs.filter(
          (c) => (c.agentName || "").toLowerCase() === uNameLower
        ).length;

        return {
          id: u.id,
          name: u.name,
          role: String(u.role),
          isActive: u.isActive,
          activeLeads: activeLeadsInRange,
          openLeadsTotal,
          callsLogged,
          siteVisits: agentVisits,
          dealsClosed: agentDeals.length,
          revenueGenerated:
            totalPaise > 0 ? formatRupeeShort(totalPaise, true) : "—",
          revenuePaise: totalPaise,
          slaAdherence,
          dueTasksCount: agentDueTasks.length,
          rank: 0,
        };
      })
      .sort(
        (a, b) =>
          b.dealsClosed - a.dealsClosed ||
          b.revenuePaise - a.revenuePaise ||
          b.activeLeads - a.activeLeads ||
          a.name.localeCompare(b.name)
      )
      .map(({ revenuePaise: _omit, ...item }, idx) => {
        void _omit;
        return { ...item, rank: idx + 1 };
      });

    // Deactivated users list (managers/admins only) so their remaining leads can be re-allocated and admins can reactivate them
    const inactiveMembers = canViewCompanyWide
      ? allUsers
          .filter((u) => !u.isActive)
          .map((u) => ({
            id: u.id,
            name: u.name,
            role: String(u.role),
            deactivatedAt: u.deactivatedAt ? u.deactivatedAt.toISOString() : null,
            openLeadsTotal: countOpenLeadsForUser(u.id, u.name),
          }))
      : [];

    // Channel breakdown (for managers/admins: company-wide; for agents: own attributed leads only)
    const channelsMap = new Map<
      string,
      { leads: number; visits: number; deals: number; revenuePaise: number; spend: number }
    >();

    if (canViewCompanyWide) {
      for (const c of campaigns) {
        channelsMap.set(c.source || c.campaignName, {
          leads: c.leadsCount,
          visits: 0,
          deals: c.convertedCount,
          revenuePaise: Math.round((c.revenue || 0) * 100),
          spend: c.budget || 0,
        });
      }
    }

    for (const l of leads) {
      const key = l.source || "Direct";
      const cur = channelsMap.get(key) || {
        leads: 0,
        visits: 0,
        deals: 0,
        revenuePaise: 0,
        spend: 0,
      };
      cur.leads += 1;
      cur.visits += siteVisits.filter((v) => v.leadId === l.id).length;
      const leadDeals = validDeals.filter((d) => d.leadId === l.id);
      cur.deals += leadDeals.length;
      cur.revenuePaise += leadDeals.reduce(
        (s, d) => s + Number(d.dealValuePaise || 0),
        0
      );
      channelsMap.set(key, cur);
    }

    const channelsROI = Array.from(channelsMap.entries()).map(([source, stat]) => {
      const cplNum =
        stat.leads > 0 && stat.spend > 0 ? Math.round(stat.spend / stat.leads) : 0;
      const revRupees = stat.revenuePaise / 100;
      const roi =
        stat.spend > 0 && revRupees > 0
          ? `${(revRupees / stat.spend).toFixed(1)}x`
          : "—";
      return {
        source,
        spend:
          stat.spend > 0 ? `₹${Math.round(stat.spend).toLocaleString("en-IN")}` : "—",
        leads: stat.leads,
        cpl: cplNum > 0 ? `₹${cplNum.toLocaleString("en-IN")}` : "—",
        visits: stat.visits,
        deals: stat.deals,
        revenue: stat.revenuePaise > 0 ? formatRupeeShort(stat.revenuePaise, true) : "—",
        roi,
      };
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        scope: canViewCompanyWide ? "team" : "self",
        range,
        rangeLabel,
        agency: company?.name || "",
        reraRegNo: company?.reraId || "",
        summary: {
          grossVolumeDisplay,
          trackedDealsCount: validDeals.length,
          closedDealsCount,
          followUpCompliancePct,
          onTimeTasksCount: onTimeTasks.length,
          dueTasksCount: dueTasks.length,
          overdueTasksCount,
          siteVisitConversionPct,
          siteVisitsCount: visits,
          totalLeadsCount: totalLeads,
          activePipelineLeadsCount: openLeadsAllTime.length > 0
            ? openLeadsAllTime.length
            : leads.filter(
                (l) => l.status !== "Lost" && l.status !== "Won" && l.status !== "Booked / Won"
              ).length,
          activeAgentsCount,
          activeAgentsRule:
            "Active users (isActive = true) in workspace with sales-facing roles (ADMIN, SALES_MANAGER, SALES_AGENT)",
        },
        funnel,
        agentLeaderboard,
        inactiveMembers,
        channelsROI,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch team reports:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load reports" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "team_reports:manage");

    const rate = await checkScopedRateLimit({
      scope: "team_reports_reallocate",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many lead reallocation requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = ReallocateLeadsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { sourceAgentId, sourceAgent, targetAgentId, targetAgent, count } = parsed.data;

    // Target MUST be an active user in the company
    let verifiedTarget;
    if (targetAgentId) {
      verifiedTarget = await assertUserInCompany(targetAgentId, ctx.companyId);
    } else {
      const matched = await db.user.findFirst({
        where: {
          companyId: ctx.companyId,
          isActive: true,
          name: { equals: targetAgent, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (!matched) {
        throw new NotFoundError("Active target agent not found");
      }
      verifiedTarget = await assertUserInCompany(matched.id, ctx.companyId);
    }

    // Source may be active OR deactivated (so deactivated users' remaining leads can be re-allocated)
    let sourceUserRecord: { id: string; name: string } | null = null;
    if (sourceAgentId) {
      sourceUserRecord = await assertUserInCompany(sourceAgentId, ctx.companyId, {
        allowInactive: true,
      });
    } else {
      sourceUserRecord = await db.user.findFirst({
        where: {
          companyId: ctx.companyId,
          name: { equals: sourceAgent, mode: "insensitive" },
        },
        select: { id: true, name: true },
      });
    }

    if (sourceUserRecord && sourceUserRecord.id === verifiedTarget.id) {
      return NextResponse.json(
        { success: false, error: "Source and target consultant cannot be the same user." },
        { status: 400 }
      );
    }

    const sourceName = sourceUserRecord?.name || sourceAgent;
    const limit = count ?? 5;

    const txResult = await db.$transaction(async (tx) => {
      const eligibleLeads = await tx.lead.findMany({
        where: {
          companyId: ctx.companyId,
          status: { notIn: ["Lost", "Won", "Booked / Won"] },
          OR: [
            ...(sourceUserRecord ? [{ assignedTherapistId: sourceUserRecord.id }] : []),
            { assignedAgentName: { equals: sourceName, mode: "insensitive" } },
          ],
        },
        orderBy: { updatedAt: "asc" },
        take: limit,
        select: { id: true },
      });

      if (eligibleLeads.length === 0) {
        return { reallocatedCount: 0, leadIds: [] as string[] };
      }

      const leadIds = eligibleLeads.map((l) => l.id);

      await tx.lead.updateMany({
        where: { id: { in: leadIds }, companyId: ctx.companyId },
        data: {
          assignedTherapistId: verifiedTarget.id,
          assignedAgentName: verifiedTarget.name,
        },
      });

      await tx.leadActivity.createMany({
        data: leadIds.map((leadId) => ({
          leadId,
          type: "stage_change",
          title: `Lead Reallocated to ${verifiedTarget.name}`,
          description: `Manager lead reallocation from ${sourceName} to ${verifiedTarget.name}.`,
          operator: ctx.userName,
        })),
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "lead",
          entityId: leadIds[0],
          action: "REALLOCATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            sourceAgent: sourceName,
            sourceAgentId: sourceUserRecord?.id || null,
            targetAgent: verifiedTarget.name,
            targetAgentId: verifiedTarget.id,
            reallocatedCount: leadIds.length,
            leadIds,
          },
        },
      });

      return { reallocatedCount: leadIds.length, leadIds };
    });

    return NextResponse.json({
      success: true,
      message:
        txResult.reallocatedCount > 0
          ? `Reallocated ${txResult.reallocatedCount} lead(s) from ${sourceName} to ${verifiedTarget.name}`
          : `No open active leads assigned to ${sourceName} to reallocate.`,
      reallocatedCount: txResult.reallocatedCount,
    });
  } catch (err: unknown) {
    const guarded = handleTenantGuardError(err);
    if (guarded) return guarded;
    console.error("POST /api/team-reports error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to reallocate leads" },
      { status: 500 }
    );
  }
}
