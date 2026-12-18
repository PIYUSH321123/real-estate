import { PropPilotStage } from "@/types/real-estate";

export const CANONICAL_STAGES: readonly PropPilotStage[] = [
  "New",
  "Contacted",
  "Qualified",
  "Site Visit Scheduled",
  "Site Visit Done",
  "Negotiation",
  "Booked / Won",
  "Nurture",
  "Lost",
] as const;

const STAGE_ALIAS_MAP: Record<string, PropPilotStage> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  "site visit scheduled": "Site Visit Scheduled",
  "site_visit_scheduled": "Site Visit Scheduled",
  "site visit done": "Site Visit Done",
  "site_visit_done": "Site Visit Done",
  visited: "Site Visit Done",
  negotiation: "Negotiation",
  "booked / won": "Booked / Won",
  "booked/won": "Booked / Won",
  booking: "Booked / Won",
  won: "Booked / Won",
  nurture: "Nurture",
  lost: "Lost",
};

export const ALLOWED_STAGE_TRANSITIONS: Record<PropPilotStage, readonly PropPilotStage[]> = {
  New: [
    "Contacted",
    "Qualified",
    "Site Visit Scheduled",
    "Site Visit Done",
    "Negotiation",
    "Booked / Won",
    "Nurture",
    "Lost",
  ],
  Contacted: [
    "Qualified",
    "Site Visit Scheduled",
    "Site Visit Done",
    "Negotiation",
    "Booked / Won",
    "Nurture",
    "Lost",
  ],
  Qualified: [
    "Contacted",
    "Site Visit Scheduled",
    "Site Visit Done",
    "Negotiation",
    "Booked / Won",
    "Nurture",
    "Lost",
  ],
  "Site Visit Scheduled": [
    "Contacted",
    "Qualified",
    "Site Visit Done",
    "Negotiation",
    "Booked / Won",
    "Nurture",
    "Lost",
  ],
  "Site Visit Done": [
    "Qualified",
    "Site Visit Scheduled",
    "Negotiation",
    "Booked / Won",
    "Nurture",
    "Lost",
  ],
  Negotiation: [
    "Site Visit Scheduled",
    "Site Visit Done",
    "Booked / Won",
    "Nurture",
    "Lost",
  ],
  "Booked / Won": [],
  Nurture: [
    "Contacted",
    "Qualified",
    "Site Visit Scheduled",
    "Site Visit Done",
    "Negotiation",
    "Lost",
  ],
  Lost: ["Contacted", "Qualified", "Nurture"],
};

export function normalizeLeadStage(stage?: string | null): PropPilotStage | null {
  if (!stage) return null;
  const cleaned = stage.trim().toLowerCase();
  return STAGE_ALIAS_MAP[cleaned] || null;
}

export interface StageTransitionValidation {
  allowed: boolean;
  noOp: boolean;
  canonicalFrom: PropPilotStage | null;
  canonicalTo: PropPilotStage | null;
  error?: string;
}

export function validateStageTransition(params: {
  fromStage?: string | null;
  toStage?: string | null;
  lostReason?: string | null;
}): StageTransitionValidation {
  const canonicalFrom = normalizeLeadStage(params.fromStage);
  const canonicalTo = normalizeLeadStage(params.toStage);

  if (!canonicalTo) {
    return {
      allowed: false,
      noOp: false,
      canonicalFrom,
      canonicalTo: null,
      error: `Invalid target stage: "${params.toStage || ""}".`,
    };
  }

  if (canonicalFrom && canonicalFrom === canonicalTo) {
    return {
      allowed: false,
      noOp: true,
      canonicalFrom,
      canonicalTo,
      error: `Lead is already in "${canonicalTo}" stage.`,
    };
  }

  if (canonicalTo === "Lost" && !params.lostReason?.trim()) {
    return {
      allowed: false,
      noOp: false,
      canonicalFrom,
      canonicalTo,
      error: "A lost reason is required when marking a lead as Lost.",
    };
  }

  if (canonicalFrom && !ALLOWED_STAGE_TRANSITIONS[canonicalFrom].includes(canonicalTo)) {
    return {
      allowed: false,
      noOp: false,
      canonicalFrom,
      canonicalTo,
      error: `Stage transition from "${canonicalFrom}" to "${canonicalTo}" is not allowed.`,
    };
  }

  return {
    allowed: true,
    noOp: false,
    canonicalFrom,
    canonicalTo,
  };
}
