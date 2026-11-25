import { NextRequest, NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"
import { Deal, DealPayoutStatus } from "@/types/real-estate"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const status = searchParams.get("status")
    const builder = searchParams.get("builder")

    let deals = gharsetuStore.deals

    if (status) {
      deals = deals.filter((d) => d.status.toLowerCase() === status.toLowerCase())
    }
    if (builder) {
      deals = deals.filter((d) => d.builder.toLowerCase().includes(builder.toLowerCase()))
    }

    // Compute summaries
    const totalEarned = deals
      .filter((d) => d.status === "Received")
      .reduce((sum, d) => sum + (parseFloat(d.commissionAmount.replace(/[^0-9.]/g, "")) || 0), 0)

    const pendingPayout = deals
      .filter((d) => d.status === "Invoice sent" || d.status === "Pending")
      .reduce((sum, d) => sum + (parseFloat(d.commissionAmount.replace(/[^0-9.]/g, "")) || 0), 0)

    const overduePayout = deals
      .filter((d) => d.status === "Overdue 12d")
      .reduce((sum, d) => sum + (parseFloat(d.commissionAmount.replace(/[^0-9.]/g, "")) || 0), 0)

    return NextResponse.json({
      success: true,
      deals,
      totalCount: deals.length,
      metrics: {
        totalEarnedLakhs: totalEarned.toFixed(2),
        pendingPayoutLakhs: pendingPayout.toFixed(2),
        overduePayoutLakhs: overduePayout.toFixed(2),
        overdueCount: deals.filter((d) => d.status === "Overdue 12d").length,
      },
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch deals and commissions" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      leadId,
      leadName,
      propertyTitle,
      locality = "Baner",
      builder,
      dealValue,
      commissionRate = 2.0,
      commissionAmount,
      agentSplit,
      agentName = "Sameer Khan",
    } = body

    if (!leadName || !propertyTitle || !builder || !dealValue) {
      return NextResponse.json(
        { success: false, error: "Missing required deal parameters" },
        { status: 400 }
      )
    }

    const newDeal = gharsetuStore.addDeal({
      leadName,
      propertyTitle,
      locality,
      builder,
      dealValue,
      commissionRate: Number(commissionRate),
      commissionAmount: commissionAmount || "₹2.9 L",
      agentSplit: agentSplit || "₹1.45 L",
      agentName,
      status: "Invoice sent",
      date: new Date().toISOString().split("T")[0],
    })

    // Advance lead to Won if leadId provided
    if (leadId) {
      gharsetuStore.updateLeadStatus(leadId, "Won")
      gharsetuStore.addActivity({
        leadId,
        type: "stage_change",
        title: "Deal Closed & Won",
        description: `Closed deal on ${propertyTitle} for ${dealValue}. Brokerage logged: ${newDeal.commissionAmount}.`,
        createdByName: agentName,
      })
    }

    gharsetuStore.addNotification({
      userName: agentName,
      type: "money",
      title: "New Deal Closure Registered",
      message: `Recorded closure for ${leadName} (${propertyTitle}). Brokerage: ${newDeal.commissionAmount}.`,
      linkUrl: `/c/gharsetu/dashboard/commissions`,
      isRead: false,
      severity: "info",
    })

    return NextResponse.json({
      success: true,
      deal: newDeal,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to register deal closure" },
      { status: 500 }
    )
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const { id, status } = body

    if (!id || !status) {
      return NextResponse.json(
        { success: false, error: "Missing id or status" },
        { status: 400 }
      )
    }

    gharsetuStore.updateDealStatus(id, status as DealPayoutStatus)

    return NextResponse.json({
      success: true,
      message: `Deal status updated to ${status}`,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to update deal status" },
      { status: 500 }
    )
  }
}
