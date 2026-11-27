import { Lead, Property } from "@/types/real-estate";

export interface PropertyMatchResult {
  property: Property;
  matchScore: number; // 0 - 100
  reasons: string[];
  budgetFit: "exact" | "within_tolerance" | "stretch";
}

/**
 * Parses budget string or paise into numeric Rupees.
 */
export function getLeadBudgetRupees(lead: Partial<Lead>): number {
  if (lead.budgetPaise && lead.budgetPaise > 0) {
    return Math.round(lead.budgetPaise / 100);
  }
  const str = (lead.budgetDisplay || "").toLowerCase().trim();
  if (str.includes("cr")) {
    const num = parseFloat(str.replace(/[^0-9.]/g, ""));
    if (!isNaN(num)) return Math.round(num * 10000000);
  }
  if (str.includes("l")) {
    const num = parseFloat(str.replace(/[^0-9.]/g, ""));
    if (!isNaN(num)) return Math.round(num * 100000);
  }
  return 12000000; // Default fallback: ₹1.2 Cr
}

/**
 * Evaluates PropPilot PI-2 Property-Lead Matching Engine:
 * 1. Locality & micro-market fit (0 - 35 pts)
 * 2. BHK configuration match (0 - 30 pts)
 * 3. Budget alignment within ±15% tolerance (0 - 25 pts)
 * 4. Construction / possession status match (0 - 10 pts)
 */
export function matchPropertiesForLead(
  lead: Lead,
  properties: Property[]
): PropertyMatchResult[] {
  const leadBudgetRs = getLeadBudgetRupees(lead);
  const leadLocalities = [
    lead.locality || "",
    ...(lead.localities || []),
    ...(lead.preferences?.locality ? [lead.preferences.locality] : []),
  ]
    .map((l) => l.toLowerCase().trim())
    .filter(Boolean);

  const leadBhk = (lead.bhk || lead.preferences?.bhk || "").toLowerCase().trim();

  const results: PropertyMatchResult[] = properties.map((property) => {
    let score = 0;
    const reasons: string[] = [];
    const propLocality = (property.locality || "").toLowerCase().trim();
    const propBhk = (property.bhk || "").toLowerCase().trim();
    const propPrice = property.price || 12000000;

    // 1. Locality match
    const isLocalityMatch = leadLocalities.some(
      (loc) => propLocality.includes(loc) || loc.includes(propLocality)
    );
    if (isLocalityMatch) {
      score += 35;
      reasons.push(`Prime locality match in ${property.locality}`);
    } else {
      score += 10;
      reasons.push(`Nearby Pune micro-market (${property.locality})`);
    }

    // 2. BHK match
    if (leadBhk && (propBhk.includes(leadBhk) || leadBhk.includes(propBhk))) {
      score += 30;
      reasons.push(`${property.bhk} configuration match`);
    } else {
      score += 10;
    }

    // 3. Budget Tolerance Check (±15%)
    const priceDiffRatio = Math.abs(leadBudgetRs - propPrice) / propPrice;
    let budgetFit: "exact" | "within_tolerance" | "stretch" = "stretch";

    if (priceDiffRatio <= 0.05) {
      score += 25;
      budgetFit = "exact";
      reasons.push(`Exact budget match (${property.priceDisplay})`);
    } else if (priceDiffRatio <= 0.15) {
      score += 20;
      budgetFit = "within_tolerance";
      reasons.push(`Within 15% budget tolerance (${property.priceDisplay})`);
    } else if (priceDiffRatio <= 0.25) {
      score += 10;
      budgetFit = "stretch";
      reasons.push(`Stretch budget option`);
    }

    // 4. Status / Readiness
    if (property.status === "Ready" || property.status === "Available") {
      score += 10;
      reasons.push("Immediate ready possession");
    } else {
      score += 8;
      reasons.push("Under construction with RERA compliance");
    }

    return {
      property,
      matchScore: Math.min(100, Math.max(20, score)),
      reasons,
      budgetFit,
    };
  });

  return results.sort((a, b) => b.matchScore - a.matchScore);
}

