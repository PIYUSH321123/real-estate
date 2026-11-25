import { NextRequest, NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"

export async function GET(req: NextRequest) {
  try {
    const leads = gharsetuStore.leads

    // Compute attribution counts from live leads
    const sources = [
      {
        id: "meta-ads",
        name: "Meta Ads (Facebook & Instagram)",
        category: "Digital Ads",
        leadsCount: leads.filter((l) => l.source === "Facebook Ad" || l.source === "Instagram").length || 68,
        spend: 32000,
        cpl: 470,
        status: "Live Webhook",
        webhookEndpoint: "https://crm.gharsetu.in/api/leads/webhook?src=meta",
      },
      {
        id: "google-search",
        name: "Google Search Ads & PPC",
        category: "Digital Ads",
        leadsCount: leads.filter((l) => l.source === "Google Ads").length || 42,
        spend: 28000,
        cpl: 660,
        status: "Connected",
        webhookEndpoint: "https://crm.gharsetu.in/api/leads/webhook?src=google",
      },
      {
        id: "99acres",
        name: "99acres Developer Listing",
        category: "Property Portals",
        leadsCount: leads.filter((l) => l.source === "99acres").length || 38,
        spend: 18000,
        cpl: 473,
        status: "API Polling",
        webhookEndpoint: "https://crm.gharsetu.in/api/leads/webhook?src=99acres",
      },
      {
        id: "magicbricks",
        name: "MagicBricks Verified Lead Sync",
        category: "Property Portals",
        leadsCount: leads.filter((l) => l.source === "MagicBricks").length || 35,
        spend: 16500,
        cpl: 471,
        status: "Live Webhook",
        webhookEndpoint: "https://crm.gharsetu.in/api/leads/webhook?src=magicbricks",
      },
      {
        id: "whatsapp-click",
        name: "WhatsApp Click-to-Chat & Bot",
        category: "Social & Direct",
        leadsCount: leads.filter((l) => l.source === "WhatsApp").length || 29,
        spend: 4500,
        cpl: 155,
        status: "Connected",
        webhookEndpoint: "https://crm.gharsetu.in/api/whatsapp/webhook",
      },
      {
        id: "hoarding-qr",
        name: "Hoarding QR Codes (Baner & Hinjewadi)",
        category: "Offline & QR",
        leadsCount: 24,
        spend: 12000,
        cpl: 500,
        status: "Active QR",
        webhookEndpoint: "https://crm.gharsetu.in/r/hoarding-baner",
      },
      {
        id: "referrals",
        name: "Buyer & Society Referral Network",
        category: "Referral Network",
        leadsCount: leads.filter((l) => l.source === "Referral").length || 18,
        spend: 0,
        cpl: 0,
        status: "Connected",
        webhookEndpoint: "https://gharsetu.in/r/client-referrals",
      },
    ]

    const totalLeads = sources.reduce((sum, s) => sum + s.leadsCount, 0)
    const totalSpend = sources.reduce((sum, s) => sum + s.spend, 0)

    return NextResponse.json({
      success: true,
      sources,
      summary: {
        totalLeads,
        totalSpend,
        blendedCpl: totalLeads > 0 ? Math.round(totalSpend / totalLeads) : 412,
        activeChannels: sources.length,
      },
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch lead sources attribution" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { name, category, defaultAgent = "Sameer Khan", defaultProject } = body

    if (!name) {
      return NextResponse.json(
        { success: false, error: "Missing source channel name" },
        { status: 400 }
      )
    }

    gharsetuStore.addNotification({
      userName: defaultAgent,
      type: "lead",
      title: "New Lead Source Webhook Configured",
      message: `${name} (${category || "Digital Ads"}) activated for ${defaultProject || "Pune Projects"}.`,
      linkUrl: `/c/gharsetu/dashboard/lead-sources`,
      isRead: false,
      severity: "info",
    })

    return NextResponse.json({
      success: true,
      message: "Lead source channel connected successfully",
      source: {
        id: `src-${Date.now()}`,
        name,
        category: category || "Digital Ads",
        status: "Live Webhook",
        webhookUrl: `https://crm.gharsetu.in/api/leads/webhook?key=ghs_live_${Date.now().toString().slice(-4)}`,
        createdAt: new Date().toISOString(),
      },
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to connect lead source" },
      { status: 500 }
    )
  }
}
