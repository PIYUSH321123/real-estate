import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { handleTenantGuardError, requirePermission } from "@/lib/tenant-guard";

const ExportAuditSchema = z
  .object({
    exportType: z.enum([
      "team_analytics_csv",
      "commissions_gst_csv",
      "documents_docket_csv",
      "activity_audit_csv",
      "compliance_audit_json",
      "leads_csv",
      "properties_csv",
      "deals_csv",
    ]),
    recordCount: z.number().int().min(0).max(100000),
    summary: z.string().trim().max(240).optional(),
  })
  .strict();

/**
 * POST /api/audit/export
 * Enforces ADMIN permission (`data_backup:export`), rate limit, and records an AuditLog entry
 * whenever a privileged CRM export runs.
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "data_backup:export");

    const rate = await checkScopedRateLimit({
      scope: "crm_sensitive_export",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many export requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = ExportAuditSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid export audit payload." }, { status: 400 });
    }

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "export",
        entityId: ctx.companyId,
        action: "EXPORT",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          exportType: parsed.data.exportType,
          recordCount: parsed.data.recordCount,
          ...(parsed.data.summary ? { summary: parsed.data.summary } : {}),
        },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /api/audit/export error:", error);
    return NextResponse.json({ error: "Failed to authorize export." }, { status: 500 });
  }
}
