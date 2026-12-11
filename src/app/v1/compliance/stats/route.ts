import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { handleTenantGuardError, requireAnyPermission } from "@/lib/tenant-guard";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["compliance:view", "compliance:manage"]);

    const [
      totalLeads,
      activeConsents,
      totalLogs,
      blockedLogs,
      optOutsMtd,
      totalCalls,
      answeredCalls,
      routes,
    ] = await Promise.all([
      db.lead.count({ where: { companyId: ctx.companyId } }),
      db.consent.count({ where: { companyId: ctx.companyId } }),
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

    const blockRatePct = totalLogs > 0 ? Number(((blockedLogs / totalLogs) * 100).toFixed(1)) : 0;
    const stats = {
      leadsWithCallConsentPct:
        totalLeads > 0 ? Math.min(100, Math.round((activeConsents / totalLeads) * 100)) : 0,
      callsBlockedMtd: blockedLogs,
      optOutsMtd,
      aiAnswerRatePct: totalCalls > 0 ? Math.round((answeredCalls / totalCalls) * 100) : 0,
      blockRatePct,
      numberHealth: totalLogs === 0 ? "Good" : blockRatePct > 15 ? "Warning" : "Good",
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
