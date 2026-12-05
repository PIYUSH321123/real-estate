import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext, loadFullCrmBootstrap, parseBudgetToPaise } from "@/lib/crm-db";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const propertyId = searchParams.get("propertyId");
    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);

    const properties = bootstrap.properties;
    const leads = bootstrap.leads;

    const targetProperty = propertyId
      ? properties.find((p) => p.id === propertyId || p.slug === propertyId)
      : properties[0];

    if (!targetProperty) {
      return NextResponse.json({ success: true, matches: [], property: null });
    }

    const propLocality = (targetProperty.locality || "").toLowerCase().trim();
    const propBhk = (targetProperty.bhk || "").toLowerCase().trim();
    const propPriceNum = targetProperty.price || parseBudgetToPaise(targetProperty.priceDisplay) / 100;

    const matches = leads
      .map((lead) => {
        let score = 0;
        const reasons: string[] = [];

        const leadLocality = (lead.locality || "").toLowerCase().trim();
        if (leadLocality && propLocality && (propLocality.includes(leadLocality) || leadLocality.includes(propLocality))) {
          score += 35;
          reasons.push("Locality Match");
        } else if (leadLocality) {
          score += 10;
        }

        const leadBhk = (lead.bhk || "").toLowerCase().trim();
        if (leadBhk && propBhk && (propBhk.includes(leadBhk) || leadBhk.includes(propBhk))) {
          score += 30;
          reasons.push(`${lead.bhk} Match`);
        }

        const leadBudgetNum = lead.budgetPaise ? lead.budgetPaise / 100 : parseBudgetToPaise(lead.budgetDisplay) / 100;
        if (propPriceNum > 0 && leadBudgetNum > 0) {
          const budgetDiffRatio = Math.abs(leadBudgetNum - propPriceNum) / propPriceNum;
          if (budgetDiffRatio <= 0.15) {
            score += 25;
            reasons.push("Budget Fit");
          } else if (budgetDiffRatio <= 0.3) {
            score += 15;
            reasons.push("Budget ±30%");
          }
        }

        const heat = lead.heat || (lead.score >= 70 ? "Hot" : lead.score >= 40 ? "Warm" : "Cold");
        if (heat === "Hot") score += 10;
        else if (heat === "Warm") score += 5;

        const finalScore = Math.min(score, 98);

        return {
          id: `sm-${lead.id}`,
          leadId: lead.id,
          leadName: lead.name,
          lookingFor: [lead.bhk, lead.locality].filter(Boolean).join(" · ") || "Active Requirement",
          matchScore: finalScore,
          heat,
          reasons,
          propertyTitle: targetProperty.title,
          priceDisplay: targetProperty.priceDisplay,
        };
      })
      .filter((m) => m.matchScore >= 40)
      .sort((a, b) => b.matchScore - a.matchScore);

    return NextResponse.json({
      success: true,
      property: targetProperty,
      matches,
      totalMatches: matches.length,
    });
  } catch (error) {
    console.error("Failed to fetch smart matches:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch smart matches" },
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
    const { propertyId, leadIds } = body;

    const targetProperty = await db.property.findFirst({
      where: { id: String(propertyId || ""), companyId: ctx.companyId },
    });
    const title = targetProperty?.title || "Selected Property";

    let broadcastCount = 0;
    if (Array.isArray(leadIds)) {
      for (const leadId of leadIds) {
        const lead = await db.lead.findFirst({
          where: { id: String(leadId), companyId: ctx.companyId },
        });
        if (!lead) continue;

        await db.leadActivity.create({
          data: {
            leadId: lead.id,
            type: "whatsapp",
            title: "Smart Match Shared",
            description: `Shared property "${title}" via WhatsApp Smart Match.`,
            operator: ctx.userName,
          },
        });
        broadcastCount++;
      }
    }

    return NextResponse.json({
      success: true,
      broadcastCount,
      message: `Shared "${title}" with ${broadcastCount} matched buyers.`,
    });
  } catch (error) {
    console.error("Failed to broadcast smart matches:", error);
    return NextResponse.json(
      { success: false, error: "Failed to broadcast smart matches" },
      { status: 500 }
    );
  }
}
