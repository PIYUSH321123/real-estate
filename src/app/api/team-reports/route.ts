import { NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import {
  assertUserInCompany,
  handleTenantGuardError,
  NotFoundError,
  requirePermission,
} from "@/lib/tenant-guard";

const ReallocateLeadsSchema = z
  .object({
    sourceAgent: z.string().trim().min(1).max(120),
    targetAgent: z.string().trim().min(1).max(120),
    targetAgentId: z.string().trim().min(1).max(64).optional(),
    count: z.number().int().min(1).max(100).optional(),
  })
  .strict();

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "team_reports:view");

    const canViewCompanyWide =
      hasPermission(ctx.userRole, "team_reports:manage") ||
      hasPermission(ctx.userRole, "reports:view_all");

    const [company, allUsers, allLeads, allSiteVisits, allDeals, allFollowUps, campaigns] =
      await Promise.all([
        db.company.findUnique({
          where: { id: ctx.companyId },
          select: { name: true, reraId: true },
        }),
        db.user.findMany({
          where: canViewCompanyWide
            ? { companyId: ctx.companyId }
            : { id: ctx.userId, companyId: ctx.companyId },
          select: { id: true, name: true, role: true },
        }),
        db.lead.findMany({
          where: canViewCompanyWide
            ? { companyId: ctx.companyId }
            : {
                companyId: ctx.companyId,
                OR: [
                  { assignedTherapistId: ctx.userId },
                  { assignedAgentName: { equals: ctx.userName, mode: "insensitive" } },
                ],
              },
        }),
        db.siteVisit.findMany({
          where: canViewCompanyWide
            ? { companyId: ctx.companyId }
            : {
                companyId: ctx.companyId,
                OR: [
                  { agentId: ctx.userId },
                  { agentName: { equals: ctx.userName, mode: "insensitive" } },
                ],
              },
        }),
        db.deal.findMany({
          where: canViewCompanyWide
            ? { companyId: ctx.companyId }
            : {
                companyId: ctx.companyId,
                agentName: { equals: ctx.userName, mode: "insensitive" },
              },
        }),
        db.followUpTask.findMany({
          where: canViewCompanyWide
            ? { companyId: ctx.companyId }
            : {
                companyId: ctx.companyId,
                OR: [
                  { agentId: ctx.userId },
                  { agentName: { equals: ctx.userName, mode: "insensitive" } },
                ],
              },
        }),
        canViewCompanyWide
          ? db.campaign.findMany({ where: { companyId: ctx.companyId } })
          : Promise.resolve([]),
      ]);

    const leads = allLeads;
    const siteVisits = allSiteVisits;
    const deals = allDeals;
    const followUps = allFollowUps;
    const users = allUsers;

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
    const closed = deals.filter(
      (d) => d.status === "Received" || d.status === "Invoice sent"
    ).length;

    const funnel = [
      { label: "Leads Captured", count: totalLeads, pct: totalLeads > 0 ? 100 : 0 },
      {
        label: "Contacted",
        count: contacted,
        pct: totalLeads > 0 ? Math.round((contacted / totalLeads) * 100) : 0,
      },
      {
        label: "Site Visits Scheduled",
        count: visits,
        pct: totalLeads > 0 ? Math.round((visits / totalLeads) * 100) : 0,
      },
      {
        label: "In Negotiation / Booking",
        count: negotiations,
        pct: totalLeads > 0 ? Math.round((negotiations / totalLeads) * 100) : 0,
      },
      {
        label: "Deals Closed & Won",
        count: closed,
        pct: totalLeads > 0 ? Math.round((closed / totalLeads) * 100) : 0,
      },
    ];

    const agentLeaderboard = users
      .map((u) => {
        const activeLeads = leads.filter(
          (l) =>
            (l.assignedTherapistId === u.id ||
              (l.assignedAgentName || "").toLowerCase() === u.name.toLowerCase()) &&
            l.status !== "Lost" &&
            l.status !== "Won" &&
            l.status !== "Booked / Won"
        ).length;

        const agentVisits = siteVisits.filter(
          (v) =>
            v.agentId === u.id ||
            (v.agentName || "").toLowerCase() === u.name.toLowerCase()
        ).length;

        const agentDeals = deals.filter(
          (d) => (d.agentName || "").toLowerCase() === u.name.toLowerCase()
        );
        const totalPaise = agentDeals.reduce((sum, d) => sum + Number(d.dealValuePaise || 0), 0);

        const agentTasks = followUps.filter(
          (t) =>
            t.agentId === u.id ||
            (t.agentName || "").toLowerCase() === u.name.toLowerCase()
        );
        const completed = agentTasks.filter((t) => t.status === "Completed").length;
        const overdue = agentTasks.filter((t) => t.status === "Overdue").length;
        const totalHandled = completed + overdue;
        const slaAdherence =
          totalHandled > 0 ? Math.round((completed / totalHandled) * 100) : 0;

        return {
          id: u.id,
          name: u.name,
          role: u.role,
          activeLeads,
          speedToLead: activeLeads > 0 ? "Measured" : "—",
          siteVisits: agentVisits,
          dealsClosed: agentDeals.length,
          revenueGenerated: formatRupeeShort(totalPaise, true),
          slaAdherence,
          rank: 0,
        };
      })
      .sort((a, b) => b.dealsClosed - a.dealsClosed || b.activeLeads - a.activeLeads)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));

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
        const leadVisits = siteVisits.filter((v) => v.leadId === l.id).length;
        const leadDeals = deals.filter((d) => d.leadId === l.id);
        cur.visits += leadVisits;
        cur.deals += leadDeals.length;
        cur.revenuePaise += leadDeals.reduce((s, d) => s + Number(d.dealValuePaise || 0), 0);
        channelsMap.set(key, cur);
      }
    }

    const channelsROI = Array.from(channelsMap.entries()).map(([source, stat]) => {
      const cplNum = stat.leads > 0 && stat.spend > 0 ? Math.round(stat.spend / stat.leads) : 0;
      const revRupees = stat.revenuePaise / 100;
      const roi =
        stat.spend > 0 && revRupees > 0 ? `${(revRupees / stat.spend).toFixed(1)}x` : "0x";
      return {
        source,
        spend: stat.spend > 0 ? `₹${Math.round(stat.spend).toLocaleString("en-IN")}` : "₹0",
        leads: stat.leads,
        cpl: cplNum > 0 ? `₹${cplNum.toLocaleString("en-IN")}` : "₹0",
        visits: stat.visits,
        deals: stat.deals,
        revenue: formatRupeeShort(stat.revenuePaise, true),
        roi,
      };
    });

    return NextResponse.json({
      success: true,
      agency: company?.name || "",
      reraRegNo: company?.reraId || "",
      funnel,
      agentLeaderboard,
      channelsROI,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch team reports:", error);
    return NextResponse.json({ success: false, error: "Failed to load reports" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "team_reports:manage");

    const rawBody = await req.json();
    const parsed = ReallocateLeadsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { sourceAgent, targetAgent, targetAgentId, count } = parsed.data;

    let verifiedTarget;
    if (targetAgentId) {
      verifiedTarget = await assertUserInCompany(targetAgentId, ctx.companyId);
    } else {
      const matched = await db.user.findFirst({
        where: {
          companyId: ctx.companyId,
          name: { equals: targetAgent, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (!matched) {
        throw new NotFoundError("Target agent not found");
      }
      verifiedTarget = await assertUserInCompany(matched.id, ctx.companyId);
    }

    const limit = count ?? 5;
    const eligibleLeads = await db.lead.findMany({
      where: {
        companyId: ctx.companyId,
        assignedAgentName: { equals: sourceAgent, mode: "insensitive" },
      },
      take: limit,
    });

    for (const lead of eligibleLeads) {
      await db.lead.updateMany({
        where: { id: lead.id, companyId: ctx.companyId },
        data: {
          assignedTherapistId: verifiedTarget.id,
          assignedAgentName: verifiedTarget.name,
        },
      });
      await db.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "stage_change",
          title: `Lead Reallocated to ${verifiedTarget.name}`,
          description: `Manager lead reallocation from ${sourceAgent} to ${verifiedTarget.name}.`,
          operator: ctx.userName,
        },
      });
    }

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "lead",
        entityId: eligibleLeads[0]?.id || ctx.companyId,
        action: "REALLOCATE",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          sourceAgent,
          targetAgent: verifiedTarget.name,
          targetAgentId: verifiedTarget.id,
          leadIds: eligibleLeads.map((l) => l.id),
        },
      },
    });

    return NextResponse.json({
      success: true,
      message: `Reallocated ${eligibleLeads.length} leads from ${sourceAgent} to ${verifiedTarget.name}`,
      reallocatedCount: eligibleLeads.length,
    });
  } catch (err: unknown) {
    const guarded = handleTenantGuardError(err);
    if (guarded) return guarded;
    return NextResponse.json(
      { success: false, error: "Failed to reallocate leads" },
      { status: 500 }
    );
  }
}
