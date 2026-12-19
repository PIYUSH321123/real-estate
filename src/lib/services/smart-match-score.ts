import { parseBudgetToPaise } from "@/lib/crm-db";

/**
 * Documented Smart Match scoring weights (max raw = 100 points):
 * - Locality Match:       up to 35 pts (exact/substring = 35, other city/area = 15, none = 0)
 * - BHK Configuration:    up to 30 pts (matching BHK = 30, different BHK given = 10, none = 0)
 * - Budget Tolerance:     up to 25 pts (±15% = 25, ±30% = 15, >30% stretch = 5, missing = 0)
 * - Buyer Heat / Intent:  up to 10 pts (Hot = 10, Warm = 5, Cold = 0)
 */
export const SMART_MATCH_WEIGHTS = {
  locality: 35,
  bhk: 30,
  budgetTolerance: 25,
  heat: 10,
} as const;

export const SMART_MATCH_FORMULA_TOOLTIP =
  "Score weights: Locality (35 pts) + BHK (30 pts) + Budget ±15%/±30% Tolerance (25 pts) + Lead Heat Hot/Warm (10 pts), capped at 100.";

export interface MatchBreakdownItem {
  factor: "Locality" | "BHK" | "Budget Tolerance" | "Heat";
  pointsEarned: number;
  maxPoints: number;
  detail: string;
}

export interface SmartMatchInputProperty {
  locality?: string | null;
  bhk?: string | null;
  pricePaise?: bigint | number | null;
  priceDisplay?: string | null;
}

export interface SmartMatchInputLead {
  locality?: string | null;
  bhk?: string | null;
  budgetPaise?: bigint | number | null;
  budgetDisplay?: string | null;
  score: number;
}

export interface SmartMatchScoreResult {
  matchScore: number;
  heat: "Hot" | "Warm" | "Cold";
  reasons: string[];
  breakdown: MatchBreakdownItem[];
  leadBudgetRupees: number;
}

export function deriveLeadHeat(score: number): "Hot" | "Warm" | "Cold" {
  if (score >= 70) return "Hot";
  if (score >= 40) return "Warm";
  return "Cold";
}

export function computeSmartMatchScore(
  property: SmartMatchInputProperty,
  lead: SmartMatchInputLead
): SmartMatchScoreResult {
  const breakdown: MatchBreakdownItem[] = [];
  const reasons: string[] = [];

  // 1. Locality Match (max 35 pts)
  const propLoc = (property.locality || "").toLowerCase().trim();
  const leadLoc = (lead.locality || "").toLowerCase().trim();
  let locPts = 0;
  let locDetail = "No locality preference on lead";
  if (leadLoc && propLoc && (propLoc.includes(leadLoc) || leadLoc.includes(propLoc))) {
    locPts = SMART_MATCH_WEIGHTS.locality;
    locDetail = `Matches "${property.locality}"`;
    reasons.push("Locality Match");
  } else if (leadLoc) {
    locPts = 15;
    locDetail = `Lead prefers "${lead.locality}" vs "${property.locality || "listing"}"`;
    reasons.push("Other Locality");
  }
  breakdown.push({
    factor: "Locality",
    pointsEarned: locPts,
    maxPoints: SMART_MATCH_WEIGHTS.locality,
    detail: locDetail,
  });

  // 2. BHK Configuration Match (max 30 pts)
  const propBhk = (property.bhk || "").toLowerCase().trim();
  const leadBhk = (lead.bhk || "").toLowerCase().trim();
  let bhkPts = 0;
  let bhkDetail = "No BHK requirement recorded";
  if (leadBhk && propBhk && (propBhk.includes(leadBhk) || leadBhk.includes(propBhk))) {
    bhkPts = SMART_MATCH_WEIGHTS.bhk;
    bhkDetail = `Exact typology match (${lead.bhk})`;
    reasons.push(`${lead.bhk} Match`);
  } else if (leadBhk) {
    bhkPts = 10;
    bhkDetail = `Lead wants "${lead.bhk}" vs "${property.bhk || "listing"}"`;
  }
  breakdown.push({
    factor: "BHK",
    pointsEarned: bhkPts,
    maxPoints: SMART_MATCH_WEIGHTS.bhk,
    detail: bhkDetail,
  });

  // 3. Budget Tolerance (max 25 pts)
  const propPaise =
    property.pricePaise !== null && property.pricePaise !== undefined
      ? Number(property.pricePaise)
      : parseBudgetToPaise(property.priceDisplay || "");
  const propRupees = propPaise > 0 ? propPaise / 100 : 0;

  const leadPaise =
    lead.budgetPaise !== null && lead.budgetPaise !== undefined
      ? Number(lead.budgetPaise)
      : parseBudgetToPaise(lead.budgetDisplay || "");
  const leadRupees = leadPaise > 0 ? leadPaise / 100 : 0;

  let budgetPts = 0;
  let budgetDetail = "Property price or buyer budget unavailable";
  if (propRupees > 0 && leadRupees > 0) {
    const diffRatio = Math.abs(leadRupees - propRupees) / propRupees;
    const diffPct = Math.round(diffRatio * 100);
    if (diffRatio <= 0.15) {
      budgetPts = SMART_MATCH_WEIGHTS.budgetTolerance;
      budgetDetail = `Within ±15% tolerance (${diffPct}% delta)`;
      reasons.push("Budget Fit");
    } else if (diffRatio <= 0.3) {
      budgetPts = 15;
      budgetDetail = `Within ±30% tolerance (${diffPct}% delta)`;
      reasons.push("Budget ±30%");
    } else {
      budgetPts = 5;
      budgetDetail = `Beyond 30% tolerance (${diffPct}% delta)`;
    }
  }
  breakdown.push({
    factor: "Budget Tolerance",
    pointsEarned: budgetPts,
    maxPoints: SMART_MATCH_WEIGHTS.budgetTolerance,
    detail: budgetDetail,
  });

  // 4. Buyer Heat / Intent (max 10 pts)
  const heat = deriveLeadHeat(lead.score);
  const heatPts = heat === "Hot" ? 10 : heat === "Warm" ? 5 : 0;
  breakdown.push({
    factor: "Heat",
    pointsEarned: heatPts,
    maxPoints: SMART_MATCH_WEIGHTS.heat,
    detail: `${heat} lead intent (score ${lead.score})`,
  });

  const matchScore = Math.min(100, locPts + bhkPts + budgetPts + heatPts);

  return {
    matchScore,
    heat,
    reasons,
    breakdown,
    leadBudgetRupees: leadRupees,
  };
}
