import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { getBrandExportSlug } from "@/config/site-config";
import {
  parseIstDateBoundary,
  redactPhonesInJson,
  redactPhonesInText,
} from "@/lib/services/activity-audit";
import { handleTenantGuardError, requirePermission } from "@/lib/tenant-guard";

const ExportAuditQuerySchema = z
  .object({
    from: z.string().trim().max(16).optional(),
    to: z.string().trim().max(16).optional(),
    agent: z.string().trim().max(120).optional(),
    includeFullPhones: z.boolean().optional().default(false),
    confirmUnmasked: z.boolean().optional().default(false),
  })
  .strict();

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * POST /api/activity-audit/export
 * Admin-only rate-limited CSV export of AuditLog entries.
 * Masks phone numbers by default unless both includeFullPhones and confirmUnmasked are true.
 * Records an AuditLog entry for every export.
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (ctx.userRole.toUpperCase() !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Admin role required to export audit logs" },
        { status: 403 }
      );
    }
    requirePermission(ctx, "data_backup:export");

    const rate = await checkScopedRateLimit({
      scope: "activity_audit_csv_export",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 10,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many export requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsed = ExportAuditQuerySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid export parameters" }, { status: 400 });
    }

    const { from, to, agent, includeFullPhones, confirmUnmasked } = parsed.data;
    if (includeFullPhones && !confirmUnmasked) {
      return NextResponse.json(
        { error: "Extra confirmation required before exporting unmasked phone numbers." },
        { status: 400 }
      );
    }
    const allowUnmasked = includeFullPhones && confirmUnmasked;

    const fromDate = parseIstDateBoundary(from, false);
    const toDate = parseIstDateBoundary(to, true);
    const createdAtRange: { gte?: Date; lte?: Date } = {};
    if (fromDate) createdAtRange.gte = fromDate;
    if (toDate) createdAtRange.lte = toDate;

    const rows = await db.auditLog.findMany({
      where: {
        companyId: ctx.companyId,
        ...(fromDate || toDate ? { createdAt: createdAtRange } : {}),
        ...(agent && agent !== "all"
          ? { actorName: { equals: agent, mode: "insensitive" } }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 2000,
    });

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "audit_export",
        entityId: ctx.companyId,
        action: "EXPORT",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          recordCount: rows.length,
          maskedPhones: !allowUnmasked,
          dateFrom: from || null,
          dateTo: to || null,
        },
      },
    });

    const header = [
      "Audit ID",
      "Timestamp",
      "Entity Type",
      "Entity ID",
      "Action",
      "Actor Name",
      "Actor Role",
      "Changes",
    ];
    const csvRows = rows.map((row) => {
      const safeChanges = allowUnmasked ? row.changes : redactPhonesInJson(row.changes);
      const changesStr = allowUnmasked
        ? JSON.stringify(safeChanges || {})
        : redactPhonesInText(JSON.stringify(safeChanges || {}));
      return [
        row.id,
        row.createdAt.toISOString(),
        row.entityType,
        row.entityId,
        row.action,
        row.actorName,
        row.actorRole,
        changesStr,
      ]
        .map(csvCell)
        .join(",");
    });

    const csv = [header.join(","), ...csvRows].join("\n");
    const filename = `${getBrandExportSlug()}-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed exporting audit CSV");
    return NextResponse.json({ error: "Failed to export audit log" }, { status: 500 });
  }
}
