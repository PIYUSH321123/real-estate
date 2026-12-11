import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import {
  assertLeadInCompany,
  assertUserInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

export const dynamic = "force-dynamic";

const CreateDealSchema = z
  .object({
    leadId: z.string().min(1, "Lead ID is required").max(64),
    propertyTitle: z.string().min(1, "Property Title is required").max(200),
    locality: z.string().max(120).optional().default(""),
    builder: z.string().max(120).optional().default(""),
    dealValuePaise: z.number().int().positive().optional(),
    dealValueRupees: z.number().positive().optional(),
    commissionRate: z.number().min(0).max(100).default(2.0),
    agentSplitPercent: z.number().min(0).max(100).default(50),
    agentId: z.string().min(1).max(64).optional(),
    agentName: z.string().min(1).max(120).optional(),
  })
  .strict();

export async function GET(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["deals:view_all", "deals:view_team", "deals:view_own"]);

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const agent = searchParams.get("agent");

    const canViewAllOrTeam =
      hasPermission(ctx.userRole, "deals:view_all") ||
      hasPermission(ctx.userRole, "deals:view_team");

    const baseWhere: Record<string, unknown> = {
      companyId: ctx.companyId,
      ...(status && status !== "all" ? { status: { equals: status, mode: "insensitive" } } : {}),
      ...(canViewAllOrTeam && agent && agent !== "all"
        ? { agentName: { equals: agent, mode: "insensitive" } }
        : {}),
    };

    const where = scopeByOwnership(ctx, baseWhere, {
      viewAllPermissions: ["deals:view_all", "deals:view_team"],
      ownerIdField: undefined,
      ownerNameField: "agentName",
    });

    const rows = await db.deal.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { lead: { select: { name: true, mobile: true, locality: true } } },
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    const results = rows.map((d) => ({
      id: d.id,
      leadId: d.leadId,
      leadName: d.lead?.name || "",
      leadMobile: canViewFullPhone ? d.lead?.mobile || "" : maskPhoneNumber(d.lead?.mobile || ""),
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
    }));

    return NextResponse.json({ success: true, total: results.length, deals: results });
  } catch (error: unknown) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    return NextResponse.json(
      { success: false, error: "Failed to fetch deals" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "deals:create");

    const body = await request.json();
    const parsed = CreateDealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const verifiedLead = await assertLeadInCompany(data.leadId, ctx.companyId);

    let resolvedAgentName = data.agentName || ctx.userName;
    if (data.agentId) {
      const verifiedAgent = await assertUserInCompany(data.agentId, ctx.companyId);
      resolvedAgentName = verifiedAgent.name;
    }

    const dealValuePaise = data.dealValuePaise ?? Math.round((data.dealValueRupees || 0) * 100);
    const brokeragePaise = Math.round((dealValuePaise * data.commissionRate) / 100);
    const splitPaise = Math.round((brokeragePaise * data.agentSplitPercent) / 100);

    const deal = await db.deal.create({
      data: {
        companyId: ctx.companyId,
        leadId: verifiedLead.id,
        dealValuePaise: BigInt(dealValuePaise),
        brokeragePaise: BigInt(brokeragePaise),
        propertyTitle: data.propertyTitle,
        locality: data.locality || verifiedLead.locality || "",
        builder: data.builder,
        commissionRate: data.commissionRate,
        agentSplit: formatRupeeShort(splitPaise, true),
        agentName: resolvedAgentName,
        status: "Pending",
      },
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json(
      {
        success: true,
        deal: {
          id: deal.id,
          leadId: verifiedLead.id,
          leadName: verifiedLead.name,
          leadMobile: canViewFullPhone ? verifiedLead.mobile : maskPhoneNumber(verifiedLead.mobile),
          propertyTitle: deal.propertyTitle || "",
          locality: deal.locality || verifiedLead.locality || "",
          builder: deal.builder || "",
          dealValue: formatRupeeShort(deal.dealValuePaise, true),
          commissionRate: deal.commissionRate ?? data.commissionRate,
          commissionAmount: formatRupeeShort(deal.brokeragePaise, true),
          agentSplit: deal.agentSplit || "₹0",
          agentName: deal.agentName || resolvedAgentName,
          status: deal.status,
          date: deal.createdAt.toISOString().split("T")[0],
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    return NextResponse.json(
      { success: false, error: "Failed to create deal" },
      { status: 500 }
    );
  }
}
