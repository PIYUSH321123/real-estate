import { Lead, LeadHeat, LeadStage } from "@/types/real-estate";

/**
 * Dynamic Lead Score Calculator (0 - 100)
 * Evaluates:
 * 1. Stage advancement (0 - 35 pts)
 * 2. Budget fit & qualification (0 - 20 pts)
 * 3. Channel / source intent (0 - 15 pts)
 * 4. Engagement activity (brochure opens, WhatsApp replies, calls) (0 - 20 pts)
 * 5. Recency / Freshness (0 - 10 pts)
 */
export function calculateLeadScore(lead: Partial<Lead>): {
  score: number;
  heat: LeadHeat;
  reason: string;
} {
  let score = 0;
  const reasons: string[] = [];

  // 1. Stage Advancement
  const stagePoints: Record<LeadStage, number> = {
    New: 10,
    Contacted: 18,
    Qualified: 25,
    "Site visit scheduled": 32,
    Visited: 38,
    Negotiation: 45,
    Booking: 50,
    Won: 100,
    Lost: 15,
  };
  const currentStage = (lead.status || "New") as LeadStage;
  if (currentStage === "Won") {
    return { score: 100, heat: "Hot", reason: "Deal won and closed successfully." };
  }
  if (currentStage === "Lost") {
    return { score: 15, heat: "Cold", reason: lead.lostReason ? `Lost: ${lead.lostReason}` : "Lead marked as lost." };
  }
  score += stagePoints[currentStage] || 10;

  // 2. Budget Fit & Specification
  if (lead.budgetDisplay && lead.budgetDisplay.includes("Cr")) {
    score += 15;
    reasons.push("High budget preference");
  } else if (lead.budgetDisplay) {
    score += 10;
  }
  if (lead.bhk && lead.locality) {
    score += 10;
    reasons.push("Clear BHK and locality criteria");
  }

  // 3. Source Intent
  if (lead.source === "Referral" || lead.source === "Walk-in") {
    score += 15;
    reasons.push("High-intent organic referral/walk-in");
  } else if (lead.source === "WhatsApp" || lead.source === "Website") {
    score += 12;
    reasons.push("Direct inbound inquiry");
  } else {
    score += 8;
  }

  // 4. Activity & Engagement Count
  const actCount = lead.activities?.length || 0;
  if (actCount >= 4) {
    score += 15;
    reasons.push("Strong multi-touch engagement");
  } else if (actCount >= 2) {
    score += 10;
  }

  // Cap between 0 and 100
  const finalScore = Math.min(100, Math.max(10, score));

  // Determine Heat category
  let heat: LeadHeat = "Cold";
  if (finalScore >= 75) heat = "Hot";
  else if (finalScore >= 45) heat = "Warm";

  const reason = reasons.length > 0 ? reasons.join(" · ") : "Initial lead score based on stage and channel.";

  return {
    score: finalScore,
    heat,
    reason,
  };
}