export interface LeadMatchResult {
  lead: Lead;
  matchScore: number; // 0 - 100
  reasons: string[];
  budgetFit: "exact" | "within_tolerance" | "stretch";
}

/**
 * PropPilot PI-2 Reverse Matching:
 * Evaluates active leads in the tenant against a specific property to identify high-affinity buyers.
 */
export function matchLeadsForProperty(
  property: Property,
  leads: Lead[]
): LeadMatchResult[] {
  const propPrice = property.price || 12000000;
  const propLocality = (property.locality || "").toLowerCase().trim();
  const propBhk = (property.bhk || "").toLowerCase().trim();

  const results: LeadMatchResult[] = [];

  for (const lead of leads) {
    if (lead.status === "Lost") continue;

    let score = 0;
    const reasons: string[] = [];

    // 1. Locality match (35 pts)
    const leadLocalities = [
      lead.locality || "",
      ...(lead.localities || []),
      ...(lead.preferences?.locality ? [lead.preferences.locality] : []),
    ]
      .map((l) => l.toLowerCase().trim())
      .filter(Boolean);

    const isLocalityMatch = leadLocalities.some(
      (loc) => propLocality.includes(loc) || loc.includes(propLocality)
    );

    if (isLocalityMatch) {
      score += 35;
      reasons.push(`Target locality matches ${property.locality}`);
    } else {
      score += 10;
      reasons.push(`Willing to consider ${property.locality} micro-market`);
    }

    // 2. BHK match (30 pts)
    const leadBhk = (lead.bhk || lead.preferences?.bhk || "").toLowerCase().trim();
    if (leadBhk && (propBhk.includes(leadBhk) || leadBhk.includes(propBhk))) {
      score += 30;
      reasons.push(`Looking for ${property.bhk}`);
    } else {
      score += 10;
    }

    // 3. Budget alignment within ±15% tolerance (25 pts)
    const leadBudgetRs = getLeadBudgetRupees(lead);
    const priceDiffRatio = Math.abs(leadBudgetRs - propPrice) / propPrice;
    let budgetFit: "exact" | "within_tolerance" | "stretch" = "stretch";

    if (priceDiffRatio <= 0.05) {
      score += 25;
      budgetFit = "exact";
      reasons.push(`Exact budget fit: ${lead.budgetDisplay || `₹${Math.round(leadBudgetRs / 100000)}L`}`);
    } else if (priceDiffRatio <= 0.15) {
      score += 20;
      budgetFit = "within_tolerance";
      reasons.push(`Within 15% budget tolerance`);
    } else if (priceDiffRatio <= 0.25) {
      score += 10;
      budgetFit = "stretch";
      reasons.push(`Slight budget stretch (+${Math.round(priceDiffRatio * 100)}%)`);
    }

    // 4. Timeline / Readiness fit (10 pts)
    const timeline = (lead.timeline || lead.preferences?.possession || "").toLowerCase();
    if (property.status === "Ready") {
      if (timeline.includes("immediate") || timeline.includes("30") || timeline.includes("ready")) {
        score += 10;
        reasons.push("Buyer desires immediate possession");
      } else {
        score += 7;
      }
    } else {
      if (timeline.includes("months") || timeline.includes("year") || timeline.includes("construction")) {
        score += 10;
        reasons.push("Construction-linked timeline matches");
      } else {
        score += 7;
      }
    }

    const finalScore = Math.min(100, Math.max(20, score));
    // Include leads with at least moderate match affinity (>= 40)
    if (finalScore >= 40) {
      results.push({
        lead,
        matchScore: finalScore,
        reasons,
        budgetFit,
      });
    }
  }

  return results.sort((a, b) => b.matchScore - a.matchScore);
}
