import { NextRequest, NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const propertyId = searchParams.get("propertyId")

    const properties = gharsetuStore.properties
    const leads = gharsetuStore.leads

    const targetProperty = propertyId
      ? properties.find((p) => p.id === propertyId)
      : properties[0]

    if (!targetProperty) {
      return NextResponse.json({ success: true, matches: [], property: null })
    }

    const propLocality = (targetProperty.locality || "").toLowerCase().trim()
    const propBhk = (targetProperty.bhk || "").toLowerCase().trim()
    const propPriceNum = targetProperty.price || 14500000

    const matches = leads.map((lead) => {
      let score = 0
      const reasons: string[] = []

      // 1. Locality match
      const leadLocality = (lead.locality || "").toLowerCase().trim()
      if (leadLocality && (propLocality.includes(leadLocality) || leadLocality.includes(propLocality))) {
        score += 35
        reasons.push("Locality Match")
      } else if (leadLocality) {
        score += 15
        reasons.push("Nearby Locality")
      }

      // 2. BHK match
      const leadBhk = (lead.bhk || "").toLowerCase().trim()
      if (leadBhk && (propBhk.includes(leadBhk) || leadBhk.includes(propBhk))) {
        score += 30
        reasons.push(`${lead.bhk} Match`)
      } else {
        score += 10
      }

      // 3. Budget match
      const leadBudgetStr = (lead.budgetDisplay || "").toLowerCase()
      let leadBudgetNum = 14000000
      if (leadBudgetStr.includes("cr")) {
        const num = parseFloat(leadBudgetStr.replace(/[^0-9.]/g, ""))
        if (!isNaN(num)) leadBudgetNum = num * 10000000
      } else if (leadBudgetStr.includes("l")) {
        const num = parseFloat(leadBudgetStr.replace(/[^0-9.]/g, ""))
        if (!isNaN(num)) leadBudgetNum = num * 100000
      }

      const budgetDiffRatio = Math.abs(leadBudgetNum - propPriceNum) / propPriceNum
      if (budgetDiffRatio <= 0.15) {
        score += 25
        reasons.push("Budget Fit")
      } else if (budgetDiffRatio <= 0.3) {
        score += 15
        reasons.push("Budget ±25%")
      } else {
        score += 5
      }

      // 4. Intent & Heat
      const heat = lead.heat || (lead.score >= 70 ? "Hot" : lead.score >= 40 ? "Warm" : "Cold")
      if (heat === "Hot") score += 10
      else if (heat === "Warm") score += 5

      const finalScore = Math.min(score, 98)

      return {
        id: `sm-${lead.id}`,
        leadId: lead.id,
        leadName: lead.name,
        lookingFor: `${lead.bhk} · ${lead.locality}`,
        matchScore: finalScore,
        heat,
        reasons,
        propertyTitle: targetProperty.title,
        priceDisplay: targetProperty.priceDisplay,
      }
    })
      .filter((m) => m.matchScore >= 50)
      .sort((a, b) => b.matchScore - a.matchScore)

    return NextResponse.json({
      success: true,
      property: targetProperty,
      matches,
      totalMatches: matches.length,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch smart matches" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { propertyId, leadIds, agentName = "Sameer Khan" } = body

    const targetProperty = gharsetuStore.properties.find((p) => p.id === propertyId)
    const title = targetProperty?.title || "Property"

    if (Array.isArray(leadIds)) {
      for (const leadId of leadIds) {
        gharsetuStore.addActivity({
          leadId,
          type: "whatsapp",
          title: "Smart Match Brochure Dispatched",
          description: `Dispatched ${title} interactive brochure to client via WhatsApp Campaign.`,
          createdByName: agentName,
        })
      }
    }

    return NextResponse.json({
      success: true,
      message: `Broadcast delivered to ${leadIds?.length || 0} leads.`,
      dispatchedCount: leadIds?.length || 0,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to dispatch smart match campaign" },
      { status: 500 }
    )
  }
}
