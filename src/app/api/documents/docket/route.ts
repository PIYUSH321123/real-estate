import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { normalizeDocumentStatus } from "@/lib/constants/documents";
import {
  formatMaskedAadhaar,
  hashDocumentToken,
  issueDocumentToken,
} from "@/lib/services/document-vault";
import { handleTenantGuardError, requirePermission } from "@/lib/tenant-guard";
import { getBrandExportSlug } from "@/config/site-config";

const CreateDocketSchema = z
  .object({
    dealName: z.string().trim().max(200).optional(),
  })
  .strict();

function csvCell(val: string | number | null | undefined): string {
  const str = String(val ?? "");
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

/**
 * POST /api/documents/docket
 * Admin-only: logs AuditLog and issues a short-lived (5 min), single-use signed token
 * to download the tenant's document checklist CSV docket.
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (ctx.userRole.toUpperCase() !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Admin role required to export document dockets" },
        { status: 403 }
      );
    }
    requirePermission(ctx, "data_backup:export");

    const rate = await checkScopedRateLimit({
      scope: "documents_docket_export",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 15,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many docket export requests. Please wait." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsed = CreateDocketSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid export request" }, { status: 400 });
    }

    const { rawToken, expiresAt } = await issueDocumentToken({
      companyId: ctx.companyId,
      purpose: "docket",
      createdById: ctx.userId,
      ttlSeconds: 300, // 5 min max
      maxUses: 1,
    });

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "document_docket",
        entityId: ctx.companyId,
        action: "EXPORT_TOKEN_ISSUED",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          dealName: parsed.data.dealName || "ALL_DEALS",
          expiresAt: expiresAt.toISOString(),
        },
      },
    });

    const params = new URLSearchParams({ token: rawToken });
    if (parsed.data.dealName) {
      params.set("dealName", parsed.data.dealName);
    }

    return NextResponse.json(
      {
        success: true,
        downloadUrl: `/api/documents/docket?${params.toString()}`,
        expiresAt: expiresAt.toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed issuing document docket export token");
    return NextResponse.json({ error: "Failed to prepare docket export" }, { status: 500 });
  }
}

/**
 * GET /api/documents/docket?token=...
 * Consumes single-use admin docket token atomically, enforces ADMIN + matching companyId,
 * writes AuditLog, and streams CSV without PII storage paths or signed URLs.
 */
export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (ctx.userRole.toUpperCase() !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    requirePermission(ctx, "data_backup:export");

    const { searchParams } = new URL(req.url);
    const rawToken = (searchParams.get("token") || "").trim();
    const dealName = (searchParams.get("dealName") || "").trim();
    if (!rawToken || rawToken.length < 20) {
      return NextResponse.json({ error: "Invalid export token" }, { status: 400 });
    }

    const tokenHash = hashDocumentToken(rawToken);
    const now = new Date();

    const docs = await db.$transaction(async (tx) => {
      const tokenRow = await tx.documentUploadToken.findUnique({
        where: { tokenHash },
      });
      if (
        !tokenRow ||
        tokenRow.purpose !== "docket" ||
        tokenRow.companyId !== ctx.companyId ||
        tokenRow.usedAt !== null ||
        tokenRow.expiresAt <= now
      ) {
        return null;
      }

      const consumed = await tx.documentUploadToken.updateMany({
        where: {
          id: tokenRow.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          usedAt: now,
          useCount: { increment: 1 },
        },
      });
      if (consumed.count !== 1) {
        return null;
      }

      const records = await tx.documentRecord.findMany({
        where: {
          companyId: ctx.companyId,
          ...(dealName ? { dealName: { equals: dealName, mode: "insensitive" } } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 1000,
        select: {
          id: true,
          dealName: true,
          dealType: true,
          docTitle: true,
          requiredFor: true,
          status: true,
          note: true,
          aadhaarLast4: true,
          rejectionReason: true,
          verifiedAt: true,
          consentAcceptedAt: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "document_docket",
          entityId: ctx.companyId,
          action: "EXPORT_DOWNLOADED",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            recordCount: records.length,
            dealName: dealName || "ALL_DEALS",
          },
        },
      });

      return records;
    });

    if (!docs) {
      return NextResponse.json(
        { error: "Export link expired or already used. Request a fresh export." },
        { status: 410 }
      );
    }

    const header = [
      "Document ID",
      "Deal Name",
      "Deal Type",
      "Document Title",
      "Track",
      "Workflow Status",
      "Masked Aadhaar Ref",
      "Consent Captured At",
      "Verified At",
      "Rejection Reason",
      "Audit Note",
      "Created At",
    ];
    const rows = docs.map((d) =>
      [
        d.id,
        d.dealName,
        d.dealType || "",
        d.docTitle,
        d.requiredFor,
        normalizeDocumentStatus(d.status),
        formatMaskedAadhaar(d.aadhaarLast4) || "",
        d.consentAcceptedAt ? d.consentAcceptedAt.toISOString() : "",
        d.verifiedAt ? d.verifiedAt.toISOString() : "",
        d.rejectionReason || "",
        d.note,
        d.createdAt.toISOString(),
      ]
        .map(csvCell)
        .join(",")
    );

    const csv = [header.join(","), ...rows].join("\n");
    const filename = `${getBrandExportSlug()}-document-docket-${now.toISOString().slice(0, 10)}.csv`;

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
    console.error("Failed exporting document docket");
    return NextResponse.json({ error: "Failed to download docket" }, { status: 500 });
  }
}
