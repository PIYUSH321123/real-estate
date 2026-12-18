import {
  ComplianceChannel,
  CompliancePurpose,
  GateDecision,
  NumberSeries,
  Enquiry,
  ConsentProof,
  ConsentRecord,
  OptOutRecord,
  ComplianceLog,
  ComplianceStats,
  NumberRouteItem,
} from "./compliance";

export type {
  ComplianceChannel,
  CompliancePurpose,
  GateDecision,
  NumberSeries,
  Enquiry,
  ConsentProof,
  ConsentRecord,
  OptOutRecord,
  ComplianceLog,
  ComplianceStats,
  NumberRouteItem,
};

export type UserRole =
  | "ADMIN"            // Agency Owner / Admin
  | "SALES_MANAGER"    // Sales Team Lead / Manager
  | "SALES_AGENT"      // Property Consultant / Agent
  | "TELECALLER"       // Inbound & Outbound Calling Agent
  | "MARKETING"        // Campaigns & Ad Studio Coordinator
  | "CHANNEL_PARTNER"; // External Broker / Co-broker Network Partner

export const CANONICAL_USER_ROLES = [
  "ADMIN",
  "SALES_MANAGER",
  "SALES_AGENT",
  "TELECALLER",
  "MARKETING",
  "CHANNEL_PARTNER",
] as const;

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  roleDisplay: string;
  avatar?: string;
  initials: string;
  agency: string;
  branch: string;
  activeLeadsCount: number;
  miniSiteSlug?: string;
}

export interface AgentMiniSite {
  id: string;
  userId?: string;
  agentName: string;
  agentEmail?: string;
  slug: string;
  template: string;
  headline?: string;
  bio?: string;
  whatsappPhone?: string;
  published: boolean;
  updatedAt: string;
}

export interface MetricKpi {
  count?: number;
  amount?: number;
  display?: string;
  changePct?: number;
  subtitle?: string;
  overdueCount?: number;
  todayCount?: number;
  activeDeals?: number;
}

export interface DailyChartPoint {
  day: string;
  current: number;
  previous: number;
  isToday?: boolean;
}

export interface ChannelMixPoint {
  channel: string;
  pct: number;
  count: number;
}

export interface DashboardMetrics {
  kpis: {
    newLeads: MetricKpi;
    siteVisits: MetricKpi;
    followUps: MetricKpi;
    pipelineValue: MetricKpi;
  };
  badges: {
    leads: number;
    followUps: string;
    siteVisits: number;
  };
  leadsThisWeek: DailyChartPoint[];
  inboundChannelMix: ChannelMixPoint[];
}

export type LeadStatus =
  | "New"
  | "Contacted"
  | "Qualified"
  | "Site Visit Scheduled"
  | "Site visit scheduled"
  | "Site Visit Done"
  | "Visited"
  | "Negotiation"
  | "Booked / Won"
  | "Booking"
  | "Won"
  | "Nurture"
  | "Lost";

export type LeadStage = LeadStatus;

export type PropPilotStage =
  | "New"
  | "Contacted"
  | "Qualified"
  | "Site Visit Scheduled"
  | "Site Visit Done"
  | "Negotiation"
  | "Booked / Won"
  | "Nurture"
  | "Lost";

export const PROPPILOT_STAGES: PropPilotStage[] = [
  "New",
  "Contacted",
  "Qualified",
  "Site Visit Scheduled",
  "Site Visit Done",
  "Negotiation",
  "Booked / Won",
  "Nurture",
  "Lost",
];

export const ALL_LEAD_STAGES: LeadStage[] = [
  "New",
  "Contacted",
  "Qualified",
  "Site Visit Scheduled",
  "Site Visit Done",
  "Negotiation",
  "Booked / Won",
  "Nurture",
  "Lost",
];

export type CanonicalLostReason =
  | "budget"
  | "location"
  | "bought_elsewhere"
  | "not_reachable"
  | "fake"
  | "other";

export interface CanonicalLostReasonOption {
  code: CanonicalLostReason;
  label: string;
  description: string;
}

export const CANONICAL_LOST_REASONS: CanonicalLostReasonOption[] = [
  { code: "budget", label: "Over Budget / Price Sensitive", description: "Pricing or payment schedule outside client budget" },
  { code: "location", label: "Location Mismatch", description: "Preferences outside active project zones" },
  { code: "bought_elsewhere", label: "Bought Elsewhere", description: "Purchased from another developer or broker" },
  { code: "not_reachable", label: "Unreachable / Invalid Contact", description: "No answer across 4+ attempts or wrong number" },
  { code: "fake", label: "Fake / Junk Enquiry", description: "Spam bot, competitor probe, or invalid lead" },
  { code: "other", label: "Other", description: "Custom reason explained in detailed notes" },
];

