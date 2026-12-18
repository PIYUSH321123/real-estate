import { Lead, LeadHeat, LeadStage } from "@/types/real-estate";

export interface ScoreBreakdownItem {
  label: string;
  points: number;
  maxPoints: number;
  detail: string;
}

/**
 * Dynamic Lead Score Calculator (0 - 100) — PropPilot LM-4
 * Evaluates:
 * 1. Stage advancement (0 - 35 pts)
 * 2. Completeness & budget specification (0 - 25 pts)
 * 3. Timeline & financing readiness (0 - 20 pts)
 * 4. Source quality & intent tags (0 - 10 pts)
 * 5. Multi-touch engagement (activities, enquiries) (0 - 10 pts)
 */
export function calculateLeadScore(lead: Partial<Lead>): {
  score: number;
  heat: LeadHeat;
  reason: string;
  breakdown: ScoreBreakdownItem[];
} {
  const breakdown: ScoreBreakdownItem[] = [];
  const currentStage = (lead.status || "New") as LeadStage;

  if (currentStage === "Won" || currentStage === "Booked / Won" || currentStage === "Booking") {
    return {
      score: 100,
      heat: "Hot",
      reason: "Deal booked and won successfully.",
      breakdown: [{ label: "Closed Deal", points: 100, maxPoints: 100, detail: "Stage is Booked / Won" }],
    };
  }
  if (currentStage === "Lost") {
    const detail = lead.lostReason ? `Marked Lost: ${lead.lostReason}` : "Marked Lost";
    return {
      score: 15,
      heat: "Cold",
      reason: detail,
      breakdown: [{ label: "Closed Lost", points: 15, maxPoints: 100, detail }],
    };
  }
  if (currentStage === "Nurture") {
    return {
      score: 30,
      heat: "Cold",
      reason: "Long-term nurture: timeline > 6 months or exploring options.",
      breakdown: [
        { label: "Nurture Pool", points: 30, maxPoints: 100, detail: "Long-term nurture queue" },
      ],
    };
  }

  let score = 0;
  const reasons: string[] = [];

  // 1. Pipeline Stage (0 - 35 pts)
  const stagePoints: Record<string, number> = {
    New: 10,
    Contacted: 16,
    Qualified: 22,
    "Site Visit Scheduled": 28,
    "Site visit scheduled": 28,
    "Site Visit Done": 32,
    Visited: 32,
    Negotiation: 35,
  };
  const stgPts = stagePoints[currentStage] || 10;
  score += stgPts;
  breakdown.push({
    label: "Pipeline Stage",
    points: stgPts,
    maxPoints: 35,
    detail: `Stage: ${currentStage}`,
  });

  // 2. Completeness & Budget (0 - 25 pts)
  let fitPts = 0;
  const fitParts: string[] = [];
  const budgetPaise = Number(lead.budgetPaise || 0);
  const displayLower = (lead.budgetDisplay || "").toLowerCase();
  if (budgetPaise >= 1_000_000_000 || displayLower.includes("cr")) {
    fitPts += 15;
    fitParts.push("Budget ≥ ₹1 Cr");
    reasons.push("High budget preference (≥ ₹1 Cr)");
  } else if (budgetPaise >= 400_000_000 || /\b[4-9]\d\s*l/i.test(displayLower)) {
    fitPts += 10;
    fitParts.push("Budget ₹40 L–₹99 L");
  } else if (budgetPaise > 0 || Boolean(lead.budgetDisplay?.trim())) {
    fitPts += 6;
    fitParts.push("Budget provided");
  }
  if (lead.bhk?.trim()) {
    fitPts += 5;
    fitParts.push(lead.bhk.trim());
  }
  if (lead.locality?.trim() || (lead.localities && lead.localities.length > 0)) {
    fitPts += 5;
    fitParts.push(lead.locality?.trim() || lead.localities![0]);
  }
  if (lead.bhk && (lead.locality || (lead.localities && lead.localities.length > 0))) {
    reasons.push("Complete BHK & locality fit");
  }
  score += fitPts;
  breakdown.push({
    label: "Completeness & Budget",
    points: fitPts,
    maxPoints: 25,
    detail: fitParts.length > 0 ? fitParts.join(" · ") : "Missing BHK, locality, and budget",
  });

  // 3. Timeline & Financing Readiness (0 - 20 pts)
  let readinessPts = 0;
  const readinessParts: string[] = [];
  const timelineVal = (lead.timeline || "").toLowerCase();
  if (timelineVal === "immediate" || timelineVal.includes("30")) {
    readinessPts += 12;
    readinessParts.push("Immediate (< 30 days)");
    reasons.push("Immediate buying timeline (< 30 days)");
  } else if (timelineVal === "3_months" || timelineVal.includes("3 month")) {
    readinessPts += 8;
    readinessParts.push("Within 3 months");
  } else if (timelineVal === "6_months" || timelineVal.includes("6 month")) {
    readinessPts += 4;
    readinessParts.push("6+ months");
  }

  const tagsLower = (lead.tags || []).map((t) => t.toLowerCase());
  const notesLower = (lead.notes || "").toLowerCase();
  const financingPref = (lead.preferences?.financing || "").toLowerCase();
  const isPreApproved =
    tagsLower.some((t) => t.includes("pre-approved") || t.includes("preapproved")) ||
    notesLower.includes("pre-approved") ||
    notesLower.includes("preapproved");

  if (lead.loanNeeded === false || financingPref.includes("self")) {
    readinessPts += 8;
    readinessParts.push("Self-funded");
    reasons.push("Self-funded buyer readiness");
  } else if (isPreApproved) {
    readinessPts += 8;
    readinessParts.push("Loan pre-approved");
    reasons.push("Home loan pre-approved");
  } else if (lead.loanNeeded === true || financingPref.includes("loan")) {
    readinessPts += 5;
    readinessParts.push("Home loan needed");
    reasons.push("Home loan financing needed");
  }
  score += readinessPts;
  breakdown.push({
    label: "Timeline & Financing",
    points: readinessPts,
    maxPoints: 20,
    detail: readinessParts.length > 0 ? readinessParts.join(" · ") : "Timeline & financing unspecified",
  });

  // 4. Source Quality & Intent Tags (0 - 10 pts)
  let intentPts = 0;
  const intentParts: string[] = [];
  if (lead.source === "Referral" || lead.source === "Walk-in") {
    intentPts += 6;
    intentParts.push(`${lead.source} source`);
    reasons.push("Organic high-intent referral or walk-in");
  } else if (lead.source === "WhatsApp" || lead.source === "Website") {
    intentPts += 5;
    intentParts.push(`${lead.source} inbound`);
    reasons.push("Direct inbound enquiry");
  } else if (lead.source) {
    intentPts += 3;
    intentParts.push(lead.source);
  }

  if (
    tagsLower.some(
      (t) => t.includes("high intent") || t.includes("hot") || t.includes("ready buyer")
    )
  ) {
    intentPts += 4;
    intentParts.push("High Intent tag");
    reasons.push("Tagged High Intent");
  }
  intentPts = Math.min(10, intentPts);
  score += intentPts;
  breakdown.push({
    label: "Source & Intent Signals",
    points: intentPts,
    maxPoints: 10,
    detail: intentParts.join(" · ") || "Standard source",
  });

  // 5. Multi-touch Engagement (0 - 10 pts)
  const actCount = (lead.activities?.length || 0) + (lead.enquiries?.length || 0);
  let engPts = 0;
  if (actCount >= 4) {
    engPts = 10;
    reasons.push("High multi-touch engagement");
  } else if (actCount >= 2) {
    engPts = 6;
  } else if (actCount >= 1) {
    engPts = 3;
  }
  score += engPts;
  breakdown.push({
    label: "Engagement Activity",
    points: engPts,
    maxPoints: 10,
    detail: `${actCount} recorded touchpoint${actCount === 1 ? "" : "s"}`,
  });

  const finalScore = Math.min(98, Math.max(10, score));

  let heat: LeadHeat = "Cold";
  if (finalScore >= 75) heat = "Hot";
  else if (finalScore >= 45) heat = "Warm";

  const reason =
    reasons.length > 0
      ? reasons.join(" · ")
      : "Score calculated from stage, requirement completeness, timeline, source, and activity.";

  return {
    score: finalScore,
    heat,
    reason,
    breakdown,
  };
}
