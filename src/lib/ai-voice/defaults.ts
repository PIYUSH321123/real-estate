export const ALLOWED_MERGE_TAGS = ["lead_name", "property_name"] as const;
export const GREETING_MAX_LENGTH = 500;
export const OBJECTION_MAX_LENGTH = 2000;

export interface AiVoiceScriptSettingsData {
  greetingScript: string;
  objectionNotes: string;
  qualifyBhk: boolean;
  qualifyBudget: boolean;
  qualifyPurpose: boolean;
  qualifyTimeline: boolean;
  qualifyFinancing: boolean;
  qualifySiteVisit: boolean;
}

export const DEFAULT_AI_VOICE_SETTINGS: AiVoiceScriptSettingsData = {
  greetingScript:
    "Namaste {lead_name}! Main AI Property Assistant baat kar rahi hoon. Aapne {property_name} ke regarding query drop ki thi. Kya abhi 2 minute baat karne ka sahi samay hai?",
  objectionNotes:
    "1. If client mentions budget constraint: Explain construction-linked payment plan.\n2. If client is busy: Offer WhatsApp brochure and ask preferred callback slot.\n3. If client requests walkthrough: Offer available weekend slots.",
  qualifyBhk: true,
  qualifyBudget: true,
  qualifyPurpose: true,
  qualifyTimeline: true,
  qualifyFinancing: true,
  qualifySiteVisit: true,
};

const ALLOWED_SET = new Set<string>(ALLOWED_MERGE_TAGS);

/**
 * Extracts `{tag}` placeholders and returns any unsupported merge tag names.
 */
export function findUnknownMergeTags(...texts: string[]): string[] {
  const unknown = new Set<string>();
  const regex = /\{([^{}]+)\}/g;

  for (const text of texts) {
    if (!text) continue;
    let match: RegExpExecArray | null;
    regex.lastIndex = 0;
    while ((match = regex.exec(text)) !== null) {
      const tag = match[1].trim();
      if (!ALLOWED_SET.has(tag)) {
        unknown.add(`{${tag}}`);
      }
    }
  }

  return Array.from(unknown);
}

export interface ScoreContribution {
  label: string;
  points: number;
  matched: boolean;
}

export function computeScoreBreakdown(profile: {
  bhk?: string;
  locality?: string;
  budget?: string;
  purpose?: string;
  timeline?: string;
  siteVisitSlot?: string;
  score: number;
}): { factors: ScoreContribution[]; ruleTotal: number; llmAdjustedDelta: number } {
  const isPresent = (val?: string) => Boolean(val && val !== "—");
  const isReadyTimeline = Boolean(
    profile.timeline && profile.timeline !== "—" && profile.timeline.includes("Ready")
  );

  const factors: ScoreContribution[] = [
    { label: "Baseline engagement", points: 25, matched: profile.score > 0 },
    { label: "BHK requirement captured", points: 15, matched: isPresent(profile.bhk) },
    { label: "Preferred locality captured", points: 15, matched: isPresent(profile.locality) },
    { label: "Budget range captured", points: 15, matched: isPresent(profile.budget) },
    { label: "End-use / investment purpose", points: 10, matched: isPresent(profile.purpose) },
    { label: "Ready-to-move urgency", points: 10, matched: isReadyTimeline },
    { label: "Site visit intent / slot", points: 15, matched: isPresent(profile.siteVisitSlot) },
  ];

  const ruleTotal = Math.min(
    100,
    factors.reduce((sum, f) => sum + (f.matched ? f.points : 0), 0)
  );
  const llmAdjustedDelta = profile.score > 0 ? profile.score - ruleTotal : 0;

  return { factors, ruleTotal, llmAdjustedDelta };
}

export function renderGreetingTemplate(
  template: string,
  lead?: { name: string; propertyName: string } | null
): string {
  const leadName = lead?.name?.trim() || "Valued Buyer";
  const propertyName = lead?.propertyName?.trim() || "Featured Property";
  return template
    .replace(/\{\s*lead_name\s*\}/g, leadName)
    .replace(/\{\s*property_name\s*\}/g, propertyName);
}
