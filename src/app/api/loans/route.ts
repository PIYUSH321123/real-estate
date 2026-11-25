import { NextRequest, NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"

const PARTNER_BANK_OFFERS = [
  { lender: "State Bank of India (SBI)", rate: 8.35, feePct: 0.2, maxLtvPct: 90, speed: "5-7 days" },
  { lender: "HDFC Bank Home Loans", rate: 8.4, feePct: 0.25, maxLtvPct: 85, speed: "3-5 days" },
  { lender: "ICICI Home Finance", rate: 8.55, feePct: 0.35, maxLtvPct: 80, speed: "2-4 days" },
  { lender: "Axis Bank Home Loans", rate: 8.6, feePct: 0.3, maxLtvPct: 85, speed: "4-6 days" },
]

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const leadId = searchParams.get("leadId")

    const lead = leadId ? gharsetuStore.leads.find((l) => l.id === leadId) : null

    return NextResponse.json({
      success: true,
      partnerBankOffers: PARTNER_BANK_OFFERS,
      benchmarks: {
        foirLimit: 0.5, // 50% max EMI to net monthly income
        maxTenorYears: 30,
        standardTenorYears: 20,
        standardInterestRate: 8.45,
      },
      leadContext: lead
        ? {
            id: lead.id,
            name: lead.name,
            mobile: lead.mobile,
            budgetDisplay: lead.budgetDisplay,
            bhk: lead.bhk,
            locality: lead.locality,
          }
        : null,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch loan & EMI configuration" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { leadId, propertyTitle, loanAmount, bankPartner, agentName = "Sameer Khan" } = body

    if (!propertyTitle || !loanAmount) {
      return NextResponse.json(
        { success: false, error: "Missing required loan details" },
        { status: 400 }
      )
    }

    const lead = leadId ? gharsetuStore.leads.find((l) => l.id === leadId) : null

    if (lead) {
      gharsetuStore.addActivity({
        leadId: lead.id,
        type: "note",
        title: "Loan Application Initiated",
        description: `Dispatched ${loanAmount} home loan pre-sanction file to ${bankPartner || "HDFC Bank"}.`,
        createdByName: agentName,
      })
    }

    gharsetuStore.addNotification({
      userName: agentName,
      type: "money",
      title: "Loan Application Logged",
      message: `Sanction file of ${loanAmount} logged for ${lead?.name || "Client"} (${bankPartner || "Partner Bank"}).`,
      linkUrl: `/c/gharsetu/dashboard/loan-emi`,
      isRead: false,
      severity: "info",
    })

    return NextResponse.json({
      success: true,
      message: "Loan application registered successfully",
      application: {
        id: `app-${Date.now()}`,
        leadName: lead?.name || "Client",
        propertyTitle,
        loanAmount,
        bankPartner: bankPartner || "HDFC Bank Home Loans",
        stage: "Docs Collected",
        appliedDate: new Date().toISOString(),
      },
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to record loan application" },
      { status: 500 }
    )
  }
}
