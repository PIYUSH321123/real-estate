import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { handleTenantGuardError, requireAnyPermission } from "@/lib/tenant-guard";

const VALID_DECISIONS = new Set(["Allowed", "Blocked", "Deferred"]);

function parseIstDateBoundary(dateStr: string | null, endOfDay: boolean): Date | undefined {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return undefined;
  const iso = `${dateStr}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+05:30`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["compliance:view", "compliance:manage"]);

    const { searchParams } = new URL(req.url);
    const decisionParam = (searchParams.get("decision") || "ALL").trim();
    const searchParam = (searchParams.get("search") || "").trim().slice(0, 100);
    const fromDate = parseIstDateBoundary(searchParams.get("from"), false);
    const toDate = parseIstDateBoundary(searchParams.get("to"), true);

    const pageParam = Number(searchParams.get("page") || "1");
    const limitParam = Number(searchParams.get("limit") || "15");
    const page = Math.max(Number.isFinite(pageParam) ? Math.trunc(pageParam) : 1, 1);
    const limit = Math.min(Math.max(Number.isFinite(limitParam) ? Math.trunc(limitParam) : 15, 1), 100);
    const skip = (page - 1) * limit;

    const evaluatedAtFilter: { gte?: Date; lte?: Date } = {};
    if (fromDate) evaluatedAtFilter.gte = fromDate;
    if (toDate) evaluatedAtFilter.lte = toDate;

    const where = {
      companyId: ctx.companyId,
      ...(VALID_DECISIONS.has(decisionParam) ? { decision: decisionParam } : {}),
      ...(fromDate || toDate ? { evaluatedAt: evaluatedAtFilter } : {}),
      ...(searchParam
        ? {
            OR: [
              { phoneE164: { contains: searchParam, mode: "insensitive" as const } },
              { reason: { contains: searchParam, mode: "insensitive" as const } },
              { ruleTriggered: { contains: searchParam, mode: "insensitive" as const } },
              { channel: { contains: searchParam, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      db.complianceLog.count({ where }),
      db.complianceLog.findMany({
        where,
        orderBy: { evaluatedAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    const logs = rows.map((cl) => {
      const visiblePhone = canViewFullPhone ? cl.phoneE164 : maskPhoneNumber(cl.phoneE164);
      const isMsg = cl.channel === "whatsapp" || cl.channel === "sms";
      return {
        id: cl.id,
        subject: isMsg ? "message" : "call",
        contactId: "",
        contactPhone: visiblePhone,
        contactName: visiblePhone,
        channel: cl.channel,
        type:
          cl.channel === "whatsapp"
            ? "WhatsApp · service"
            : cl.channel === "sms"
            ? "SMS · transactional"
            : "AI call · service",
        purpose: "service",
        decision: cl.decision,
        reason: cl.reason,
        numberSeries: cl.channel === "call" ? "1600 (service)" : "Virtual (CPaaS)",
        triggeredBy: cl.ruleTriggered || "system",
        createdAt: cl.evaluatedAt.toISOString(),
      };
    });

    return NextResponse.json(
      {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        logs,
      },
      { status: 200 }
    );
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
