import { Lead, LeadHeat, LeadStage } from "@/types/real-estate";

/**
 * Dynamic Lead Score Calculator (0 - 100) — PropPilot LM-4
 * Evaluates:
 * 1. Stage advancement (0 - 40 pts)
 * 2. Requirement fit & budget specification (0 - 25 pts)
 * 3. Timeline & financing readiness (0 - 15 pts)
 * 4. Channel / source intent (0 - 10 pts)
 * 5. Multi-touch engagement (activities, enquiries, chatter) (0 - 15 pts)
 */
export function calculateLeadScore(lead: Partial<Lead>): {
  score: number;
  heat: LeadHeat;
  reason: string;
} {
  let score = 0;
  const reasons: string[] = [];

  const currentStage = (lead.status || "New") as LeadStage;

  if (currentStage === "Won" || currentStage === "Booked / Won" || currentStage === "Booking") {
    return { score: 100, heat: "Hot", reason: "Deal booked and won successfully." };
  }
  if (currentStage === "Lost") {
    return {
      score: 15,
      heat: "Cold",
      reason: lead.lostReason ? `Lead closed: ${lead.lostReason}` : "Lead marked as lost.",
    };
  }
  if (currentStage === "Nurture") {
    return {
      score: 30,
      heat: "Cold",
      reason: "Long-term nurture: timeline > 6 months or exploring options.",
    };
  }

  // 1. Stage Points
  const stagePoints: Record<string, number> = {
    New: 10,
    Contacted: 18,
    Qualified: 25,
    "Site Visit Scheduled": 34,
    "Site visit scheduled": 34,
    "Site Visit Done": 40,
    Visited: 40,
    Negotiation: 45,
  };
  score += stagePoints[currentStage] || 10;

  // 2. Requirement Fit (BHK, Locality, Budget)
  if (lead.budgetPaise && lead.budgetPaise >= 1000000000) {
    score += 15;
    reasons.push("High budget preference (≥ ₹1 Cr)");
  } else if (lead.budgetDisplay && lead.budgetDisplay.includes("Cr")) {
    score += 15;
    reasons.push("High budget preference (≥ ₹1 Cr)");
  } else if (lead.budgetDisplay || lead.budgetPaise) {
    score += 10;
  }

  if (lead.bhk && (lead.locality || (lead.localities && lead.localities.length > 0))) {
    score += 10;
    reasons.push("Clear BHK and locality criteria");
  }

  // 3. Timeline & Financing
  if (lead.timeline === "immediate") {
    score += 10;
    reasons.push("Immediate buying timeline (< 30 days)");
  } else if (lead.timeline === "3_months") {
    score += 7;
  } else if (lead.timeline === "6_months") {
    score += 4;
  }

  if (lead.loanNeeded !== undefined) {
    score += 5;
    if (lead.loanNeeded) reasons.push("Home loan financing required");
  }

  // 4. Source Quality
  if (lead.source === "Referral" || lead.source === "Walk-in") {
    score += 10;
    reasons.push("Organic high-intent referral or walk-in");
  } else if (lead.source === "WhatsApp" || lead.source === "Website") {
    score += 8;
    reasons.push("Direct inbound verified enquiry");
  } else {
    score += 5;
  }

  // 5. Multi-touch Engagement & Enquiries
  const actCount = (lead.activities?.length || 0) + (lead.enquiries?.length || 0);
  if (actCount >= 4) {
    score += 15;
    reasons.push("High multi-touch engagement across channels");
  } else if (actCount >= 2) {
    score += 8;
  }

  const finalScore = Math.min(98, Math.max(10, score));

  let heat: LeadHeat = "Cold";
  if (finalScore >= 75) heat = "Hot";
  else if (finalScore >= 45) heat = "Warm";

  const reason = reasons.length > 0 ? reasons.join(" · ") : "Initial lead score calculated from qualification criteria.";

  return {
    score: finalScore,
    heat,
    reason,
  };
}
