import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { handleTenantGuardError, requireAnyPermission } from "@/lib/tenant-guard";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["compliance:view", "compliance:manage"]);

    const rows = await db.complianceLog.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { evaluatedAt: "desc" },
      take: 100,
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    const logs = rows.map((cl) => {
      const visiblePhone = canViewFullPhone ? cl.phoneE164 : maskPhoneNumber(cl.phoneE164);
      return {
        id: cl.id,
        contactId: "",
        contactPhone: visiblePhone,
        contactName: visiblePhone,
        channel: cl.channel,
        purpose: "service",
        decision: cl.decision,
        reason: cl.reason,
        triggeredBy: cl.ruleTriggered || "system",
        createdAt: cl.evaluatedAt.toISOString(),
      };
    });

    return NextResponse.json({ total: logs.length, logs }, { status: 200 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /v1/compliance/audit error:", error);
    return NextResponse.json(
      { error: "Failed to retrieve compliance audit logs." },
      { status: 500 }
    );
  }
}
