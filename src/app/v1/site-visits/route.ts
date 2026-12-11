import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import {
  assertLeadInCompany,
  assertPropertyInCompany,
  assertUserInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

export const dynamic = "force-dynamic";

const CreateSiteVisitSchema = z
  .object({
    leadId: z.string().min(1, "Lead ID is required").max(64),
    propertyId: z.string().min(1, "Property ID is required").max(64),
    date: z.string().min(1, "Date is required").max(32),
    time: z.string().min(1, "Time is required").max(32),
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
    requireAnyPermission(ctx, ["site_visits:view_all", "site_visits:view_team", "site_visits:view_own"]);

    const { searchParams } = new URL(request.url);
    const leadId = searchParams.get("leadId");
    const status = searchParams.get("status");
    const agent = searchParams.get("agent");

    const baseWhere: Record<string, unknown> = {
      companyId: ctx.companyId,
      ...(leadId ? { leadId } : {}),
      ...(status && status !== "all" ? { status } : {}),
      ...(agent && agent !== "all" ? { agentName: { equals: agent, mode: "insensitive" } } : {}),
    };

    const where = scopeByOwnership(ctx, baseWhere, {
      viewAllPermissions: ["site_visits:view_all", "site_visits:view_team"],
      ownerIdField: "agentId",
      ownerNameField: "agentName",
    });

    const rows = await db.siteVisit.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        lead: { select: { name: true, mobile: true } },
        property: { select: { title: true, locality: true } },
      },
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    const results = rows.map((v) => ({
      id: v.id,
      leadId: v.leadId,
      leadName: v.lead?.name || "",
      leadMobile: canViewFullPhone ? v.lead?.mobile || "" : maskPhoneNumber(v.lead?.mobile || ""),
      propertyId: v.propertyId,
      propertyTitle: v.property?.title || "",
      locality: v.property?.locality || "",
      date: v.scheduledDate,
      time: v.scheduledTime,
      status: v.status,
      agentName: v.agentName || "Unassigned",
      feedback: v.clientFeedback || undefined,
    }));

    return NextResponse.json({ success: true, total: results.length, siteVisits: results });
  } catch (error: unknown) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    return NextResponse.json(
      { success: false, error: "Failed to fetch site visits" },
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
    requirePermission(ctx, "site_visits:book");

    const body = await request.json();
    const parsed = CreateSiteVisitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const verifiedLead = await assertLeadInCompany(data.leadId, ctx.companyId);
    const verifiedProperty = await assertPropertyInCompany(data.propertyId, ctx.companyId);

    let resolvedAgentId = ctx.userId;
    let resolvedAgentName = data.agentName || ctx.userName;
    if (data.agentId) {
      const verifiedAgent = await assertUserInCompany(data.agentId, ctx.companyId);
      resolvedAgentId = verifiedAgent.id;
      resolvedAgentName = verifiedAgent.name;
    }

    const visit = await db.siteVisit.create({
      data: {
        companyId: ctx.companyId,
        leadId: verifiedLead.id,
        propertyId: verifiedProperty.id,
        agentId: resolvedAgentId,
        agentName: resolvedAgentName,
        scheduledDate: data.date,
        scheduledTime: data.time,
        status: "Confirmed",
      },
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json(
      {
        success: true,
        siteVisit: {
          id: visit.id,
          leadId: verifiedLead.id,
          leadName: verifiedLead.name,
          leadMobile: canViewFullPhone ? verifiedLead.mobile : maskPhoneNumber(verifiedLead.mobile),
          propertyId: verifiedProperty.id,
          propertyTitle: verifiedProperty.title,
          locality: verifiedProperty.locality,
          date: visit.scheduledDate,
          time: visit.scheduledTime,
          status: visit.status,
          agentName: visit.agentName || resolvedAgentName,
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    return NextResponse.json(
      { success: false, error: "Failed to schedule visit" },
      { status: 500 }
    );
  }
}
