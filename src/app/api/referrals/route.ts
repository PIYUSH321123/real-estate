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

const CreateReferralSchema = z
  .object({
    referrerName: z.string().trim().min(2).max(120),
    relation: z.string().trim().min(1).max(80).default("Past Buyer"),
    rewardAmount: z.string().trim().max(64).optional().default("₹0"),
    rewardStatus: z.enum(["No reward yet", "Due", "Paid"]).optional().default("No reward yet"),
  })
  .strict();

const PatchReferralSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    rewardStatus: z.enum(["No reward yet", "Due", "Paid"]).optional(),
    rewardAmount: z.string().trim().max(64).optional(),
    leadsSent: z.number().int().min(0).max(10000).optional(),
    closedDeals: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get("limit") || "50");
    const pageParam = Number(searchParams.get("page") || "1");
    const take = Math.min(Math.max(Number.isFinite(limitParam) ? Math.trunc(limitParam) : 50, 1), 100);
    const page = Math.max(Number.isFinite(pageParam) ? Math.trunc(pageParam) : 1, 1);

    const [rows, total] = await Promise.all([
      db.referral.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { createdAt: "desc" },
        take,
        skip: (page - 1) * take,
      }),
      db.referral.count({ where: { companyId: ctx.companyId } }),
    ]);

    return NextResponse.json(
      toJsonSafe({
        success: true,
        referrals: rows,
        total,
        page,
        limit: take,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /api/referrals error:", error);
    return NextResponse.json({ error: "Failed to fetch referrals." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:create", "deals:create"]);

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateReferralSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const referral = await db.$transaction(async (tx) => {
      const created = await tx.referral.create({
        data: {
          companyId: ctx.companyId,
          referrerName: parsed.data.referrerName,
          relation: parsed.data.relation,
          leadsSent: 0,
          closedDeals: 0,
          rewardAmount: parsed.data.rewardAmount,
          rewardStatus: parsed.data.rewardStatus,
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "referral",
          entityId: created.id,
          action: "CREATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            referrerName: created.referrerName,
            relation: created.relation,
          },
        },
      });

      return created;
    });

    return NextResponse.json(toJsonSafe({ success: true, referral }), { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /api/referrals error:", error);
    return NextResponse.json({ error: "Failed to create referral." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "commissions:manage");

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchReferralSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { id, ...updates } = parsed.data;
    const updated = await db.$transaction(async (tx) => {
      const existing = await tx.referral.findFirst({
        where: { id, companyId: ctx.companyId },
      });
      if (!existing) {
        throw new NotFoundError("Referral not found");
      }

      const res = await tx.referral.updateMany({
        where: { id, companyId: ctx.companyId },
        data: updates,
      });
      if (res.count !== 1) {
        throw new NotFoundError("Referral not found");
      }

      const fresh = await tx.referral.findFirst({
        where: { id, companyId: ctx.companyId },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "referral",
          entityId: id,
          action: "UPDATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: updates,
        },
      });

      return fresh;
    });

    return NextResponse.json(toJsonSafe({ success: true, referral: updated }));
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("PATCH /api/referrals error:", error);
    return NextResponse.json({ error: "Failed to update referral." }, { status: 500 });
  }
}
