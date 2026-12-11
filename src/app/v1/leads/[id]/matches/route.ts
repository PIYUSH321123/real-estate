import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext, parseBudgetToPaise } from "@/lib/crm-db";
import { matchPropertiesForLead } from "@/lib/services/property-matching";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  requireAnyPermission,
} from "@/lib/tenant-guard";
import { toJsonSafe } from "@/lib/serialize";
import type { Lead, LeadSource, LeadStatus, Property, PropertyStatus, PropertyType } from "@/types/real-estate";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const { id } = await params;
    const leadRow = await assertLeadInCompany(id, ctx.companyId);

    const dbProps = await db.property.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const budgetPaiseNum = leadRow.budgetPaise
      ? Number(leadRow.budgetPaise)
      : parseBudgetToPaise(leadRow.budgetDisplay || "");

    const lead: Lead = {
      id: leadRow.id,
      tenantId: leadRow.companyId,
      contactId: leadRow.contactId || undefined,
      name: leadRow.name,
      mobile: leadRow.mobile,
      email: leadRow.email || undefined,
      budgetDisplay: leadRow.budgetDisplay || formatRupeeShort(budgetPaiseNum, true),
      budgetPaise: budgetPaiseNum,
      bhk: leadRow.bhk || "",
      locality: leadRow.locality || "",
      city: leadRow.city || "",
      source: (leadRow.source as LeadSource) || "Website",
      assignedAgent: leadRow.assignedAgentName || "Unassigned",
      assignedAgentId: leadRow.assignedTherapistId || undefined,
      status: (leadRow.status as LeadStatus) || "New",
      score: leadRow.score,
      heat: leadRow.score >= 75 ? "Hot" : leadRow.score >= 45 ? "Warm" : "Cold",
      createdAt: leadRow.createdAt.toISOString(),
      updatedAt: leadRow.updatedAt.toISOString(),
    };

    const properties: Property[] = dbProps.map((p) => ({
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
    }));

    const matches = matchPropertiesForLead(lead, properties);
    return NextResponse.json(
      toJsonSafe({ leadId: id, total: matches.length, matches }),
      { status: 200 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /v1/leads/[id]/matches error:", error);
    return NextResponse.json({ error: "Failed to calculate property matches." }, { status: 500 });
  }
}