export interface Contact {
  id: string; // UUID / unique id
  name: string;
  phone: string;
  normalizedPhone: string; // last 10 digits
  email?: string;
  city: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export type LeadSource =
  | "Facebook Ad"
  | "Instagram"
  | "99acres"
  | "MagicBricks"
  | "WhatsApp"
  | "Website"
  | "Referral"
  | "Walk-in"
  | "Google Ads";

export type LeadHeat = "Hot" | "Warm" | "Cold";

export interface Activity {
  id: string;
  leadId: string;
  type: "stage_change" | "call" | "whatsapp" | "site_visit" | "note" | "task" | "brochure_view" | "form";
  title: string;
  description: string;
  timestamp?: string;
  operator?: string;
  metadata?: Record<string, unknown>;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
}

export type LeadActivity = Activity;

export interface AuditLog {
  id: string;
  entityType: "lead" | "contact" | "deal" | "property" | "site_visit" | "user";
  entityId: string;
  action: "CREATE" | "UPDATE" | "STAGE_CHANGE" | "DELETE" | "ASSIGN" | "EXPORT" | "DEACTIVATE";
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  changes?: Record<string, { from: unknown; to: unknown } | unknown>;
  createdAt: string;
}

export type CrmActivityType =
  | "Call"
  | "Site Visit"
  | "Send WhatsApp Brochure"
  | "Document Collection";

export interface CrmActivity {
  id: string;
  leadId: string;
  type: CrmActivityType;
  summary: string;
  dueDate: string; // ISO date string or YYYY-MM-DD
  status: "pending" | "done" | "cancelled";
  assignedToName: string;
  assignedToId?: string;
  doneAt?: string;
  doneByName?: string;
  feedback?: string;
  nextActivityId?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ChatterMessageType = "internal_note" | "message" | "system_log";
export type ChatterChannel = "internal" | "whatsapp" | "email" | "system";

export interface ChatterMessage {
  id: string;
  leadId: string;
  type: ChatterMessageType;
  channel: ChatterChannel;
  content: string;
  authorId?: string;
  authorName: string;
  authorRole?: string;
  mentions?: string[];
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface LostReason {
  id: string;
  code: string;
  label: string;
  description?: string;
  isActive: boolean;
  displayOrder: number;
}

export interface Lead {
  id: string;
  tenantId?: string;
  contactId?: string;
  contact?: Contact;
  name: string;
  mobile: string;
  normalizedPhone?: string;
  phoneE164?: string;
  email?: string;
  enquiries?: Enquiry[];
  budgetDisplay: string;
  budgetPaise?: number; // Integer paise (₹1 = 100 paise)
  budgetMin?: number;
  budgetMax?: number;
  bhk: string;
  locality: string;
  localities?: string[];
  city: string;
  purpose?: "end_use" | "investment";
  timeline?: "immediate" | "3_months" | "6_months" | "exploring";
  loanNeeded?: boolean;
  source: LeadSource;
  sourceRef?: string;
  campaignId?: string;
  propertyId?: string;
  propertyTitle?: string;
  assignedAgent: string;
  assignedAgentId?: string;
  status: LeadStatus;
  score: number;
  heat: LeadHeat;
  scoreReason?: string;
  nextBestAction?: string;
  slaStatus?: "healthy" | "approaching_breach" | "breached";
  slaDueAt?: string;
  tags?: string[];
  activities?: Activity[];
  shortlistedProperties?: string[];
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string | null;
  lostReason?: string;
  lostFeedback?: string;
  preferences?: {
    bhk?: string;
    budget?: string;
    locality?: string;
    possession?: string;
    intent?: "Self-Use" | "Investment";
    financing?: "Bank Home Loan" | "Self-Funded";
  };
  forceCreateReason?: string;
  notes?: string;
  consentSummary?: {
    hasCallConsent: boolean;
    text_version: string;
    capturedAt: string;
    source: string;
  };
  complianceSummary?: {
    call: {
      status: "Verified" | "Missing" | "Expired" | "Revoked";
      allowed: boolean;
      channel: string;
      purpose: string;
      timestamp: string | null;
      source: string | null;
      ip: string | null;
      url: string | null;
      textVersion: string | null;
      consentId: string | null;
      reason: string;
    };
    whatsapp: {
      status: "Verified" | "Missing" | "Expired" | "Revoked";
      allowed: boolean;
      channel: string;
      purpose: string;
      timestamp: string | null;
      source: string | null;
      ip: string | null;
      url: string | null;
      textVersion: string | null;
      consentId: string | null;
      reason: string;
    };
    dnd: {
      passed: boolean;
      dndStatus: "Clear" | "Listed" | "Unknown";
      ndncRegistryState: "Clear" | "Listed" | "Not checked";
      source: string | null;
      reason: string;
    };
  };
}

export type PropertyStatus = "Ready" | "Under construction" | "Available" | "Sold";
export type PropertyType = "Apartment" | "Villa" | "Plot" | "Commercial" | "Penthouse";

export interface Property {
  id: string;
  slug?: string;
  title: string;
  project?: string;
  locality: string;
  city: string;
  bhk: string;
  sqft: number;
  price: number;
  priceDisplay: string;
  pricePaise?: number; // Integer paise (₹1 = 100 paise)
  pricePerSqft?: number;
  status: PropertyStatus;
  type: PropertyType;
  imageUrl?: string;
  featured?: boolean;
  description?: string;
  builder?: string;
  possessionDate?: string;
  reraNumber?: string;
  amenities?: string[];
  unitNumber?: string;
  tower?: string;
  floor?: number | string;
  facing?: "East" | "North" | "North-East" | "West" | "South";
  furnishing?: "Unfurnished" | "Semi-Furnished" | "Fully Furnished";
  carpetAreaSqft?: number;
  isShared?: boolean;
  coBrokeSplit?: string;
}

export type SiteVisitStatus = "Confirmed" | "Awaiting reply" | "Completed" | "Cancelled" | "Rescheduled";

export interface SiteVisit {
  id: string;
  leadId: string;
  leadName: string;
  leadMobile: string;
  propertyId: string;
  propertyTitle: string;
  locality: string;
  date: string;
  time: string;
  status: SiteVisitStatus;
  agentName: string;
  routeOrder?: number;
  geoCheckedIn?: boolean;
  feedback?: "Liked" | "Price high" | "Needs family" | "Not interested";
  feedbackNotes?: string;
}

export type DealPayoutStatus = "Received" | "Invoice sent" | "Overdue 12d" | "Pending" | "Draft";

export interface Deal {
  id: string;
  leadName: string;
  propertyTitle: string;
  locality: string;
  builder: string;
  dealValue: string;
  commissionRate: number; // e.g. 2.0 or 2.5
  commissionAmount: string; // e.g. "₹1.64 L"
  agentSplit: string; // e.g. "₹82,000"
  agentName: string;
  status: DealPayoutStatus;
  date: string;
  dueDate?: string;
}

export interface AgentScorecard {
  id: string;
  name: string;
  role: string;
  avatar?: string;
  openTasks: number;
  overdueTasks: number;
  onTimeRate: number; // percentage, e.g. 92
  closedDeals: number;
  revenueGenerated?: string;
}

export type TaskType = "call" | "whatsapp" | "site_visit_prep" | "stale_revival" | "document_collect" | "general";
export type TaskPriority = "High" | "Medium" | "Low";
export type TaskStatus = "Due today" | "Overdue" | "Upcoming" | "Completed";

export interface FollowUpTask {
  id: string;
  leadId: string;
  leadName: string;
  leadMobile?: string;
  leadBhk?: string;
  leadLocality?: string;
  task: string;
  taskType?: TaskType;
  agentName: string;
  agentId?: string;
  dueDate: string;
  dueTime?: string;
  status: TaskStatus;
  overdueDays?: number;
  priority?: TaskPriority;
  completedAt?: string | null;
  snoozedUntil?: string | null;
  snoozeCount?: number;
  autoRuleTrigger?: "new_lead_15m" | "no_reply_24h" | "post_visit_24h" | "stale_lead_7d";
  createdAt?: string;
}

export type NotificationType =
  | "task_overdue"
  | "task_assigned"
  | "hot_lead_inbound"
  | "site_visit_reminder"
  | "sla_breach"
  | "urgent"
  | "task"
  | "lead"
  | "money"
  | "document"
  | "match";

export interface NotificationItem {
  id: string;
  userId?: string;
  userName?: string;
  type: NotificationType;
  title: string;
  message: string;
  linkUrl?: string;
  isRead?: boolean;
  severity?: "urgent" | "warning" | "info";
  timeAgo?: string;
  isUrgent?: boolean;
  createdAt?: string;
}

export interface SmartMatch {
  id: string;
  leadId: string;
  leadName: string;
  lookingFor: string;
  matchScore: number; // e.g. 94
  heat: LeadHeat;
  propertyTitle: string;
  priceDisplay: string;
}

export interface CoBrokingListing {
  id: string;
  title: string;
  locality: string;
  sharedByAgent: string;
  type: string;
  priceDisplay: string;
  commissionSplit: string; // e.g. "50/50" or "60/40"
  status: "Available" | "Pending agreement" | "Signed";
  agreementStatus?: "Signed by both" | "Waiting for partner";
}

export interface DocumentItem {
  id: string;
  dealName: string;
  docTitle: string;
  status: "Received" | "Signed" | "Draft" | "Verified" | "Missing";
  note: string;
  requiredFor: string;
}

export interface Referral {
  id: string;
  referrerName: string;
  relation: string;
  mobileMasked?: string | null;
  panMasked?: string | null;
  upiMasked?: string | null;
  consentGranted?: boolean;
  leadsSent: number;
  closedDeals: number;
  rewardAmount: string;
  rewardStatus: "Paid" | "Due" | "No reward yet";
  paymentReference?: string | null;
  settledAt?: string | null;
}

export interface CallLog {
  id: string;
  callerNumber: string;
  callerName?: string;
  time: string;
  duration: string;
  status: "Missed" | "Answered";
  autoAction: string;
  summary?: string;
  aiAnalyzed: boolean;
}


