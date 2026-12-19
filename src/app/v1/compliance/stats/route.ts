import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { handleTenantGuardError, requireAnyPermission } from "@/lib/tenant-guard";
import { toE164 } from "@/lib/utils/phone-normalize";
import { mergeConfiguredNumberRoutes } from "@/lib/services/configured-numbers";
import type { ComplianceStats, NumberRouteItem } from "@/types/compliance";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["compliance:view", "compliance:manage"]);

    const [
      leads,
      callConsents,
      callOptOuts,
      totalLogs,
      blockedLogs,
      optOutsMtd,
      totalCalls,
      answeredCalls,
      dbRoutes,
    ] = await Promise.all([
      db.lead.findMany({
        where: { companyId: ctx.companyId },
        select: { mobile: true, phoneE164: true },
        take: 1000,
      }),
      db.consent.findMany({
        where: { companyId: ctx.companyId, channels: { has: "call" } },
        select: { phoneE164: true },
        take: 1000,
      }),
      db.optOut.findMany({
        where: {
          companyId: ctx.companyId,
          OR: [{ channels: { has: "call" } }, { channels: { has: "all" } }],
        },
        select: { phoneE164: true },
        take: 1000,
      }),
      db.complianceLog.count({ where: { companyId: ctx.companyId } }),
      db.complianceLog.count({ where: { companyId: ctx.companyId, decision: "Blocked" } }),
      db.optOut.count({ where: { companyId: ctx.companyId } }),
      db.callLog.count({ where: { companyId: ctx.companyId } }),
      db.callLog.count({ where: { companyId: ctx.companyId, status: "Answered" } }),
      db.numberRoute.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    const optedOutPhones = new Set(callOptOuts.map((o) => toE164(o.phoneE164)));
    const consentedCallPhones = new Set(
      callConsents
        .map((c) => toE164(c.phoneE164))
        .filter((p) => Boolean(p) && !optedOutPhones.has(p))
    );

    const totalLeads = leads.length;
    const leadsWithCallConsentCount = leads.filter((l) => {
      const p = l.phoneE164 ? toE164(l.phoneE164) : toE164(l.mobile);
      return Boolean(p) && consentedCallPhones.has(p);
    }).length;

    const dbMappedRoutes: NumberRouteItem[] = dbRoutes.map((nr) => ({
      id: nr.id,
      number: nr.virtualNumber,
      displayNumber: nr.virtualNumber,
      series: nr.seriesType === "140-series" ? "140 (promotional)" : "1600 (service)",
      use: nr.sourceChannel,
      status: nr.isActive ? "Active" : "Not set up",
      purpose: nr.seriesType === "140-series" ? "promotional" : "service",
      source: "Database Route",
      description: nr.assignedAgent ? `Assigned to ${nr.assignedAgent}` : nr.campaignLabel,
      dndRule: nr.seriesType === "140-series" ? "DND scrub required" : "TRAI service route",
    }));

    const routes = mergeConfiguredNumberRoutes(dbMappedRoutes);
    const activeRoutesCount = routes.filter(
      (r) => r.status === "Active" || r.status === "Configured"
    ).length;

    const blockRatePct = totalLogs > 0 ? Number(((blockedLogs / totalLogs) * 100).toFixed(1)) : 0;
    const hasHealthSignal = totalLogs > 0 || totalCalls > 0;
    const numberHealth: ComplianceStats["numberHealth"] =
      activeRoutesCount === 0
        ? "No numbers"
        : !hasHealthSignal
        ? "No telemetry"
        : blockRatePct > 15
        ? "Warning"
        : "Good";

    const stats: ComplianceStats = {
      leadsWithCallConsentPct:
        totalLeads > 0 ? Math.min(100, Math.round((leadsWithCallConsentCount / totalLeads) * 100)) : 0,
      leadsWithCallConsentCount,
      totalLeads,
      callsBlockedMtd: blockedLogs,
      optOutsMtd,
      aiAnswerRatePct: totalCalls > 0 ? Math.round((answeredCalls / totalCalls) * 100) : 0,
      answeredCalls,
      totalCalls,
      blockRatePct,
      totalEvaluations: totalLogs,
      configuredNumbersCount: activeRoutesCount,
      numberHealth,
      isSpamPaused: false,
    };

    return NextResponse.json({ stats, routes }, { status: 200 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /v1/compliance/stats error:", error);
    return NextResponse.json(
      { error: "Failed to retrieve compliance stats." },
      { status: 500 }
    );
  }
}
