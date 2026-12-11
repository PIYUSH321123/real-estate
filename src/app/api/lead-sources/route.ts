import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { handleTenantGuardError, requireAnyPermission } from "@/lib/tenant-guard";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["campaigns:view", "leads:view_all", "leads:view_team", "leads:view_own"]);

    const [leads, campaigns, routes] = await Promise.all([
      db.lead.findMany({ where: { companyId: ctx.companyId }, select: { source: true, campaignId: true }, take: 500 }),
      db.campaign.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" }, take: 100 }),
      db.numberRoute.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" }, take: 100 }),
    ]);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";

    const countsBySource = new Map<string, number>();
    for (const l of leads) {
      const key = l.source || "Website";
      countsBySource.set(key, (countsBySource.get(key) || 0) + 1);
    }

    const sources = routes.map((r) => {
      const leadCount = countsBySource.get(r.sourceChannel) ?? r.leadsCaptured;
      const matchingCampaign = campaigns.find(
        (c) => c.source.toLowerCase() === r.sourceChannel.toLowerCase()
      );
      const spend = matchingCampaign?.budget || 0;
      const cpl = leadCount > 0 && spend > 0 ? Math.round(spend / leadCount) : 0;
      return {
        id: r.id,
        name: r.campaignLabel || r.sourceChannel,
        sourceChannel: r.sourceChannel,
        category: r.seriesType,
        virtualNumber: r.virtualNumber,
        leadsCount: leadCount,
        spend,
        cpl,
        status: r.isActive ? "Active" : "Paused",
        webhookEndpoint: `${appUrl}/api/leads`,
      };
    });

    // Include any unrouted lead sources seen in live leads
    for (const [srcName, count] of countsBySource.entries()) {
      const alreadyListed = sources.some(
        (s) => s.sourceChannel.toLowerCase() === srcName.toLowerCase() || s.name.toLowerCase() === srcName.toLowerCase()
      );
      if (!alreadyListed) {
        sources.push({
          id: `src-${srcName.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
          name: srcName,
          sourceChannel: srcName,
          category: "Inbound Channel",
          virtualNumber: "",
          leadsCount: count,
          spend: 0,
          cpl: 0,
          status: "Active",
          webhookEndpoint: `${appUrl}/api/leads`,
        });
      }
    }

    const totalLeads = leads.length;
    const totalSpend = sources.reduce((sum, s) => sum + s.spend, 0);

    return NextResponse.json({
      success: true,
      sources,
      summary: {
        totalLeads,
        totalSpend,
        blendedCpl: totalLeads > 0 && totalSpend > 0 ? Math.round(totalSpend / totalLeads) : 0,
        activeChannels: sources.length,
      },
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to load lead sources:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load lead sources" },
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
    const { name, sourceChannel, virtualNumber, seriesType = "1600-series", defaultAgent } = body;

    if (!name && !sourceChannel) {
      return NextResponse.json(
        { success: false, error: "Channel name is required" },
        { status: 400 }
      );
    }

    const route = await db.numberRoute.create({
      data: {
        companyId: ctx.companyId,
        virtualNumber: String(virtualNumber || "N/A"),
        sourceChannel: String(sourceChannel || name),
        campaignLabel: String(name || sourceChannel),
        seriesType: String(seriesType),
        assignedAgent: defaultAgent ? String(defaultAgent) : ctx.userName,
        isActive: true,
      },
    });

    return NextResponse.json({ success: true, source: route }, { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create lead source channel:", error);
    return NextResponse.json(
      { success: false, error: "Failed to add lead source" },
      { status: 500 }
    );
  }
}
