import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import {
  handleTenantGuardError,
  NotFoundError,
  requireAnyPermission,
  requirePermission,
} from "@/lib/tenant-guard";

const DOCUMENT_STATUSES = [
  "Missing",
  "Draft",
  "Requested",
  "Received",
  "Verified",
  "Signed",
  "Rejected",
] as const;

const CreateDocumentSchema = z
  .object({
    dealName: z.string().trim().min(1).max(200),
    docTitle: z.string().trim().min(1).max(200),
    requiredFor: z.string().trim().max(120).optional().default("Legal & Registration"),
    status: z.enum(DOCUMENT_STATUSES).optional().default("Missing"),
    note: z.string().trim().max(500).optional().default("Requested from buyer/seller"),
  })
  .strict();

const PatchDocumentSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    status: z.enum(DOCUMENT_STATUSES),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["deals:view_all", "deals:view_team", "deals:view_own"]);

    const { searchParams } = new URL(req.url);
    const dealName = searchParams.get("dealName");
    const status = searchParams.get("status");
    const limitParam = Number(searchParams.get("limit") || "100");
    const take = Math.min(Math.max(Number.isFinite(limitParam) ? Math.trunc(limitParam) : 100, 1), 100);

    const docs = await db.documentRecord.findMany({
      where: {
        companyId: ctx.companyId,
        ...(dealName ? { dealName: { equals: dealName, mode: "insensitive" } } : {}),
        ...(status ? { status: { equals: status, mode: "insensitive" } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take,
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        documents: docs,
        totalCount: docs.length,
        verifiedCount: docs.filter(
          (d) => d.status === "Verified" || d.status === "Received" || d.status === "Signed"
        ).length,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch documents:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch document checklists" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["deals:create", "deals:edit"]);

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateDocumentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { dealName, docTitle, requiredFor, status, note } = parsed.data;

    const newDoc = await db.$transaction(async (tx) => {
      const created = await tx.documentRecord.create({
        data: {
          companyId: ctx.companyId,
          dealName,
          docTitle,
          status,
          note,
          requiredFor,
        },
      });

      await tx.notification.create({
        data: {
          companyId: ctx.companyId,
          userId: ctx.userId,
          userName: ctx.userName,
          type: "document",
          title: "Document Request Created",
          message: `Document checklist item added: ${docTitle} (${dealName}).`,
          linkUrl: "/documents",
          severity: "info",
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "document",
          entityId: created.id,
          action: "CREATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: { dealName, docTitle, status },
        },
      });

      return created;
    });

    return NextResponse.json(toJsonSafe({ success: true, document: newDoc }), { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create document:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create document request" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "deals:edit");

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchDocumentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { id, status, note } = parsed.data;
    const updated = await db.$transaction(async (tx) => {
      const existing = await tx.documentRecord.findFirst({
        where: { id, companyId: ctx.companyId },
      });
      if (!existing) {
        throw new NotFoundError("Document not found");
      }

      const res = await tx.documentRecord.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          status,
          ...(note !== undefined ? { note } : {}),
        },
      });
      if (res.count !== 1) {
        throw new NotFoundError("Document not found");
      }

      const fresh = await tx.documentRecord.findFirst({
        where: { id, companyId: ctx.companyId },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "document",
          entityId: id,
          action: "UPDATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            status: { from: existing.status, to: status },
            ...(note !== undefined ? { note } : {}),
          },
        },
      });

      return fresh;
    });

    return NextResponse.json(toJsonSafe({ success: true, document: updated }));
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update document:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update document status" },
      { status: 500 }
    );
  }
}
