import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { handleTenantGuardError, requirePermission } from "@/lib/tenant-guard";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "campaigns:view");

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");

    let rows = await db.campaign.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    if (status) {
      rows = rows.filter((c) => c.status.toLowerCase() === status.toLowerCase());
    }

    const campaigns = rows.map((c) => ({
      id: c.id,
      campaign_name: c.campaignName,
      source: c.source,
      budget: c.budget,
      leads: c.leadsCount,
      converted: c.convertedCount,
      revenue: c.revenue,
      status: c.status,
      start_date: c.startDate.toISOString().split("T")[0],
      end_date: c.endDate?.toISOString().split("T")[0] || null,
      target_condition: c.targetCondition || "",
      landing_page_url: c.landingPageUrl || "",
      branch_id: c.branchId,
      created_by: c.createdByUserId || "",
      created_at: c.createdAt.toISOString(),
    }));

    const totalBudget = campaigns.reduce((sum, c) => sum + c.budget, 0);
    const totalLeads = campaigns.reduce((sum, c) => sum + c.leads, 0);
    const totalConverted = campaigns.reduce((sum, c) => sum + c.converted, 0);
    const totalRevenue = campaigns.reduce((sum, c) => sum + c.revenue, 0);

    return NextResponse.json({
      success: true,
      campaigns,
      metrics: {
        totalBudget,
        totalLeads,
        totalConverted,
        totalRevenue,
        conversionRate: totalLeads > 0 ? ((totalConverted / totalLeads) * 100).toFixed(1) : "0.0",
        roiPercentage: totalBudget > 0 ? Math.round(((totalRevenue - totalBudget) / totalBudget) * 100) : 0,
      },
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch campaigns:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch marketing campaigns" },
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

    const body = await req.json();
    const { campaign_name, source, budget, target_condition, landing_page_url } = body;

    if (!campaign_name || !source || budget === undefined) {
      return NextResponse.json(
        { success: false, error: "Missing required campaign parameters" },
        { status: 400 }
      );
    }

    const branch = await db.branch.findFirst({
      where: { companyId: ctx.companyId },
      select: { id: true },
    });

    const created = await db.campaign.create({
      data: {
        companyId: ctx.companyId,
        campaignName: String(campaign_name),
        source: String(source),
        budget: Number(budget),
        status: "Active",
        startDate: new Date(),
        targetCondition: target_condition ? String(target_condition) : null,
        landingPageUrl: landing_page_url ? String(landing_page_url) : null,
        branchId: branch?.id || ctx.companyId,
        assignedStaffId: ctx.userId,
        createdByUserId: ctx.userId,
      },
    });

    return NextResponse.json({ success: true, campaign: created }, { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create campaign:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create campaign" },
      { status: 500 }
    );
  }
}
