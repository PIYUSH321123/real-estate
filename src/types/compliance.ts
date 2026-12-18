export type ComplianceChannel = "call" | "whatsapp" | "sms" | "email";
export type CompliancePurpose = "service" | "promotional";
export type GateDecision = "Allowed" | "Blocked" | "Deferred";
export type NumberSeries = "1600 (service)" | "Virtual (CPaaS)" | "140 (promotional)";

export interface Enquiry {
  id: string;
  leadId: string;
  source: string;
  sourceRef?: string;
  campaignId?: string;
  utm?: {
    source?: string;
    medium?: string;
    campaign?: string;
    term?: string;
    content?: string;
  };
  propertyId?: string;
  propertyTitle?: string;
  budgetDisplay?: string;
  budgetPaise?: number; // Integer paise
  rawPayload?: Record<string, unknown>;
  createdAt: string; // ISO UTC
}

export interface ConsentProof {
  url?: string;
  ip?: string;
  text_version: string; // e.g. "v3"
  timestamp: string; // ISO UTC
}

export interface ConsentRecord {
  id: string;
  contactId: string;
  phone_e164: string;
  channel: ComplianceChannel;
  channels?: ComplianceChannel[];
  purpose: CompliancePurpose;
  status: "active" | "revoked";
  source: string;
  proof: ConsentProof;
  createdAt: string; // ISO UTC
  revokedAt?: string;
  expiresAt?: string;
}

export interface OptOutRecord {
  id: string;
  phone_e164: string;
  channel: ComplianceChannel | "all";
  scope: "tenant" | "global";
  reason: string;
  createdAt: string; // ISO UTC
}

export interface ComplianceGateCheckDetails {
  passed: boolean;
  details: string;
}

export interface ComplianceCheckSummary {
  consent: ComplianceGateCheckDetails;
  optOut: ComplianceGateCheckDetails;
  dnd: ComplianceGateCheckDetails;
  timeWindow: ComplianceGateCheckDetails & { istTime: string };
  frequencyCap: ComplianceGateCheckDetails & { callsToday: number; callsThisWeek: number };
  spamRisk: ComplianceGateCheckDetails & { answerRatePct: number; blockRatePct: number };
}

export interface ComplianceLog {
  id: string;
  tenantId?: string;
  subject: "call" | "message";
  contactId: string;
  contactName: string;
  contactPhone: string; // E.164
  leadId?: string;
  type:
    | "AI call · service"
    | "WhatsApp · marketing"
    | "WhatsApp · service"
    | "AI call · promotional"
    | "SMS · transactional";
  checks: ComplianceCheckSummary;
  decision: GateDecision;
  reason: string;
  numberSeries: NumberSeries;
  triggeredBy: string;
  createdAt: string; // ISO UTC
}

export interface ComplianceStats {
  leadsWithCallConsentPct: number;
  leadsWithCallConsentCount?: number;
  totalLeads?: number;
  callsBlockedMtd: number;
  optOutsMtd: number;
  aiAnswerRatePct: number;
  answeredCalls?: number;
  totalCalls?: number;
  blockRatePct: number;
  totalEvaluations?: number;
  configuredNumbersCount?: number;
  numberHealth: "Good" | "Warning" | "Paused" | "No numbers" | "No telemetry";
  isSpamPaused: boolean;
}

export interface NumberRouteItem {
  id: string;
  number: string;
  series: string;
  use: string;
  status: "Active" | "Pending partner" | "Not set up" | "Configured";
  purpose?: "service" | "promotional" | "virtual";
  source?: "Database Route" | "Twilio Config";
  displayNumber?: string;
  description?: string;
  dndRule?: string;
}
