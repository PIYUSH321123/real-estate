import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import {
  handleTenantGuardError,
  NotFoundError,
  requireAnyPermission,
} from "@/lib/tenant-guard";

const CreateCoBrokingSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    locality: z.string().trim().min(1).max(120),
    type: z.string().trim().max(64).optional().default("Apartment"),
    priceDisplay: z.string().trim().min(1).max(64),
    commissionSplit: z.string().trim().max(32).optional().default("50/50"),
    sharedByAgent: z.string().trim().max(120).optional(),
  })
  .strict();

const PatchCoBrokingSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    agreementStatus: z.enum(["Signed by both", "Waiting for partner"]),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["properties:view_all", "properties:view_shared_only"]);

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const split = searchParams.get("split");
    const limitParam = Number(searchParams.get("limit") || "100");
    const take = Math.min(Math.max(Number.isFinite(limitParam) ? Math.trunc(limitParam) : 100, 1), 100);

    const listings = await db.coBrokingListing.findMany({
      where: {
        companyId: ctx.companyId,
        ...(status
          ? { OR: [{ agreementStatus: status }, { status }] }
          : {}),
        ...(split ? { commissionSplit: split } : {}),
      },
      orderBy: { createdAt: "desc" },
      take,
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        listings,
        total: listings.length,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch co-broking listings:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch co-broking listings" },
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
    requireAnyPermission(ctx, ["properties:create", "properties:edit", "properties:view_shared_only"]);

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateCoBrokingSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { title, locality, type, priceDisplay, commissionSplit, sharedByAgent } = parsed.data;

    const newListing = await db.$transaction(async (tx) => {
      const created = await tx.coBrokingListing.create({
        data: {
          companyId: ctx.companyId,
          title,
          locality,
          type,
          priceDisplay,
          commissionSplit,
          sharedByAgent: sharedByAgent || ctx.userName,
          status: "Available",
          agreementStatus: "Waiting for partner",
        },
      });

      await tx.notification.create({
        data: {
          companyId: ctx.companyId,
          userId: ctx.userId,
          userName: ctx.userName,
          type: "match",
          title: "Co-broking Listing Added",
          message: `${title} is now active in the network pool with ${created.commissionSplit} split.`,
          linkUrl: "/co-broking",
          severity: "info",
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "co_broking",
          entityId: created.id,
          action: "CREATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: { title, locality, commissionSplit },
        },
      });

      return created;
    });

    return NextResponse.json(toJsonSafe({ success: true, listing: newListing }), { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create co-broking listing:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create co-broking listing" },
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
    requireAnyPermission(ctx, ["properties:edit", "deals:approve", "deals:edit"]);

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchCoBrokingSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { id, agreementStatus } = parsed.data;
    const updated = await db.$transaction(async (tx) => {
      const existing = await tx.coBrokingListing.findFirst({
        where: { id, companyId: ctx.companyId },
      });
      if (!existing) {
        throw new NotFoundError("Co-broking listing not found");
      }

      const res = await tx.coBrokingListing.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          agreementStatus,
          ...(agreementStatus === "Signed by both" ? { status: "Signed" } : {}),
        },
      });
      if (res.count !== 1) {
        throw new NotFoundError("Co-broking listing not found");
      }

      const fresh = await tx.coBrokingListing.findFirst({
        where: { id, companyId: ctx.companyId },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "co_broking",
          entityId: id,
          action: "UPDATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: { agreementStatus: { from: existing.agreementStatus, to: agreementStatus } },
        },
      });

      return fresh;
    });

    return NextResponse.json(toJsonSafe({ success: true, listing: updated }));
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update co-broking agreement:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update co-broking agreement" },
      { status: 500 }
    );
  }
}
