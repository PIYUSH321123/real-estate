import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import { toJsonSafe } from "@/lib/serialize";
import { formatInrCompact } from "@/lib/utils/money-format";
import {
  computeCommissionServerSide,
  parseDecimalToScaledBigInt,
  paiseToDecimalString,
} from "@/lib/services/commission-math";
import {
  assertTaxConfigReadyForDeal,
  COMMISSION_OVERDUE_SLA_DAYS,
  evaluateInvoiceOverdue,
  parseStoredTaxConfig,
  TaxConfigSchema,
} from "@/lib/validation/tax-config";
import {
  assertDealInCompany,
  assertLeadInCompany,
  assertPropertyInCompany,
  assertUserInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";
import { checkScopedRateLimit } from "@/lib/rate-limit";

const CreateCommissionSchema = z
  .object({
    leadId: z.string().trim().min(1, "Lead selection is required").max(64),
    propertyId: z.string().trim().min(1).max(64).optional(),
    propertyTitle: z.string().trim().min(2, "Property title is required").max(200),
    locality: z.string().trim().max(120).optional().default(""),
    builder: z.string().trim().min(1, "Developer / builder name is required").max(120),
    dealValueRupees: z.union([
      z.number().positive("Sale consideration must be positive").max(1_000_000_000_000),
      z.string().trim().regex(/^\d+(\.\d{1,2})?$/, "Enter a valid positive amount"),
    ]),
    commissionRate: z.number().min(0.1, "Brokerage % must be at least 0.1%").max(25, "Brokerage % cannot exceed 25%"),
    agentSplitPct: z.number().min(0).max(100),
    agencySplitPct: z.number().min(0).max(100),
    agentId: z.string().trim().min(1).max(64).optional(),
    initialStatus: z.enum(["Pending", "Invoice sent"]).optional().default("Invoice sent"),
  })
  .strict()
  .refine((d) => Math.abs(d.agentSplitPct + d.agencySplitPct - 100) < 0.001, {
    message: "Agent split % and Agency split % must total exactly 100%.",
  });

const ALLOWED_STATUS_INPUTS = [
  "Draft",
  "Pending",
  "Invoice sent",
  "Overdue",
  "Overdue 12d",
  "Received",
  "Cancelled",
] as const;

const UpdateDealStatusSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    status: z.enum(ALLOWED_STATUS_INPUTS),
  })
  .strict();

const UpdateTaxConfigActionSchema = z
  .object({
    action: z.literal("update_tax_config"),
    taxConfig: TaxConfigSchema,
  })
  .strict();

const PatchCommissionSchema = z.union([UpdateTaxConfigActionSchema, UpdateDealStatusSchema]);

