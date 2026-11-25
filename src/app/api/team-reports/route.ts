import { NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"

export async function GET() {
  const leads = gharsetuStore.leads
  const siteVisits = gharsetuStore.siteVisits
  const deals = gharsetuStore.deals

  const totalLeads = leads.length
  const contacted = leads.filter((l) => l.status !== "New").length
  const visits = siteVisits.length
  const negotiations = leads.filter((l) => l.status === "Negotiation" || l.status === "Booking" || l.status === "Won").length
  const closed = deals.filter((d) => d.status === "Received" || d.status === "Invoice sent").length

  const funnel = [
    { label: "Leads Captured", count: totalLeads, pct: 100 },
    { label: "Contacted (<15m SLA)", count: contacted, pct: Math.round((contacted / (totalLeads || 1)) * 100) },
    { label: "Site Visits Scheduled", count: visits, pct: Math.round((visits / (totalLeads || 1)) * 100) },
    { label: "In Negotiation / Booking", count: negotiations, pct: Math.round((negotiations / (totalLeads || 1)) * 100) },
    { label: "Deals Closed & Won", count: closed, pct: Math.round((closed / (totalLeads || 1)) * 100) },
  ]

  const agentLeaderboard = [
    {
      name: "Sameer Khan",
      role: "Senior Property Consultant",
      rank: 1,
      activeLeads: leads.filter((l) => l.assignedAgent === "Sameer Khan").length,
      speedToLead: "4 min",
      siteVisits: 18,
      dealsClosed: 5,
      revenueGenerated: "₹1.45 Cr",
      slaAdherence: 96,
    },
    {
      name: "Pooja Iyer",
      role: "Luxury Residences Specialist",
      rank: 2,
      activeLeads: leads.filter((l) => l.assignedAgent === "Pooja Iyer").length,
      speedToLead: "6 min",
      siteVisits: 14,
      dealsClosed: 4,
      revenueGenerated: "₹1.20 Cr",
      slaAdherence: 93,
    },
    {
      name: "Anita Rao",
      role: "Principal Broker / Partner",
      rank: 3,
      activeLeads: leads.filter((l) => l.assignedAgent === "Anita Rao").length,
      speedToLead: "8 min",
      siteVisits: 9,
      dealsClosed: 3,
      revenueGenerated: "₹95 L",
      slaAdherence: 98,
    },
    {
      name: "Rohit Jain",
      role: "Commercial & Plots Associate",
      rank: 4,
      activeLeads: leads.filter((l) => l.assignedAgent === "Rohit Jain").length,
      speedToLead: "14 min",
      siteVisits: 8,
      dealsClosed: 2,
      revenueGenerated: "₹60 L",
      slaAdherence: 82,
    },
  ]

  const channelsROI = [
    { source: "Meta Ads (FB/IG)", spend: "₹52,000", leads: 84, cpl: "₹619", visits: 28, deals: 6, revenue: "₹1.80 Cr", roi: "34.6x" },
    { source: "99acres", spend: "₹38,000", leads: 62, cpl: "₹612", visits: 19, deals: 4, revenue: "₹1.15 Cr", roi: "30.2x" },
    { source: "MagicBricks", spend: "₹26,000", leads: 41, cpl: "₹634", visits: 12, deals: 3, revenue: "₹85 L", roi: "32.7x" },
    { source: "Advocate Referrals", spend: "₹15,000", leads: 18, cpl: "₹833", visits: 11, deals: 4, revenue: "₹1.40 Cr", roi: "93.3x" },
  ]

  return NextResponse.json({
    success: true,
    agency: "Gharsetu Realty Advisors LLP",
    reraRegNo: "A52100018902",
    funnel,
    agentLeaderboard,
    channelsROI,
    updatedAt: new Date().toISOString(),
  })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { sourceAgent, targetAgent, count } = body

    if (!sourceAgent || !targetAgent) {
      return NextResponse.json({ success: false, error: "Missing sourceAgent or targetAgent" }, { status: 400 })
    }

    const reassignCount = Number(count) || 5
    const eligibleLeads = gharsetuStore.leads.filter((l) => l.assignedAgent === sourceAgent).slice(0, reassignCount)

    eligibleLeads.forEach((l) => {
      l.assignedAgent = targetAgent
      gharsetuStore.addActivity({
        leadId: l.id,
        type: "stage_change",
        title: `Lead Reallocated to ${targetAgent}`,
        description: `Manager lead reallocation from ${sourceAgent} to ${targetAgent} for optimal speed-to-lead.`,
        createdByName: "Anita Rao",
      })
    })

    return NextResponse.json({
      success: true,
      message: `Reallocated ${eligibleLeads.length} leads from ${sourceAgent} to ${targetAgent}`,
      reallocatedCount: eligibleLeads.length,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error"
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
