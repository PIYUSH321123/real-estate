import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import {
  createEphemeralSignedDownloadUrl,
  isDownloadAllowedForDocument,
  StorageNotConfiguredError,
} from "@/lib/services/document-vault";
import {
  ForbiddenError,
  handleTenantGuardError,
  NotFoundError,
  requireAnyPermission,
} from "@/lib/tenant-guard";

/**
 * GET /api/documents/[id]/download
 * Authorizes caller (companyId + role + lead ownership), issues an ephemeral <=5 min signed
 * URL from private Supabase Storage without persisting or logging the URL, and writes AuditLog.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, [
      "deals:view_all",
      "deals:view_team",
      "deals:view_own",
      "deals:approve",
    ]);

    const rate = await checkScopedRateLimit({
      scope: "documents_download",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 60,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many download requests. Please wait." },
        { status: 429 }
      );
    }

    const { id } = await params;
    if (!id || id.length > 64) {
      return NextResponse.json({ error: "Invalid document ID" }, { status: 400 });
    }

    const doc = await db.documentRecord.findFirst({
      where: { id, companyId: ctx.companyId },
      select: {
        id: true,
        docTitle: true,
        status: true,
        storagePath: true,
        mimeType: true,
        leadId: true,
        lead: {
          select: {
            assignedTherapistId: true,
            assignedAgentName: true,
          },
        },
      },
    });

    if (!doc) {
      throw new NotFoundError("Document not found");
    }

    const canViewAll =
      hasPermission(ctx.userRole, "deals:view_all") ||
      hasPermission(ctx.userRole, "deals:view_team");
    if (
      !canViewAll &&
      doc.lead &&
      doc.lead.assignedTherapistId !== ctx.userId &&
      (doc.lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
    ) {
      throw new ForbiddenError("You do not have access to this buyer's documents.");
    }

    if (!doc.storagePath) {
      return NextResponse.json(
        { error: "No uploaded file attached to this checklist item yet." },
        { status: 404 }
      );
    }

    if (!isDownloadAllowedForDocument(doc.status)) {
      return NextResponse.json(
        {
          error:
            doc.status === "Pending scan"
              ? "Download blocked: file is pending malware scan."
              : "Download blocked: file failed malware verification.",
          code: "DOCUMENT_SCAN_BLOCKED",
        },
        { status: 403 }
      );
    }

    const signedUrl = await createEphemeralSignedDownloadUrl(doc.storagePath, 300);

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "document",
        entityId: doc.id,
        action: "DOWNLOAD_URL_ISSUED",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          expiresInSeconds: 300,
          mimeType: doc.mimeType || "application/octet-stream",
        },
      },
    });

    return NextResponse.json(
      {
        success: true,
        signedUrl,
        expiresInSeconds: 300,
        mimeType: doc.mimeType || "application/octet-stream",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to generate document download URL");
    return NextResponse.json(
      { error: "Failed to prepare secure document download" },
      { status: 500 }
    );
  }
}
