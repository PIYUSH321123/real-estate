import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext, parseBudgetToPaise } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertLeadInCompany,
  assertPropertyInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

const SmartMatchBroadcastSchema = z
  .object({
    propertyId: z.string().min(1, "propertyId is required").max(64),
    leadIds: z.array(z.string().min(1).max(64)).min(1).max(100),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const { searchParams } = new URL(req.url);
    const propertyId = searchParams.get("propertyId");
    if (propertyId) {
      await assertPropertyInCompany(propertyId, ctx.companyId);
    }

    const canViewAllProps = hasPermission(ctx.userRole, "properties:view_all");
    const leadWhere = scopeByOwnership(ctx, { companyId: ctx.companyId });

    const [dbProps, dbLeads] = await Promise.all([
      db.property.findMany({
        where: {
          companyId: ctx.companyId,
          ...(canViewAllProps ? {} : { isShared: true }),
          ...(propertyId ? { OR: [{ id: propertyId }, { slug: propertyId }] } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      db.lead.findMany({
        where: leadWhere,
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    const p = dbProps[0];
    if (!p) {
      return NextResponse.json({ success: true, matches: [], property: null });
    }

    const targetProperty = {
      id: p.id,
      slug: p.slug || p.id,
      title: p.title,
      locality: p.locality,
      bhk: p.bhk,
      price: p.pricePaise ? Number(p.pricePaise) / 100 : 0,
      priceDisplay: p.priceDisplay,
    };

    const leads = dbLeads.map((l) => {
      const budgetPaiseNum = l.budgetPaise
        ? Number(l.budgetPaise)
        : parseBudgetToPaise(l.budgetDisplay || "");
      return {
        id: l.id,
        name: l.name,
        bhk: l.bhk || "",
        locality: l.locality || "",
        budgetDisplay: l.budgetDisplay || formatRupeeShort(budgetPaiseNum, true),
        budgetPaise: budgetPaiseNum,
        score: l.score,
        heat: l.score >= 75 ? ("Hot" as const) : l.score >= 45 ? ("Warm" as const) : ("Cold" as const),
      };
    });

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

    return NextResponse.json(
      toJsonSafe({
        success: true,
        property: targetProperty,
        matches,
        totalMatches: matches.length,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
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
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const rawBody = await req.json();
    const parsed = SmartMatchBroadcastSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { propertyId, leadIds } = parsed.data;
    const targetProperty = await assertPropertyInCompany(propertyId, ctx.companyId);

    const verifiedLeads = [];
    for (const id of leadIds) {
      verifiedLeads.push(await assertLeadInCompany(id, ctx.companyId));
    }

    let broadcastCount = 0;
    for (const lead of verifiedLeads) {
      await db.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "whatsapp",
          title: "Smart Match Shared",
          description: `Shared property "${targetProperty.title}" via WhatsApp Smart Match.`,
          operator: ctx.userName,
        },
      });
      broadcastCount++;
    }

    return NextResponse.json({
      success: true,
      broadcastCount,
      message: `Shared "${targetProperty.title}" with ${broadcastCount} matched buyers.`,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to broadcast smart matches:", error);
    return NextResponse.json(
      { success: false, error: "Failed to broadcast smart matches" },
      { status: 500 }
    );
  }
}
