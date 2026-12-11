import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext, parseBudgetToPaise } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertDealInCompany,
  assertLeadInCompany,
  assertUserInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

const CreateCommissionSchema = z
  .object({
    leadId: z.string().min(1).max(64).optional(),
    leadName: z.string().min(1).max(120).optional(),
    propertyTitle: z.string().min(1, "propertyTitle is required").max(200),
    locality: z.string().max(120).optional().default(""),
    builder: z.string().max(120).optional().default(""),
    dealValue: z.union([z.string().min(1).max(64), z.number().positive()]),
    commissionRate: z.number().min(0).max(100).optional().default(2.0),
    commissionAmount: z.union([z.string().max(64), z.number().nonnegative()]).optional(),
    agentSplit: z.string().max(64).optional(),
    agentId: z.string().min(1).max(64).optional(),
    agentName: z.string().min(1).max(120).optional(),
  })
  .strict();

const DEAL_STATUSES = [
  "Draft",
  "Pending",
  "Invoice sent",
  "Overdue 12d",
  "Received",
  "Cancelled",
] as const;

const PatchCommissionSchema = z
  .object({
    id: z.string().min(1).max(64),
    status: z.enum(DEAL_STATUSES),
  })
  .strict();

const ALLOWED_DEAL_TRANSITIONS: Record<string, string[]> = {
  Draft: ["Pending", "Invoice sent", "Cancelled"],
  Pending: ["Invoice sent", "Overdue 12d", "Received", "Cancelled"],
  "Invoice sent": ["Overdue 12d", "Received", "Cancelled"],
  "Overdue 12d": ["Invoice sent", "Received", "Cancelled"],
  Received: [],
  Cancelled: [],
};

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["commission:view_all", "commission:view_team", "commission:view_own"]);

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const builder = searchParams.get("builder");

    const where = scopeByOwnership(
      ctx,
      { companyId: ctx.companyId },
      {
        viewAllPermissions: ["commission:view_all", "commission:view_team"],
        ownerIdField: undefined,
        ownerNameField: "agentName",
      }
    );

    const rows = await db.deal.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { lead: { select: { name: true, locality: true } } },
    });

    let deals = rows.map((d) => ({
      id: d.id,
      leadName: d.lead?.name || "",
      propertyTitle: d.propertyTitle || "",
      locality: d.locality || d.lead?.locality || "",
      builder: d.builder || "",
      dealValue: formatRupeeShort(d.dealValuePaise, true),
      commissionRate: d.commissionRate ?? 2.0,
      commissionAmount: formatRupeeShort(d.brokeragePaise, true),
      agentSplit: d.agentSplit || "₹0",
      agentName: d.agentName || "Unassigned",
      status: d.status,
      date: d.createdAt.toISOString().split("T")[0],
      dueDate: d.dueDate || undefined,
      brokeragePaise: toJsonSafe(d.brokeragePaise),
    }));

    if (status) {
      deals = deals.filter((d) => d.status.toLowerCase() === status.toLowerCase());
    }
    if (builder) {
      deals = deals.filter((d) => d.builder.toLowerCase().includes(builder.toLowerCase()));
    }

    const toLakhs = (items: typeof deals) =>
      items.reduce((sum, d) => sum + Number(d.brokeragePaise) / 100 / 100000, 0);

    const earned = toLakhs(deals.filter((d) => d.status === "Received"));
    const pending = toLakhs(
      deals.filter((d) => d.status === "Invoice sent" || d.status === "Pending")
    );
    const overdue = toLakhs(deals.filter((d) => d.status === "Overdue 12d"));

    return NextResponse.json(
      toJsonSafe({
        success: true,
        deals,
        totalCount: deals.length,
        metrics: {
          totalEarnedLakhs: earned.toFixed(2),
          pendingPayoutLakhs: pending.toFixed(2),
          overduePayoutLakhs: overdue.toFixed(2),
          overdueCount: deals.filter((d) => d.status === "Overdue 12d").length,
        },
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch commissions:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch deals and commissions" },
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
    requirePermission(ctx, "deals:create");

    const rawBody = await req.json();
    const parsed = CreateCommissionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (!data.leadId && !data.leadName) {
      return NextResponse.json(
        { success: false, error: "leadId or leadName is required" },
        { status: 400 }
      );
    }

    let targetLead;
    if (data.leadId) {
      targetLead = await assertLeadInCompany(data.leadId, ctx.companyId);
    } else {
      targetLead = await db.lead.findFirst({
        where: {
          companyId: ctx.companyId,
          name: { equals: data.leadName!, mode: "insensitive" },
        },
      });
      if (!targetLead) {
        return NextResponse.json(
          { success: false, error: "Please select a valid lead from the database." },
          { status: 404 }
        );
      }
    }

    let resolvedAgentName = data.agentName || ctx.userName;
    if (data.agentId) {
      const verifiedAgent = await assertUserInCompany(data.agentId, ctx.companyId);
      resolvedAgentName = verifiedAgent.name;
    }

    const dealValuePaise =
      typeof data.dealValue === "number"
        ? Math.round(data.dealValue * 100)
        : parseBudgetToPaise(data.dealValue);

    const brokeragePaise =
      data.commissionAmount !== undefined
        ? typeof data.commissionAmount === "number"
          ? Math.round(data.commissionAmount * 100)
          : parseBudgetToPaise(data.commissionAmount)
        : Math.round((dealValuePaise * data.commissionRate) / 100);

    const created = await db.deal.create({
      data: {
        companyId: ctx.companyId,
        leadId: targetLead.id,
        dealValuePaise: BigInt(dealValuePaise),
        brokeragePaise: BigInt(brokeragePaise),
        propertyTitle: data.propertyTitle,
        locality: data.locality || targetLead.locality || "",
        builder: data.builder,
        commissionRate: data.commissionRate,
        agentSplit: data.agentSplit || formatRupeeShort(Math.round(brokeragePaise / 2), true),
        agentName: resolvedAgentName,
        status: "Invoice sent",
      },
    });

    await db.lead.updateMany({
      where: { id: targetLead.id, companyId: ctx.companyId },
      data: { status: "Won" },
    });

    await db.leadActivity.create({
      data: {
        leadId: targetLead.id,
        type: "stage_change",
        title: "Deal Closed & Won",
        description: `Closed ${data.propertyTitle} (${formatRupeeShort(dealValuePaise, true)}) with commission ${formatRupeeShort(brokeragePaise, true)}.`,
        operator: ctx.userName,
      },
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        deal: {
          id: created.id,
          leadId: targetLead.id,
          leadName: targetLead.name,
          propertyTitle: created.propertyTitle || "",
          locality: created.locality || targetLead.locality || "",
          builder: created.builder || "",
          dealValue: formatRupeeShort(created.dealValuePaise, true),
          dealValuePaise: created.dealValuePaise,
          commissionRate: created.commissionRate ?? data.commissionRate,
          commissionAmount: formatRupeeShort(created.brokeragePaise, true),
          agentSplit: created.agentSplit || "₹0",
          agentName: created.agentName || resolvedAgentName,
          status: created.status,
          date: created.createdAt.toISOString().split("T")[0],
          brokeragePaise: created.brokeragePaise,
        },
      }),
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to log deal:", error);
    return NextResponse.json(
      { success: false, error: "Failed to log deal commission" },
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
    requirePermission(ctx, "commissions:manage");

    const rawBody = await req.json();
    const parsed = PatchCommissionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { id, status: nextStatus } = parsed.data;
    const existing = await assertDealInCompany(id, ctx.companyId);

    if (existing.status !== nextStatus) {
      const allowedNext = ALLOWED_DEAL_TRANSITIONS[existing.status] ?? [];
      if (!allowedNext.includes(nextStatus)) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid commission status transition from "${existing.status}" to "${nextStatus}"`,
          },
          { status: 400 }
        );
      }
    }

    const updated = await db.deal.updateMany({
      where: { id: existing.id, companyId: ctx.companyId },
      data: { status: nextStatus },
    });
    if (updated.count !== 1) {
      return NextResponse.json({ success: false, error: "Deal not found" }, { status: 404 });
    }

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "deal",
        entityId: existing.id,
        action: "UPDATE",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: { previousStatus: existing.status, newStatus: nextStatus },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update deal status:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update deal status" },
      { status: 500 }
    );
  }
}