const ALLOWED_DEAL_TRANSITIONS: Record<string, string[]> = {
  Draft: ["Pending", "Invoice sent", "Cancelled"],
  Pending: ["Invoice sent", "Overdue", "Received", "Cancelled"],
  "Invoice sent": ["Overdue", "Received", "Cancelled"],
  Overdue: ["Invoice sent", "Received", "Cancelled"],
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
    requireAnyPermission(ctx, [
      "commission:view_all",
      "commission:view_team",
      "commission:view_own",
    ]);

    const { searchParams } = new URL(req.url);
    const statusParam = (searchParams.get("status") || "all").trim().toLowerCase();
    const searchParam = (searchParams.get("search") || "").trim().toLowerCase();

    const canViewAll =
      hasPermission(ctx.userRole, "commission:view_all") ||
      hasPermission(ctx.userRole, "commission:view_team");

    const dealWhere = canViewAll
      ? { companyId: ctx.companyId }
      : scopeByOwnership(
          ctx,
          { companyId: ctx.companyId },
          {
            viewAllPermissions: ["commission:view_all", "commission:view_team"],
            ownerIdField: "agentId",
            ownerNameField: "agentName",
          }
        );

    const leadWhere = canViewAll
      ? { companyId: ctx.companyId }
      : scopeByOwnership(ctx, { companyId: ctx.companyId });

    const [rows, accessConfig, assignableAgents, selectableLeads, selectableProperties] =
      await Promise.all([
        db.deal.findMany({
          where: dealWhere,
          orderBy: { createdAt: "desc" },
          take: 250,
          include: {
            lead: { select: { id: true, name: true, locality: true } },
            property: { select: { id: true, title: true, locality: true, builder: true } },
          },
        }),
        db.companyAccessConfig.findUnique({
          where: { companyId: ctx.companyId },
          select: { taxConfig: true },
        }),
        db.user.findMany({
          where: { companyId: ctx.companyId, isActive: true },
          select: { id: true, name: true, role: true },
          orderBy: { name: "asc" },
          take: 100,
        }),
        db.lead.findMany({
          where: leadWhere,
          select: {
            id: true,
            name: true,
            bhk: true,
            locality: true,
            status: true,
            assignedTherapistId: true,
            assignedAgentName: true,
          },
          orderBy: { createdAt: "desc" },
          take: 150,
        }),
        db.property.findMany({
          where: { companyId: ctx.companyId },
          select: {
            id: true,
            title: true,
            locality: true,
            builder: true,
            pricePaise: true,
            priceDisplay: true,
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
      ]);

    const taxConfig = parseStoredTaxConfig(accessConfig?.taxConfig);

    // Map deals faithfully preserving NULL as null (UI displays "—")
    const mappedDeals = rows.map((d) => {
      const sla = evaluateInvoiceOverdue({
        status: d.status,
        invoicedAt: d.invoicedAt,
      });

      const normalizedStatus =
        sla.effectiveStatus === "Overdue 12d" || sla.effectiveStatus === "Overdue"
          ? "Overdue"
          : sla.effectiveStatus;

      const dealValueInr = paiseToDecimalString(d.dealValuePaise);
      const brokerageInr = paiseToDecimalString(d.brokeragePaise);

      const gstAmountStr = d.gstAmount !== null ? d.gstAmount.toString() : null;
      const tdsAmountStr = d.tdsAmount !== null ? d.tdsAmount.toString() : null;
      const netPayableStr = d.netPayableAmount !== null ? d.netPayableAmount.toString() : null;
      const agentSplitPctNum =
        d.agentSplitPct !== null ? Number(d.agentSplitPct.toString()) : null;
      const agentSplitAmountStr =
        d.agentSplitAmount !== null ? d.agentSplitAmount.toString() : null;

      return {
        id: d.id,
        leadId: d.leadId,
        leadName: d.lead?.name || "",
        propertyId: d.propertyId,
        propertyTitle: d.property?.title || d.propertyTitle || "",
        locality: d.locality || d.property?.locality || d.lead?.locality || "",
        builder: d.builder || d.property?.builder || "",
        dealValuePaise: toJsonSafe(d.dealValuePaise),
        dealValueInr,
        dealValueFormatted: formatInrCompact(d.dealValuePaise, { isPaise: true }),
        commissionRate: d.commissionRate ?? 0,
        brokeragePaise: toJsonSafe(d.brokeragePaise),
        commissionInr: brokerageInr,
        commissionFormatted: formatInrCompact(d.brokeragePaise, { isPaise: true }),
        gstRatePct: d.gstRatePct !== null ? Number(d.gstRatePct.toString()) : null,
        gstAmountInr: gstAmountStr,
        gstFormatted: gstAmountStr ? formatInrCompact(gstAmountStr) : "—",
        tdsRatePct: d.tdsRatePct !== null ? Number(d.tdsRatePct.toString()) : null,
        tdsAmountInr: tdsAmountStr,
        tdsFormatted: tdsAmountStr ? formatInrCompact(tdsAmountStr) : "—",
        netPayableInr: netPayableStr,
        netPayableFormatted: netPayableStr ? formatInrCompact(netPayableStr) : "—",
        agentSplitPct: agentSplitPctNum,
        agentSplitAmountInr: agentSplitAmountStr,
        agentSplitFormatted: agentSplitAmountStr
          ? formatInrCompact(agentSplitAmountStr)
          : "—",
        legacyAgentSplitDisplay: d.agentSplit || null,
        agentId: d.agentId,
        agentName: d.agentName || "Unassigned",
        status: normalizedStatus,
        rawStatus: d.status,
        isOverdueBySla: sla.isOverdueBySla,
        daysSinceInvoice: sla.daysSinceInvoice,
        invoicedAt: d.invoicedAt ? d.invoicedAt.toISOString().split("T")[0] : null,
        receivedAt: d.receivedAt ? d.receivedAt.toISOString().split("T")[0] : null,
        date: d.createdAt.toISOString().split("T")[0],
      };
    });

    // Exact BigInt sums across ALL scoped deals (matching tab counts)
    const receivedDeals = mappedDeals.filter((d) => d.status === "Received");
    const invoicedDeals = mappedDeals.filter((d) => d.status === "Invoice sent");
    const pendingDeals = mappedDeals.filter((d) => d.status === "Pending");
    const overdueDeals = mappedDeals.filter((d) => d.status === "Overdue");

    const sumBrokeragePaise = (list: typeof mappedDeals) =>
      list.reduce((acc, d) => acc + BigInt(String(d.brokeragePaise || "0")), BigInt(0));

    const receivedPaise = sumBrokeragePaise(receivedDeals);
    const pendingPaise = sumBrokeragePaise([...invoicedDeals, ...pendingDeals]);
    const overduePaise = sumBrokeragePaise(overdueDeals);

    let agentSplitsTotalPaise = BigInt(0);
    let hasDecimalSplits = false;
    for (const d of mappedDeals) {
      if (d.agentSplitAmountInr !== null) {
        hasDecimalSplits = true;
        agentSplitsTotalPaise += parseDecimalToScaledBigInt(d.agentSplitAmountInr, 2);
      }
    }

    const filteredDeals = mappedDeals.filter((d) => {
      if (searchParam) {
        const hay = `${d.leadName} ${d.propertyTitle} ${d.builder} ${d.agentName}`.toLowerCase();
        if (!hay.includes(searchParam)) return false;
      }
      if (statusParam === "all") return true;
      if (statusParam === "received") return d.status === "Received";
      if (statusParam === "invoiced") return d.status === "Invoice sent";
      if (statusParam === "pending") return d.status === "Pending";
      if (statusParam === "overdue") return d.status === "Overdue";
      return d.status.toLowerCase() === statusParam;
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        scope: canViewAll ? "team" : "self",
        slaDays: COMMISSION_OVERDUE_SLA_DAYS,
        taxConfig,
        deals: filteredDeals,
        counts: {
          all: mappedDeals.length,
          received: receivedDeals.length,
          invoiced: invoicedDeals.length,
          pending: pendingDeals.length,
          overdue: overdueDeals.length,
        },
        metrics: {
          receivedFormatted:
            receivedDeals.length > 0
              ? formatInrCompact(receivedPaise, { isPaise: true })
              : "—",
          receivedCount: receivedDeals.length,
          pendingFormatted:
            invoicedDeals.length + pendingDeals.length > 0
              ? formatInrCompact(pendingPaise, { isPaise: true })
              : "—",
          pendingCount: invoicedDeals.length + pendingDeals.length,
          overdueFormatted:
            overdueDeals.length > 0
              ? formatInrCompact(overduePaise, { isPaise: true })
              : "—",
          overdueCount: overdueDeals.length,
          agentSplitsFormatted: hasDecimalSplits
            ? formatInrCompact(agentSplitsTotalPaise, { isPaise: true })
            : "—",
          trackedSplitsCount: mappedDeals.filter((d) => d.agentSplitAmountInr !== null).length,
        },
        options: {
          agents: assignableAgents,
          leads: selectableLeads,
          properties: selectableProperties.map((p) => ({
            id: p.id,
            title: p.title,
            locality: p.locality,
            builder: p.builder || "",
            priceRupees: p.pricePaise ? Number(p.pricePaise) / 100 : 0,
            priceDisplay: p.priceDisplay,
          })),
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

    const rate = await checkScopedRateLimit({
      scope: "commissions_create",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many deal creation requests. Wait a moment." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateCommissionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const targetLead = await assertLeadInCompany(data.leadId, ctx.companyId);

    const targetProperty = data.propertyId
      ? await assertPropertyInCompany(data.propertyId, ctx.companyId)
      : null;

    // Resolve closing agent (agents cannot attribute a deal to another agent unless permitted)
    const canAssignOther =
      hasPermission(ctx.userRole, "deals:approve") ||
      hasPermission(ctx.userRole, "leads:reassign");
    let resolvedAgentId = ctx.userId;
    let resolvedAgentName = ctx.userName;
    if (data.agentId && canAssignOther) {
      const verifiedAgent = await assertUserInCompany(data.agentId, ctx.companyId);
      resolvedAgentId = verifiedAgent.id;
      resolvedAgentName = verifiedAgent.name;
    }

    const accessConfig = await db.companyAccessConfig.findUnique({
      where: { companyId: ctx.companyId },
      select: { taxConfig: true },
    });
    const taxConfig = parseStoredTaxConfig(accessConfig?.taxConfig);
    const readiness = assertTaxConfigReadyForDeal(taxConfig);
    if (!readiness.ok) {
      return NextResponse.json(
        { error: readiness.error, code: readiness.code },
        { status: 400 }
      );
    }

    // Server-side float-free Decimal calculations (never trust client amounts)
    const math = computeCommissionServerSide({
      dealValueRupees: data.dealValueRupees,
      brokerageRatePct: data.commissionRate,
      agentSplitPct: data.agentSplitPct,
      gstRatePct: taxConfig.gstRatePct,
      tdsRatePct: taxConfig.tdsApplicable ? taxConfig.tdsRatePct : null,
    });

    const now = new Date();
    const invoicedAt = data.initialStatus === "Invoice sent" ? now : null;

    const created = await db.$transaction(async (tx) => {
      const row = await tx.deal.create({
        data: {
          companyId: ctx.companyId,
          leadId: targetLead.id,
          propertyId: targetProperty?.id || null,
          agentId: resolvedAgentId,
          agentName: resolvedAgentName,
          dealValuePaise: math.dealValuePaise,
          brokeragePaise: math.brokeragePaise,
          propertyTitle: targetProperty?.title || data.propertyTitle,
          locality: data.locality || targetProperty?.locality || targetLead.locality || "",
          builder: data.builder || targetProperty?.builder || "",
          commissionRate: data.commissionRate,
          agentSplitPct: new Prisma.Decimal(math.agentSplitPctStr),
          agentSplitAmount: new Prisma.Decimal(math.agentSplitDecimal),
          agentSplit: formatInrCompact(math.agentSplitPaise, { isPaise: true }),
          gstRatePct: math.gstRatePctStr !== null ? new Prisma.Decimal(math.gstRatePctStr) : null,
          gstAmount: math.gstDecimal !== null ? new Prisma.Decimal(math.gstDecimal) : null,
          tdsRatePct: math.tdsRatePctStr !== null ? new Prisma.Decimal(math.tdsRatePctStr) : null,
          tdsAmount: math.tdsDecimal !== null ? new Prisma.Decimal(math.tdsDecimal) : null,
          netPayableAmount: new Prisma.Decimal(math.netPayableDecimal),
          status: data.initialStatus,
          invoicedAt,
        },
      });

      await tx.lead.updateMany({
        where: { id: targetLead.id, companyId: ctx.companyId },
        data: { status: "Won", convertedAt: now },
      });

      await tx.leadActivity.create({
        data: {
          leadId: targetLead.id,
          type: "stage_change",
          title: "Deal Closed & Won",
          description: `Logged deal for ${row.propertyTitle} (${formatInrCompact(math.dealValuePaise, { isPaise: true })}); gross brokerage ${formatInrCompact(math.brokeragePaise, { isPaise: true })}.`,
          operator: ctx.userName,
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "deal",
          entityId: row.id,
          action: "CREATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            propertyTitle: row.propertyTitle,
            commissionRate: data.commissionRate,
            agentSplitPct: math.agentSplitPctStr,
            status: row.status,
          },
        },
      });

      return row;
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        dealId: created.id,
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
    if (ctx.userRole.toUpperCase() !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only workspace administrators may manage commission payouts or tax settings." },
        { status: 403 }
      );
    }
    requirePermission(ctx, "commissions:manage");

    const rate = await checkScopedRateLimit({
      scope: "commissions_admin",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many payout or tax configuration requests. Please wait." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchCommissionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // 1. Update tenant SAC / GST / TDS settings
    if ("action" in parsed.data && parsed.data.action === "update_tax_config") {
      const cfg = parsed.data.taxConfig;
      await db.$transaction(async (tx) => {
        await tx.companyAccessConfig.upsert({
          where: { companyId: ctx.companyId },
          update: { taxConfig: cfg as unknown as Prisma.InputJsonValue },
          create: {
            companyId: ctx.companyId,
            taxConfig: cfg as unknown as Prisma.InputJsonValue,
          },
        });

        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "tax_config",
            entityId: ctx.companyId,
            action: "UPDATE",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: cfg,
          },
        });
      });

      return NextResponse.json({
        success: true,
        taxConfig: parseStoredTaxConfig(cfg),
      });
    }

    // 2. Update deal payout status
    const { id, status: nextStatus } = parsed.data as z.infer<typeof UpdateDealStatusSchema>;
    const existing = await assertDealInCompany(id, ctx.companyId);

    if (existing.status !== nextStatus) {
      const allowedNext = ALLOWED_DEAL_TRANSITIONS[existing.status] ?? [];
      if (!allowedNext.includes(nextStatus)) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid status transition from "${existing.status}" to "${nextStatus}"`,
          },
          { status: 400 }
        );
      }
    }

    const now = new Date();
    await db.$transaction(async (tx) => {
      const updated = await tx.deal.updateMany({
        where: { id: existing.id, companyId: ctx.companyId },
        data: {
          status: nextStatus,
          ...(nextStatus === "Invoice sent" && !existing.invoicedAt ? { invoicedAt: now } : {}),
          ...(nextStatus === "Received" && !existing.receivedAt ? { receivedAt: now } : {}),
        },
      });
      if (updated.count !== 1) {
        throw new Error("DEAL_NOT_FOUND");
      }

      await tx.auditLog.create({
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
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "DEAL_NOT_FOUND") {
      return NextResponse.json({ success: false, error: "Deal not found" }, { status: 404 });
    }
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update deal:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update deal status" },
      { status: 500 }
    );
  }
}
