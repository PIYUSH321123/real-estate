import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext, parseBudgetToPaise } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { matchLeadsForProperty } from "@/lib/services/property-matching";
import {
  assertPropertyInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";
import { toJsonSafe } from "@/lib/serialize";
import type { Lead, LeadSource, LeadStatus, Property, PropertyStatus, PropertyType } from "@/types/real-estate";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["properties:view_all", "properties:view_shared_only"]);

    const { id } = await params;
    const p = await assertPropertyInCompany(id, ctx.companyId);

    const leadWhere = scopeByOwnership(ctx, { companyId: ctx.companyId });
    const dbLeads = await db.lead.findMany({
      where: leadWhere,
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const property: Property = {
      id: p.id,
      slug: p.slug || p.id,
      title: p.title,
      project: p.builder || p.title,
      locality: p.locality,
      city: p.city || "",
      bhk: p.bhk,
      sqft: p.carpetAreaSqft || 0,
      price: p.pricePaise ? Number(p.pricePaise) / 100 : 0,
      pricePaise: p.pricePaise ? Number(p.pricePaise) : undefined,
      priceDisplay: p.priceDisplay,
      status: (p.status as PropertyStatus) || "Ready",
      type: (p.type as PropertyType) || "Apartment",
      isShared: p.isShared,
    };

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    const leads: Lead[] = dbLeads.map((l) => {
      const budgetPaiseNum = l.budgetPaise
        ? Number(l.budgetPaise)
        : parseBudgetToPaise(l.budgetDisplay || "");
      return {
        id: l.id,
        tenantId: l.companyId,
        name: l.name,
        mobile: canViewFullPhone ? l.mobile : maskPhoneNumber(l.mobile),
        budgetDisplay: l.budgetDisplay || formatRupeeShort(budgetPaiseNum, true),
        budgetPaise: budgetPaiseNum,
        bhk: l.bhk || "",
        locality: l.locality || "",
        city: l.city || "",
        source: (l.source as LeadSource) || "Website",
        assignedAgent: l.assignedAgentName || "Unassigned",
        assignedAgentId: l.assignedTherapistId || undefined,
        status: (l.status as LeadStatus) || "New",
        score: l.score,
        heat: l.score >= 75 ? "Hot" : l.score >= 45 ? "Warm" : "Cold",
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
      };
    });

    const matches = matchLeadsForProperty(property, leads);

    return NextResponse.json(
      toJsonSafe({
        success: true,
        propertyId: property.id,
        propertyTitle: property.title,
        totalMatchedBuyers: matches.length,
        matches,
      })
    );
  } catch (error: unknown) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to match buyers" },
      { status: 500 }
    );
  }
}
