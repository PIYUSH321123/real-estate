import { NextRequest, NextResponse } from "next/server"
import { mockCampaigns } from "@/app/(app)/c/[company]/dashboard/marketing/campaign/data"
import { gharsetuStore } from "@/lib/mock/store"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const status = searchParams.get("status")

    let campaigns = mockCampaigns

    if (status) {
      campaigns = campaigns.filter((c) => c.status.toLowerCase() === status.toLowerCase())
    }

    const totalBudget = campaigns.reduce((sum, c) => sum + c.budget, 0)
    const totalLeads = campaigns.reduce((sum, c) => sum + c.leads, 0)
    const totalConverted = campaigns.reduce((sum, c) => sum + c.converted, 0)
    const totalRevenue = campaigns.reduce((sum, c) => sum + c.revenue, 0)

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
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch marketing campaigns" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      campaign_name,
      source,
      budget,
      target_condition,
      landing_page_url,
      agentName = "Sameer Khan",
    } = body

    if (!campaign_name || !source || !budget) {
      return NextResponse.json(
        { success: false, error: "Missing required campaign parameters" },
        { status: 400 }
      )
    }

    const newCampaign = {
      id: `camp-${Date.now()}`,
      campaign_name,
      source,
      budget: Number(budget),
      leads: 0,
      converted: 0,
      revenue: 0,
      status: "Active" as const,
      start_date: new Date().toISOString().split("T")[0],
      end_date: null,
      target_condition,
      landing_page_url,
      branch_id: "br-1",
      created_by: "usr-1",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    gharsetuStore.addNotification({
      userName: agentName,
      type: "match",
      title: "Marketing Campaign Launched",
      message: `${campaign_name} is now live on ${source} with a budget of ₹${Number(budget).toLocaleString("en-IN")}.`,
      linkUrl: `/c/gharsetu/dashboard/marketing/campaign`,
      isRead: false,
      severity: "info",
    })

    return NextResponse.json({
      success: true,
      campaign: newCampaign,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to launch campaign" },
      { status: 500 }
    )
  }
}
