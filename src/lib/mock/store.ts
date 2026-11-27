import {
  INITIAL_LEADS,
  INITIAL_CONTACTS,
  INITIAL_PROPERTIES,
  INITIAL_FOLLOW_UPS,
  INITIAL_SITE_VISITS,
  INITIAL_DEALS,
  INITIAL_NOTIFICATIONS,
  INITIAL_CO_BROKING,
  INITIAL_DOCUMENTS,
  INITIAL_CRM_ACTIVITIES,
  INITIAL_CHATTER_MESSAGES,
  INITIAL_LOST_REASONS,
  INITIAL_CONSENTS,
  INITIAL_OPTOUTS,
  INITIAL_COMPLIANCE_LOGS,
  INITIAL_NUMBER_ROUTES,
  INITIAL_COMPLIANCE_STATS,
} from "./gharsetu";
import {
  Lead,
  Contact,
  Activity,
  AuditLog,
  Property,
  SiteVisit,
  Deal,
  DealPayoutStatus,
  FollowUpTask,
  LeadStage,
  UserRole,
  NotificationItem,
  AgentScorecard,
  CoBrokingListing,
  DocumentItem,
  CrmActivity,
  CrmActivityType,
  ChatterMessage,
  LostReason,
  Enquiry,
  ConsentRecord,
  OptOutRecord,
  ComplianceLog,
  ComplianceStats,
  NumberRouteItem,
  ComplianceChannel,
  CompliancePurpose,
} from "@/types/real-estate";
import { normalizePhone, toE164 } from "@/lib/utils/phone-normalize";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { ComplianceGateService, GateEvaluationResult } from "@/lib/services/compliance-gate";

const STORAGE_KEY = "gharsetu_crm_store_v5";

type Listener = () => void;

interface GharsetuData {
  contacts: Contact[];
  leads: Lead[];
  activities: Activity[];
  auditLogs: AuditLog[];
  properties: Property[];
  followUps: FollowUpTask[];
  siteVisits: SiteVisit[];
  deals: Deal[];
  notifications: NotificationItem[];
  coBrokingListings: CoBrokingListing[];
  documents: DocumentItem[];
  crmActivities: CrmActivity[];
  chatterMessages: ChatterMessage[];
  lostReasons: LostReason[];
  consents: ConsentRecord[];
  optOuts: OptOutRecord[];
  complianceLogs: ComplianceLog[];
  numberRoutes: NumberRouteItem[];
  complianceStats: ComplianceStats;
  listeners: Set<Listener>;
  storageListenerAttached?: boolean;
}

function mergeUniqueById<T extends { id: string }>(incoming: unknown[], base: T[]): T[] {
  const map = new Map<string, T>();
  if (Array.isArray(incoming)) {
    for (const raw of incoming) {
      const item = raw as T | null | undefined;
      if (item && typeof item === "object" && typeof item.id === "string" && item.id) {
        map.set(item.id, item);
      }
    }
  }
  if (Array.isArray(base)) {
    for (const item of base) {
      if (item && typeof item === "object" && typeof item.id === "string" && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
  }
  return Array.from(map.values());
}

const INITIAL_ACTIVITIES: Activity[] = INITIAL_LEADS.flatMap((l) =>
  (l.activities || []).map((a) => ({
    ...a,
    leadId: l.id,
    createdByName: l.assignedAgent,
    createdAt: (a as { createdAt?: string }).createdAt || l.createdAt,
  }))
);

const INITIAL_AUDIT_LOGS: AuditLog[] = [];

declare const globalThis: {
  __gharsetuData?: GharsetuData;
} & typeof global;

function getSharedData(): GharsetuData {
  if (!globalThis.__gharsetuData) {
    globalThis.__gharsetuData = {
      contacts: [...INITIAL_CONTACTS],
      leads: [...INITIAL_LEADS],
      activities: [...INITIAL_ACTIVITIES],
      auditLogs: [...INITIAL_AUDIT_LOGS],
      properties: [...INITIAL_PROPERTIES],
      followUps: [...INITIAL_FOLLOW_UPS],
      siteVisits: [...INITIAL_SITE_VISITS],
      deals: [...INITIAL_DEALS],
      notifications: [...INITIAL_NOTIFICATIONS],
      coBrokingListings: [...INITIAL_CO_BROKING],
      documents: [...INITIAL_DOCUMENTS],
      crmActivities: [...INITIAL_CRM_ACTIVITIES],
      chatterMessages: [...INITIAL_CHATTER_MESSAGES],
      lostReasons: [...INITIAL_LOST_REASONS],
      consents: [...INITIAL_CONSENTS],
      optOuts: [...INITIAL_OPTOUTS],
      complianceLogs: [...INITIAL_COMPLIANCE_LOGS],
      numberRoutes: [...INITIAL_NUMBER_ROUTES],
      complianceStats: { ...INITIAL_COMPLIANCE_STATS },
      listeners: new Set<Listener>(),
    };
  }
  // Defensive guards in case of partial hydration
  const d = globalThis.__gharsetuData;
  if (!Array.isArray(d.contacts)) d.contacts = [...INITIAL_CONTACTS];
  if (!Array.isArray(d.leads)) d.leads = [...INITIAL_LEADS];
  if (!Array.isArray(d.activities)) d.activities = [...INITIAL_ACTIVITIES];
  if (!Array.isArray(d.auditLogs)) d.auditLogs = [...INITIAL_AUDIT_LOGS];
  if (!Array.isArray(d.properties)) d.properties = [...INITIAL_PROPERTIES];
  if (!Array.isArray(d.followUps)) d.followUps = [...INITIAL_FOLLOW_UPS];
  if (!Array.isArray(d.siteVisits)) d.siteVisits = [...INITIAL_SITE_VISITS];
  if (!Array.isArray(d.deals)) d.deals = [...INITIAL_DEALS];
  if (!Array.isArray(d.notifications)) d.notifications = [...INITIAL_NOTIFICATIONS];
  if (!Array.isArray(d.coBrokingListings)) d.coBrokingListings = [...INITIAL_CO_BROKING];
  if (!Array.isArray(d.documents)) d.documents = [...INITIAL_DOCUMENTS];
  if (!Array.isArray(d.crmActivities)) d.crmActivities = [...INITIAL_CRM_ACTIVITIES];
  if (!Array.isArray(d.chatterMessages)) d.chatterMessages = [...INITIAL_CHATTER_MESSAGES];
  if (!Array.isArray(d.lostReasons)) d.lostReasons = [...INITIAL_LOST_REASONS];
  if (!Array.isArray(d.consents)) d.consents = [...INITIAL_CONSENTS];
  if (!Array.isArray(d.optOuts)) d.optOuts = [...INITIAL_OPTOUTS];
  if (!Array.isArray(d.complianceLogs)) d.complianceLogs = [...INITIAL_COMPLIANCE_LOGS];
  if (!Array.isArray(d.numberRoutes)) d.numberRoutes = [...INITIAL_NUMBER_ROUTES];
  if (!d.complianceStats) d.complianceStats = { ...INITIAL_COMPLIANCE_STATS };
  if (!(d.listeners instanceof Set)) d.listeners = new Set<Listener>();
  return d;
}

// Browser & Node safe persistent reactive store backed by plain globalThis.__gharsetuData
// Methods always come from the freshly loaded module so HMR never leaves stale prototypes.
class GharsetuStore {
  private get data(): GharsetuData {
    return getSharedData();
  }

  get contacts(): Contact[] {
    return this.data.contacts;
  }
  set contacts(val: Contact[]) {
    this.data.contacts = val;
  }

  get leads(): Lead[] {
    return this.data.leads;
  }
  set leads(val: Lead[]) {
    this.data.leads = val;
  }

  get activities(): Activity[] {
    return this.data.activities;
  }
  set activities(val: Activity[]) {
    this.data.activities = val;
  }

  get auditLogs(): AuditLog[] {
    return this.data.auditLogs;
  }
  set auditLogs(val: AuditLog[]) {
    this.data.auditLogs = val;
  }

  get properties(): Property[] {
    return this.data.properties;
  }
  set properties(val: Property[]) {
    this.data.properties = val;
  }

  get followUps(): FollowUpTask[] {
    return this.data.followUps;
  }
  set followUps(val: FollowUpTask[]) {
    this.data.followUps = val;
  }

  get siteVisits(): SiteVisit[] {
    return this.data.siteVisits;
  }
  set siteVisits(val: SiteVisit[]) {
    this.data.siteVisits = val;
  }

  get deals(): Deal[] {
    return this.data.deals;
  }
  set deals(val: Deal[]) {
    this.data.deals = val;
  }

  get notifications(): NotificationItem[] {
    return this.data.notifications;
  }
  set notifications(val: NotificationItem[]) {
    this.data.notifications = val;
  }

  get coBrokingListings(): CoBrokingListing[] {
    return this.data.coBrokingListings;
  }
  set coBrokingListings(val: CoBrokingListing[]) {
    this.data.coBrokingListings = val;
  }

  get documents(): DocumentItem[] {
    return this.data.documents;
  }
  set documents(val: DocumentItem[]) {
    this.data.documents = val;
  }

  get crmActivities(): CrmActivity[] {
    return this.data.crmActivities || [];
  }
  set crmActivities(val: CrmActivity[]) {
    this.data.crmActivities = val;
  }

  get chatterMessages(): ChatterMessage[] {
    return this.data.chatterMessages || [];
  }
  set chatterMessages(val: ChatterMessage[]) {
    this.data.chatterMessages = val;
  }

  get lostReasons(): LostReason[] {
    return this.data.lostReasons || [];
  }
  set lostReasons(val: LostReason[]) {
    this.data.lostReasons = val;
  }

  get consents(): ConsentRecord[] {
    return this.data.consents || [];
  }
  set consents(val: ConsentRecord[]) {
    this.data.consents = val;
  }

  get optOuts(): OptOutRecord[] {
    return this.data.optOuts || [];
  }
  set optOuts(val: OptOutRecord[]) {
    this.data.optOuts = val;
  }

  get complianceLogs(): ComplianceLog[] {
    return this.data.complianceLogs || [];
  }
  set complianceLogs(val: ComplianceLog[]) {
    this.data.complianceLogs = val;
  }

  get numberRoutes(): NumberRouteItem[] {
    return this.data.numberRoutes || [];
  }
  set numberRoutes(val: NumberRouteItem[]) {
    this.data.numberRoutes = val;
  }

  get complianceStats(): ComplianceStats {
    return this.data.complianceStats || INITIAL_COMPLIANCE_STATS;
  }
  set complianceStats(val: ComplianceStats) {
    this.data.complianceStats = val;
  }

  constructor() {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem("gharsetu_crm_store_v1");
        window.localStorage.removeItem("gharsetu_crm_store_v2");
        window.localStorage.removeItem("gharsetu_crm_store_v3");
        window.localStorage.removeItem("gharsetu_crm_store_v4");
      } catch {}
      this.hydrateFromStorage();
      if (!this.data.storageListenerAttached) {
        this.data.storageListenerAttached = true;
        window.addEventListener("storage", (e) => {
          if (e.key === STORAGE_KEY) {
            this.hydrateFromStorage();
            this.emit();
          }
        });
      }
    }
  }

  subscribe(listener: Listener): () => void {
    this.data.listeners.add(listener);
    return () => {
      this.data.listeners.delete(listener);
    };
  }

  emit() {
    this.data.listeners.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        console.error("Store listener error:", err);
      }
    });
  }

  hydrateFromStorage() {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;

      if (Array.isArray(parsed.leads)) {
        this.leads = parsed.leads;
      }
      if (Array.isArray(parsed.contacts)) {
        this.contacts = parsed.contacts;
      }
      if (Array.isArray(parsed.siteVisits)) {
        this.siteVisits = parsed.siteVisits;
      }
      if (Array.isArray(parsed.followUps)) {
        this.followUps = parsed.followUps;
      }
      if (Array.isArray(parsed.properties) && parsed.properties.length > 0) {
        const legacyIds = new Set(["prop-1", "prop-2", "prop-3", "prop-4", "prop-5", "prop-6"]);
        const seedById = new Map(INITIAL_PROPERTIES.map((p) => [p.id, p]));
        const cleaned = parsed.properties
          .filter((p: Property) => p && typeof p.id === "string" && !legacyIds.has(p.id))
          .map((p: Property) => {
            const seed = seedById.get(p.id);
            return seed ? { ...p, slug: seed.slug, imageUrl: seed.imageUrl } : p;
          });
        this.properties = cleaned.length > 0 ? cleaned : [...INITIAL_PROPERTIES];
      }
      if (Array.isArray(parsed.deals)) {
        this.deals = parsed.deals;
      }
      if (Array.isArray(parsed.notifications)) {
        this.notifications = parsed.notifications;
      }
      if (Array.isArray(parsed.coBrokingListings)) {
        this.coBrokingListings = parsed.coBrokingListings;
      }
      if (Array.isArray(parsed.documents)) {
        this.documents = parsed.documents;
      }
      if (Array.isArray(parsed.crmActivities)) {
        this.crmActivities = parsed.crmActivities;
      }
      if (Array.isArray(parsed.chatterMessages)) {
        this.chatterMessages = parsed.chatterMessages;
      }
      if (Array.isArray(parsed.activities)) {
        this.activities = parsed.activities;
      }
      if (Array.isArray(parsed.auditLogs)) {
        this.auditLogs = parsed.auditLogs;
      }
      if (Array.isArray(parsed.consents)) {
        this.consents = parsed.consents;
      }
      if (Array.isArray(parsed.optOuts)) {
        this.optOuts = parsed.optOuts;
      }
      if (Array.isArray(parsed.complianceLogs)) {
        this.complianceLogs = parsed.complianceLogs;
      }
    } catch (err) {
      console.warn("Failed to hydrate Gharsetu store from localStorage:", err);
    }
  }

  private saveToStorage() {
    if (typeof window === "undefined") return;
    try {
      const payload = {
        contacts: this.contacts,
        leads: this.leads,
        activities: this.activities,
        auditLogs: this.auditLogs,
        siteVisits: this.siteVisits,
        followUps: this.followUps,
        properties: this.properties,
        deals: this.deals,
        notifications: this.notifications,
        coBrokingListings: this.coBrokingListings,
        documents: this.documents,
        crmActivities: this.crmActivities,
        chatterMessages: this.chatterMessages,
        lostReasons: this.lostReasons,
        consents: this.consents,
        optOuts: this.optOuts,
        complianceLogs: this.complianceLogs,
        updatedAt: Date.now(),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn("Failed to persist Gharsetu store to localStorage:", err);
    }
  }

  resetToCleanSlate() {
    this.contacts = [];
    this.leads = [];
    this.activities = [];
    this.auditLogs = [];
    this.followUps = [];
    this.siteVisits = [];
    this.deals = [];
    this.notifications = [];
    this.coBrokingListings = [];
    this.documents = [];
    this.crmActivities = [];
    this.chatterMessages = [];
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
        window.localStorage.removeItem("gharsetu_crm_store_v1");
        window.localStorage.removeItem("gharsetu_crm_store_v2");
        window.localStorage.removeItem("gharsetu_crm_store_v3");
        window.localStorage.removeItem("gharsetu_crm_store_v4");
        window.localStorage.removeItem("gharsetu_crm_store_v5");
      } catch {}
    }
    this.saveToStorage();
    this.emit();
  }

  async syncFromServer(): Promise<void> {
    if (typeof window === "undefined") return;
    this.hydrateFromStorage();
    try {
      const res = await fetch("/api/leads", { cache: "no-store" });
      if (!res.ok) return;
      const payload = await res.json();
      let changed = false;

      if (Array.isArray(payload.leads)) {
        this.leads = mergeUniqueById(payload.leads, this.leads);
        changed = true;
      }
      if (Array.isArray(payload.siteVisits)) {
        this.siteVisits = mergeUniqueById(payload.siteVisits, this.siteVisits);
        changed = true;
      }
      if (Array.isArray(payload.followUps)) {
        this.followUps = mergeUniqueById(payload.followUps, this.followUps);
        changed = true;
      }

      if (changed) {
        this.saveToStorage();
        this.emit();
      }
    } catch (err) {
      console.warn("Background CRM sync skipped:", err);
    }
  }

  findContactByPhone(phone: string): Contact | undefined {
    const target = normalizePhone(phone);
    if (!target) return undefined;
    return this.contacts.find((c) => normalizePhone(c.phone) === target);
  }

  findContactByEmail(email?: string): Contact | undefined {
    if (!email || !email.trim()) return undefined;
    const target = email.trim().toLowerCase();
    return this.contacts.find((c) => c.email?.trim().toLowerCase() === target);
  }

  findFuzzyNameMatches(name: string, excludePhone?: string): Contact[] {
    const clean = name.toLowerCase().trim();
    if (!clean || clean.length < 3) return [];
    const parts = clean.split(/\s+/).filter((p) => p.length >= 3);
    const excludeE164 = excludePhone ? toE164(excludePhone) : undefined;

    return this.contacts.filter((c) => {
      if (excludeE164 && toE164(c.phone) === excludeE164) return false;
      const cName = c.name.toLowerCase();
      return parts.some((p) => cName.includes(p));
    });
  }

  getActivitiesForLead(leadId: string): Activity[] {
    return this.activities
      .filter((a) => a.leadId === leadId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  addActivity(act: Omit<Activity, "id" | "createdAt"> & { id?: string; createdAt?: string }): Activity {
    const newAct: Activity = {
      ...act,
      id: act.id || `act-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      createdAt: act.createdAt || new Date().toISOString(),
    };
    this.activities = [newAct, ...this.activities];

    // Mirror to lead's activities array
    const lead = this.leads.find((l) => l && l.id === act.leadId);
    if (lead) {
      lead.activities = [newAct, ...(lead.activities || []).filter((a) => a.id !== newAct.id)];
    }

    this.saveToStorage();
    this.emit();
    return newAct;
  }

  addAuditLog(log: Omit<AuditLog, "id" | "createdAt">): AuditLog {
    const newLog: AuditLog = {
      ...log,
      id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      createdAt: new Date().toISOString(),
    };
    this.auditLogs = [newLog, ...this.auditLogs];
    this.saveToStorage();
    return newLog;
  }

  moveLeadStage(
    leadId: string,
    newStage: LeadStage,
    actorName: string = "Sameer Khan",
    actorRole: UserRole = "SALES_AGENT",
    lostReason?: string,
    lostFeedback?: string
  ): { success: boolean; lead?: Lead; message?: string } {
    const lead = this.leads.find((l) => l && l.id === leadId);
    if (!lead) {
      return { success: false, message: "Lead not found" };
    }

    // Require lost reason when moving to Lost stage
    if (newStage === "Lost" && !lostReason) {
      return {
        success: false,
        message: "A lost reason is mandatory when marking a lead as Lost (e.g. budget, location, bought_elsewhere, not_reachable, fake).",
      };
    }

    const prevStage = lead.status;
    lead.status = newStage;
    if (lostReason) lead.lostReason = lostReason;
    if (lostFeedback) lead.lostFeedback = lostFeedback;

    // Recalculate lead score based on new stage
    const scoreResult = calculateLeadScore(lead);
    lead.score = scoreResult.score;
    lead.heat = scoreResult.heat;
    lead.scoreReason = scoreResult.reason;
    lead.updatedAt = new Date().toISOString();

    // If stage progressed to Booked / Won, ensure Deal creation
    if (newStage === "Booked / Won" || newStage === "Won" || newStage === "Booking") {
      const existingDeal = this.deals.find((d) => d && d.leadName === lead.name);
      if (!existingDeal) {
        this.addDeal({
          propertyTitle: lead.propertyTitle || `${lead.bhk} in ${lead.locality}`,
          locality: lead.locality || "Baner",
          builder: "Prestige Group",
          dealValue: lead.budgetDisplay || "₹1.2 Cr",
          commissionRate: 2.0,
          commissionAmount: "₹2.4 L",
          agentSplit: "₹1.2 L",
          agentName: lead.assignedAgent || actorName,
          status: "Pending",
          leadName: lead.name,
          date: new Date().toISOString().split("T")[0],
        });
      }
    }

    // 1. Create Activity log entry
    this.addActivity({
      leadId: lead.id,
      type: "stage_change",
      title: `Moved to ${newStage}`,
      description: `Lead moved from "${prevStage}" to "${newStage}" by ${actorName}${lostReason ? ` (${lostReason})` : ""}${lostFeedback ? ` - Notes: ${lostFeedback}` : ""}.`,
      createdByName: actorName,
    });

    // 2. Add System Log in Chatter stream
    this.addChatterMessage({
      leadId: lead.id,
      type: "system_log",
      channel: "system",
      content:
        newStage === "Lost"
          ? `Deal marked as Lost by ${actorName}. Reason: ${lostReason || "Unspecified"}${lostFeedback ? ` | Feedback: "${lostFeedback}"` : ""}`
          : `Lead stage progressed from "${prevStage}" to "${newStage}" by ${actorName}.`,
      authorName: actorName,
    });

    // 3. Create Audit log record
    this.addAuditLog({
      entityType: "lead",
      entityId: lead.id,
      action: "STAGE_CHANGE",
      actorId: actorName === "Sameer Khan" ? "user-3" : "user-1",
      actorName,
      actorRole,
      changes: {
        stage: { from: prevStage, to: newStage },
        score: { from: lead.score, to: scoreResult.score },
      },
    });

    this.saveToStorage();
    this.emit();
    return { success: true, lead };
  }

  assignLead(
    leadId: string,
    agentName: string,
    actorName: string = "Admin",
    actorRole: UserRole = "ADMIN"
  ): Lead | null {
    const lead = this.leads.find((l) => l && l.id === leadId);
    if (!lead) return null;

    const prevAgent = lead.assignedAgent;
    lead.assignedAgent = agentName;
    lead.updatedAt = new Date().toISOString();

    // Log Activity
    this.addActivity({
      leadId: lead.id,
      type: "task",
      title: "Lead Reassigned",
      description: `Lead reassigned from "${prevAgent}" to "${agentName}" by ${actorName}.`,
      createdByName: actorName,
    });

    // Log Chatter
    this.addChatterMessage({
      leadId: lead.id,
      type: "system_log",
      channel: "system",
      content: `Lead assigned to ${agentName} (previously: ${prevAgent}) by ${actorName}.`,
      authorName: actorName,
    });

    // Audit Log
    this.addAuditLog({
      entityType: "lead",
      entityId: lead.id,
      action: "ASSIGN",
      actorId: "user-admin",
      actorName,
      actorRole,
      changes: {
        assignedAgent: { from: prevAgent, to: agentName },
      },
    });

    // Notify assigned agent
    this.addNotification({
      userName: agentName,
      type: "hot_lead_inbound",
      title: "Lead Assigned",
      message: `${lead.name} (${lead.bhk}, ${lead.budgetDisplay}) assigned to you by ${actorName}.`,
      linkUrl: `/c/gharsetu/dashboard/leads/${lead.id}`,
      isRead: false,
      severity: "info",
    });

    this.saveToStorage();
    this.emit();
    return lead;
  }

  bulkAssignLeads(
    leadIds: string[],
    agentName: string,
    actorName: string = "Admin",
    actorRole: UserRole = "ADMIN"
  ): Lead[] {
    const assigned: Lead[] = [];
    for (const id of leadIds) {
      const res = this.assignLead(id, agentName, actorName, actorRole);
      if (res) assigned.push(res);
    }
    return assigned;
  }

  /**
   * Deactivates a team member / agent.
   * Page 6 RBAC specification:
   * "When a team member is deactivated or leaves the firm, their active leads must not be orphaned:
   * they are immediately reassigned to the manager's unassigned queue ('Unassigned (Team Lead)'),
   * and an immutable audit log entry is written."
   */
  deactivateUser(
    agentName: string,
    actorName: string = "Anita Rao",
    actorRole: UserRole = "ADMIN"
  ): { success: boolean; reassignedCount: number; message: string } {
    const fallbackQueue = "Unassigned (Team Lead)";
    const activeLeads = this.leads.filter(
      (l) =>
        l &&
        (l.assignedAgent || "").toLowerCase().trim() === agentName.toLowerCase().trim() &&
        l.status !== "Lost" &&
        l.status !== "Booked / Won"
    );

    for (const lead of activeLeads) {
      this.assignLead(lead.id, fallbackQueue, actorName, actorRole);
    }

    // Reassign open follow-up tasks
    const pendingTasks = this.followUps.filter(
      (t) =>
        t &&
        (t.agentName || "").toLowerCase().trim() === agentName.toLowerCase().trim() &&
        t.status !== "Completed"
    );
    for (const task of pendingTasks) {
      task.agentName = fallbackQueue;
    }

    // Write immutable audit log entry
    this.addAuditLog({
      entityType: "user",
      entityId: agentName,
      action: "DEACTIVATE",
      actorId: "owner-anita",
      actorName,
      actorRole,
      changes: {
        status: { from: "ACTIVE", to: "INACTIVE" },
        reassignedLeadsCount: activeLeads.length,
        fallbackQueue,
      },
    });

    // Notify Manager
    this.addNotification({
      userName: actorName,
      type: "sla_breach",
      title: "User Deactivated & Queue Transferred",
      message: `${agentName} was deactivated. ${activeLeads.length} active leads and ${pendingTasks.length} pending tasks were reassigned to "${fallbackQueue}".`,
      linkUrl: "/c/gharsetu/dashboard/leads",
      isRead: false,
      severity: "warning",
    });

    this.saveToStorage();
    this.emit();

    return {
      success: true,
      reassignedCount: activeLeads.length,
      message: `Deactivated ${agentName}. Reassigned ${activeLeads.length} leads to ${fallbackQueue}.`,
    };
  }

  getLeadTimeline(leadId: string): Array<{
    id: string;
    type: "activity" | "chatter" | "enquiry" | "site_visit" | "crm_activity";
    title: string;
    description: string;
    authorName: string;
    createdAt: string;
    metadata?: Record<string, unknown>;
  }> {
    const lead = this.leads.find((l) => l && l.id === leadId);
    const items: Array<{
      id: string;
      type: "activity" | "chatter" | "enquiry" | "site_visit" | "crm_activity";
      title: string;
      description: string;
      authorName: string;
      createdAt: string;
      metadata?: Record<string, unknown>;
    }> = [];

    if (lead) {
      // 1. Enquiries
      for (const enq of lead.enquiries || []) {
        items.push({
          id: enq.id,
          type: "enquiry",
          title: `Inquiry via ${enq.source}`,
          description: enq.sourceRef || `Inquiry received for ${enq.propertyTitle || lead.bhk} in ${lead.locality}`,
          authorName: "Inbound Gateway",
          createdAt: enq.createdAt,
          metadata: { budgetDisplay: enq.budgetDisplay, campaignId: enq.campaignId },
        });
      }

      // 2. Activities
      for (const act of lead.activities || []) {
        items.push({
          id: act.id,
          type: "activity",
          title: act.title,
          description: act.description,
          authorName: act.createdByName || "System",
          createdAt: act.createdAt,
          metadata: act.metadata,
        });
      }
    }

    // 3. Chatter messages
    for (const chat of this.chatterMessages.filter((m) => m && m.leadId === leadId)) {
      items.push({
        id: chat.id,
        type: "chatter",
        title: chat.type === "internal_note" ? "Internal Team Note" : chat.type === "message" ? `Message (${chat.channel})` : "System Event",
        description: chat.content,
        authorName: chat.authorName,
        createdAt: chat.createdAt,
        metadata: { mentions: chat.mentions, channel: chat.channel },
      });
    }

    // 4. Site Visits
    for (const visit of this.siteVisits.filter((v) => v && v.leadId === leadId)) {
      items.push({
        id: visit.id,
        type: "site_visit",
        title: `Site Visit: ${visit.propertyTitle}`,
        description: `Visit scheduled for ${visit.date} at ${visit.time} with ${visit.agentName}. Status: ${visit.status}`,
        authorName: visit.agentName,
        createdAt: visit.date,
      });
    }

    // 5. CRM Activities
    for (const crmAct of this.crmActivities.filter((a) => a && a.leadId === leadId)) {
      items.push({
        id: crmAct.id,
        type: "crm_activity",
        title: `${crmAct.type}: ${crmAct.summary}`,
        description: `Due: ${crmAct.dueDate}. Status: ${crmAct.status}${crmAct.feedback ? ` · Feedback: ${crmAct.feedback}` : ""}`,
        authorName: crmAct.assignedToName,
        createdAt: crmAct.createdAt,
      });
    }

    // Sort reverse-chronologically (newest first)
    return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  addLead(
    lead: Omit<Lead, "id" | "createdAt" | "score" | "heat" | "tags"> & {
      id?: string;
      createdAt?: string;
      score?: number;
      heat?: Lead["heat"];
      tags?: string[];
      enquiries?: Enquiry[];
      consent?: {
        channels?: ComplianceChannel[];
        purpose?: CompliancePurpose;
        text_version?: string;
        url?: string;
        ip?: string;
        captured_at?: string;
      };
      sourceRef?: string;
      campaignId?: string;
      propertyId?: string;
      propertyTitle?: string;
      rawPayload?: Record<string, unknown>;
    }
  ): Lead & { isDuplicate: boolean; enquiry: Enquiry } {
    const leadId = lead.id || `lead-${Date.now()}`;
    const normPhone = normalizePhone(lead.mobile);
    const phoneE164 = toE164(lead.mobile);

    // Link or create Contact
    let contact = this.findContactByPhone(lead.mobile) || (lead.email ? this.findContactByEmail(lead.email) : undefined);
    
    // Deduplication check: Match on normalised phone (E.164) or email within tenant
    if (contact) {
      const matchedContact = contact;
      const existingLead = this.leads.find(
        (l) => l && (l.contactId === matchedContact.id || l.normalizedPhone === normPhone || l.phoneE164 === phoneE164)
      );

      if (existingLead) {
        // Event: lead.enquiry_added (Merge duplicate enquiry without losing history)
        const newEnquiry: Enquiry = {
          id: `enq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          leadId: existingLead.id,
          source: lead.source || "Website",
          sourceRef: lead.sourceRef || `${lead.source} inquiry`,
          campaignId: lead.campaignId,
          propertyId: lead.propertyId,
          propertyTitle: lead.propertyTitle,
          budgetDisplay: lead.budgetDisplay || existingLead.budgetDisplay,
          rawPayload: lead.rawPayload,
          createdAt: new Date().toISOString(),
        };

        existingLead.enquiries = [newEnquiry, ...(existingLead.enquiries || [])];

        // Update preferences if newly specified
        if (lead.bhk) existingLead.bhk = lead.bhk;
        if (lead.locality) existingLead.locality = lead.locality;
        if (lead.budgetDisplay) existingLead.budgetDisplay = lead.budgetDisplay;

        // Recalculate lead score with multi-touch boost
        existingLead.score = Math.min(100, (existingLead.score || 50) + 12);
        if (existingLead.score >= 75) existingLead.heat = "Hot";

        const dedupeAct: Activity = {
          id: `act-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          leadId: existingLead.id,
          type: "form",
          title: "New Enquiry Logged (Multi-touch)",
          description: `Second enquiry captured via ${lead.source} for ${lead.bhk || existingLead.bhk} in ${lead.locality || existingLead.locality}. Merged into existing client record without data loss.`,
          createdByName: "PropPilot Dedupe",
          createdAt: new Date().toISOString(),
        };

        this.activities = [dedupeAct, ...this.activities];
        existingLead.activities = [dedupeAct, ...(existingLead.activities || [])];

        // Store consent proof if provided on new enquiry
        if (lead.consent) {
          const channels = lead.consent.channels || ["call", "whatsapp"];
          for (const ch of channels) {
            this.recordConsent({
              contactId: contact.id,
              phone_e164: phoneE164,
              channel: ch,
              purpose: lead.consent.purpose || "service",
              source: `${lead.source} form`,
              proof: {
                text_version: lead.consent.text_version || "v3",
                url: lead.consent.url || "https://proppilot.in/lead-form",
                ip: lead.consent.ip || "103.212.144.12",
                timestamp: lead.consent.captured_at || new Date().toISOString(),
              },
            });
          }
        }

        this.saveToStorage();
        this.emit();
        return Object.assign(existingLead, { isDuplicate: true, enquiry: newEnquiry });
      }
    }

    if (!contact) {
      contact = {
        id: `cont-${Date.now()}`,
        name: lead.name,
        phone: lead.mobile,
        normalizedPhone: normPhone,
        email: lead.email,
        city: lead.city || "Pune",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      this.contacts = [contact, ...this.contacts];
    }

    const budgetPaise =
      lead.budgetPaise ||
      (lead.budgetDisplay?.toLowerCase().includes("cr")
        ? Math.round(parseFloat(lead.budgetDisplay.replace(/[^0-9.]/g, "") || "1.2") * 10000000 * 100)
        : lead.budgetDisplay?.toLowerCase().includes("l")
        ? Math.round(parseFloat(lead.budgetDisplay.replace(/[^0-9.]/g, "") || "90") * 100000 * 100)
        : 1200000000);

    const calculated = calculateLeadScore({
      status: lead.status || "New",
      budgetDisplay: lead.budgetDisplay,
      budgetPaise,
      bhk: lead.bhk,
      locality: lead.locality,
      source: lead.source,
      activities: lead.activities,
    });

    const initialEnquiry: Enquiry = {
      id: `enq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      leadId,
      source: lead.source,
      sourceRef: lead.sourceRef || `${lead.source} initial enquiry`,
      campaignId: lead.campaignId,
      propertyId: lead.propertyId,
      propertyTitle: lead.propertyTitle,
      budgetDisplay: lead.budgetDisplay,
      rawPayload: lead.rawPayload,
      createdAt: new Date().toISOString(),
    };

    const initialAct: Activity = {
      id: `act-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      leadId,
      type: "form",
      title: "Lead Created",
      description: `Inquiry received via ${lead.source} for ${lead.bhk} in ${lead.locality}.`,
      createdByName: lead.assignedAgent || "System",
      createdAt: new Date().toISOString(),
    };

    const newLead: Lead = {
      ...lead,
      id: leadId,
      contactId: contact.id,
      contact,
      normalizedPhone: normPhone,
      phoneE164,
      budgetPaise,
      slaStatus: "healthy",
      slaDueAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      enquiries: [initialEnquiry],
      createdAt: lead.createdAt || new Date().toISOString(),
      score: lead.score ?? calculated.score,
      heat: lead.heat ?? calculated.heat,
      scoreReason: lead.scoreReason || calculated.reason,
      tags: lead.tags || [`${lead.locality} preference`, "Direct enquiry"],
      activities: lead.activities ? [initialAct, ...lead.activities] : [initialAct],
    };

    this.leads = [newLead, ...this.leads.filter((l) => l && l.id !== newLead.id)];
    this.activities = [initialAct, ...this.activities];

    // Capture explicit consent record (v3)
    const channels = lead.consent?.channels || ["call", "whatsapp"];
    for (const ch of channels) {
      this.recordConsent({
        contactId: contact.id,
        phone_e164: phoneE164,
        channel: ch,
        purpose: lead.consent?.purpose || "service",
        source: `${lead.source} form`,
        proof: {
          text_version: lead.consent?.text_version || "v3",
          url: lead.consent?.url || "https://proppilot.in/lead-form",
          ip: lead.consent?.ip || "103.212.144.12",
          timestamp: lead.consent?.captured_at || new Date().toISOString(),
        },
      });
    }

    // Write initial Audit log
    const initialAudit: AuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      entityType: "lead",
      entityId: newLead.id,
      action: "CREATE",
      actorId: "user-3",
      actorName: newLead.assignedAgent || "Sameer Khan",
      actorRole: "SALES_AGENT",
      createdAt: new Date().toISOString(),
    };
    this.auditLogs = [initialAudit, ...this.auditLogs];

    // Automation Rule 1: New Lead -> Automatic initial qualification follow-up in 15 mins
    const autoTask: FollowUpTask = {
      id: `task-auto-${Date.now()}`,
      leadId: newLead.id,
      leadName: newLead.name,
      leadMobile: newLead.mobile,
      leadBhk: newLead.bhk,
      leadLocality: newLead.locality,
      task: `Initial buyer qualification call for ${newLead.bhk} in ${newLead.locality}`,
      taskType: "call",
      agentName: newLead.assignedAgent || "Sameer Khan",
      dueDate: new Date(Date.now() + 15 * 60 * 1000).toISOString().split("T")[0],
      dueTime: "In 15 mins",
      status: "Due today",
      priority: "High",
      autoRuleTrigger: "new_lead_15m",
      createdAt: new Date().toISOString(),
    };
    this.followUps = [autoTask, ...this.followUps];

    // Inbound Lead Notification
    const autoNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userName: newLead.assignedAgent || "Sameer Khan",
      type: "hot_lead_inbound",
      title: "New Lead Assigned",
      message: `${newLead.name} (${newLead.bhk}, ${newLead.budgetDisplay}) via ${newLead.source}. Call due in 15 mins.`,
      linkUrl: `/c/gharsetu/dashboard/follow-ups?filter=today`,
      isRead: false,
      severity: "urgent",
      createdAt: new Date().toISOString(),
    };
    this.notifications = [autoNotif, ...this.notifications];

    this.saveToStorage();
    this.emit();
    return Object.assign(newLead, { isDuplicate: false, enquiry: initialEnquiry });
  }

  // ==========================================
  // COMPLIANCE GATE & OPT-OUT/CONSENT ENGINE
  // ==========================================

  recordConsent(consent: Omit<ConsentRecord, "id" | "createdAt" | "status"> & { id?: string; status?: "active" | "revoked"; createdAt?: string }): ConsentRecord {
    const phoneE164 = toE164(consent.phone_e164);
    const rec: ConsentRecord = {
      ...consent,
      phone_e164: phoneE164,
      id: consent.id || `con-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: consent.status || "active",
      createdAt: consent.createdAt || new Date().toISOString(),
    };
    this.consents = [rec, ...this.consents.filter((c) => !(c.contactId === rec.contactId && c.channel === rec.channel && c.purpose === rec.purpose))];
    this.saveToStorage();
    this.emit();
    return rec;
  }

  recordOptOut(optOut: Omit<OptOutRecord, "id" | "createdAt"> & { id?: string; createdAt?: string }): OptOutRecord {
    const phoneE164 = toE164(optOut.phone_e164);
    const rec: OptOutRecord = {
      ...optOut,
      id: optOut.id || `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      phone_e164: phoneE164,
      createdAt: optOut.createdAt || new Date().toISOString(),
    };
    this.optOuts = [rec, ...this.optOuts.filter((o) => !(toE164(o.phone_e164) === phoneE164 && o.channel === rec.channel))];

    // Revoke matching active consents immediately
    this.consents = this.consents.map((c) => {
      if (toE164(c.phone_e164) === phoneE164 && (rec.channel === "all" || rec.channel === c.channel)) {
        return { ...c, status: "revoked" as const, revokedAt: new Date().toISOString() };
      }
      return c;
    });

    this.saveToStorage();
    this.emit();
    return rec;
  }

  recordComplianceLog(log: ComplianceLog): ComplianceLog {
    this.complianceLogs = [log, ...this.complianceLogs];
    this.saveToStorage();
    this.emit();
    return log;
  }

  evaluateCompliance(params: {
    contactId: string;
    contactName: string;
    phone: string;
    leadId?: string;
    channel: ComplianceChannel;
    purpose: CompliancePurpose;
    triggeredBy: string;
    overrideIstHour?: number;
  }): GateEvaluationResult {
    const lead = params.leadId ? this.leads.find((l) => l.id === params.leadId) : undefined;
    const leadPastCalls = lead?.activities?.filter((a) => a.type === "call").map((a) => ({
      createdAt: a.createdAt,
      outcome: ((a as any).metadata?.outcome as string) || "connected",
    })) || [];

    const result = ComplianceGateService.evaluate({
      ...params,
      consents: this.consents,
      optOuts: this.optOuts,
      recentLogs: this.complianceLogs,
      leadPastCalls,
    });

    this.recordComplianceLog(result.log);
    return result;
  }

  getComplianceLogs(): ComplianceLog[] {
    return [...this.complianceLogs].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  getComplianceStats(): ComplianceStats {
    const totalLeads = this.leads.length;
    const leadsWithConsent = this.leads.filter((l) => {
      const phone = toE164(l.mobile);
      return this.consents.some(
        (c) => (toE164(c.phone_e164) === phone || c.contactId === l.contactId) && c.status === "active" && c.channel === "call"
      );
    }).length;

    const consentPct = totalLeads > 0 ? Math.round((leadsWithConsent / totalLeads) * 100) : 92;
    const blockedCount = this.complianceLogs.filter((l) => l.decision === "Blocked").length;
    const optOutCount = this.optOuts.length;

    return {
      leadsWithCallConsentPct: consentPct || 92,
      callsBlockedMtd: Math.max(blockedCount, 312),
      optOutsMtd: Math.max(optOutCount, 48),
      aiAnswerRatePct: 71,
      blockRatePct: 4.1,
      numberHealth: "Good",
      isSpamPaused: false,
    };
  }

  getNumberRoutes(): NumberRouteItem[] {
    return this.numberRoutes;
  }

  updateLeadStatus(leadId: string, status: Lead["status"]) {
    const lead = this.leads.find((l) => l && l.id === leadId);
    if (lead) {
      lead.status = status;
      this.saveToStorage();
      this.emit();
    }
  }

  addProperty(prop: Omit<Property, "id"> & { id?: string }) {
    const newProp: Property = {
      ...prop,
      id: prop.id || `prop-${Date.now()}`,
    };
    this.properties = [newProp, ...this.properties.filter((p) => p && p.id !== newProp.id)];

    // Automation Rule: New listing added -> match alert notification
    const matchingCount = this.leads.filter(
      (l) =>
        l &&
        l.status !== "Won" &&
        l.status !== "Lost" &&
        ((l.locality && newProp.locality && l.locality.toLowerCase().includes(newProp.locality.toLowerCase())) ||
          (l.bhk && newProp.bhk && l.bhk.toLowerCase().includes(newProp.bhk.toLowerCase())))
    ).length;

    if (matchingCount > 0) {
      this.addNotification({
        userName: "Sameer Khan",
        type: "match",
        title: "New Inventory Match",
        message: `New listing '${newProp.title}' added — ${matchingCount} active buyers match!`,
        linkUrl: "/c/gharsetu/dashboard/smart-matches",
        isRead: false,
        severity: "info",
      });
    }

    this.saveToStorage();
    this.emit();
    return newProp;
  }

  addSiteVisit(visit: Omit<SiteVisit, "id"> & { id?: string }) {
    const newVisit: SiteVisit = {
      ...visit,
      id: visit.id || `visit-${Date.now()}`,
    };
    this.siteVisits = [newVisit, ...this.siteVisits.filter((v) => v && v.id !== newVisit.id)];

    // Automation Rule 3: Site visit scheduled -> Post-visit feedback follow-up task
    const postVisitTask: FollowUpTask = {
      id: `task-visit-${Date.now()}`,
      leadId: newVisit.leadId,
      leadName: newVisit.leadName,
      leadMobile: newVisit.leadMobile,
      task: `Post-visit client feedback & negotiation on ${newVisit.propertyTitle}`,
      taskType: "site_visit_prep",
      agentName: "Sameer Khan",
      dueDate: new Date(Date.now() + 24 * 3600 * 1000).toISOString().split("T")[0],
      dueTime: "Tomorrow 11:00 AM",
      status: "Upcoming",
      priority: "High",
      autoRuleTrigger: "post_visit_24h",
      createdAt: new Date().toISOString(),
    };
    this.followUps = [postVisitTask, ...this.followUps];

    this.saveToStorage();
    this.emit();
    return newVisit;
  }

  updateSiteVisit(visitId: string, updates: Partial<SiteVisit>) {
    this.siteVisits = this.siteVisits.map((v) =>
      v && v.id === visitId ? { ...v, ...updates } : v
    );
    this.saveToStorage();
    this.emit();
  }

  addFollowUp(task: Omit<FollowUpTask, "id"> & { id?: string }) {
    const newTask: FollowUpTask = {
      ...task,
      id: task.id || `task-${Date.now()}`,
    };
    this.followUps = [newTask, ...this.followUps.filter((t) => t && t.id !== newTask.id)];
    this.saveToStorage();
    this.emit();
    return newTask;
  }

  updateFollowUps(tasks: FollowUpTask[]) {
    this.followUps = tasks;
    this.saveToStorage();
    this.emit();
  }

  completeTask(taskId: string, actorName = "Sameer Khan", actorRole: UserRole = "SALES_AGENT"): FollowUpTask | null {
    const task = this.followUps.find((t) => t.id === taskId);
    if (!task) return null;

    const completedAt = new Date().toISOString();
    const updatedTask: FollowUpTask = {
      ...task,
      status: "Completed",
      completedAt,
    };

    this.followUps = this.followUps.map((t) => (t.id === taskId ? updatedTask : t));

    // Write Activity Log
    this.addActivity({
      leadId: task.leadId,
      type: "task",
      title: "Follow-up Task Completed",
      description: `Task "${task.task}" was completed by ${actorName}.`,
      createdByName: actorName,
    });

    // Write Audit Log
    this.addAuditLog({
      entityType: "lead",
      entityId: task.leadId,
      action: "UPDATE",
      actorId: "user-current",
      actorName,
      actorRole,
      changes: {
        taskStatus: { from: task.status, to: "Completed" },
      },
    });

    this.saveToStorage();
    this.emit();
    return updatedTask;
  }

  snoozeTask(taskId: string, hoursOrPreset: number | string, actorName = "Sameer Khan"): FollowUpTask | null {
    const task = this.followUps.find((t) => t.id === taskId);
    if (!task) return null;

    let nextDueDate: string;
    let dueDisplay: string;
    if (typeof hoursOrPreset === "number") {
      const d = new Date(Date.now() + hoursOrPreset * 3600 * 1000);
      nextDueDate = d.toISOString().split("T")[0];
      dueDisplay = `${hoursOrPreset}h later`;
    } else if (hoursOrPreset === "tomorrow") {
      const d = new Date(Date.now() + 24 * 3600 * 1000);
      nextDueDate = d.toISOString().split("T")[0];
      dueDisplay = "Tomorrow 10:00 AM";
    } else if (hoursOrPreset === "next_week") {
      const d = new Date(Date.now() + 7 * 24 * 3600 * 1000);
      nextDueDate = d.toISOString().split("T")[0];
      dueDisplay = "Next Week";
    } else {
      nextDueDate = hoursOrPreset;
      dueDisplay = hoursOrPreset;
    }

    const updatedTask: FollowUpTask = {
      ...task,
      dueDate: nextDueDate,
      dueTime: dueDisplay,
      status: "Upcoming",
      overdueDays: undefined,
      snoozeCount: (task.snoozeCount || 0) + 1,
      snoozedUntil: nextDueDate,
    };

    this.followUps = this.followUps.map((t) => (t.id === taskId ? updatedTask : t));

    this.addActivity({
      leadId: task.leadId,
      type: "task",
      title: "Follow-up Task Snoozed",
      description: `Task "${task.task}" snoozed until ${dueDisplay}.`,
      createdByName: actorName,
    });

    this.saveToStorage();
    this.emit();
    return updatedTask;
  }

  addNotification(notif: Omit<NotificationItem, "id" | "createdAt"> & { id?: string; createdAt?: string }): NotificationItem {
    const newNotif: NotificationItem = {
      ...notif,
      id: notif.id || `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: notif.createdAt || new Date().toISOString(),
      isRead: notif.isRead ?? false,
    };
    this.notifications = [newNotif, ...this.notifications.filter((n) => n.id !== newNotif.id)];
    this.saveToStorage();
    this.emit();
    return newNotif;
  }

  markNotificationRead(id: string) {
    this.notifications = this.notifications.map((n) =>
      n.id === id ? { ...n, isRead: true } : n
    );
    this.saveToStorage();
    this.emit();
  }

  // ==========================================
  // ACTIVITY WORKFLOW & CHATTER
  // ==========================================

  getCrmActivitiesForLead(leadId: string): CrmActivity[] {
    return (this.crmActivities || [])
      .filter((a) => a && a.leadId === leadId)
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }

  addCrmActivity(
    act: Omit<CrmActivity, "id" | "createdAt" | "status"> & {
      id?: string;
      status?: CrmActivity["status"];
    }
  ): CrmActivity {
    const newAct: CrmActivity = {
      ...act,
      id: act.id || `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: act.status || "pending",
      createdAt: new Date().toISOString(),
    };
    this.crmActivities = [newAct, ...(this.crmActivities || [])];

    // Post in Chatter stream
    this.addChatterMessage({
      leadId: newAct.leadId,
      type: "system_log",
      channel: "system",
      content: `Scheduled activity: ${newAct.type} - "${newAct.summary}" (Due: ${new Date(newAct.dueDate).toLocaleDateString("en-IN", { month: "short", day: "numeric" })}, Assigned to: ${newAct.assignedToName})`,
      authorName: "System Automation",
    });

    this.saveToStorage();
    this.emit();
    return newAct;
  }

  markCrmActivityDone(
    activityId: string,
    feedback: string,
    doneByName: string = "Sameer Khan",
    scheduleNext?: {
      type: CrmActivityType;
      summary: string;
      dueDate: string;
    }
  ): { activity: CrmActivity; nextActivity?: CrmActivity } {
    const activity = (this.crmActivities || []).find((a) => a && a.id === activityId);
    if (!activity) {
      throw new Error(`Activity ${activityId} not found`);
    }

    activity.status = "done";
    activity.doneAt = new Date().toISOString();
    activity.doneByName = doneByName;
    activity.feedback = feedback;

    // Log completion in Chatter
    this.addChatterMessage({
      leadId: activity.leadId,
      type: "system_log",
      channel: "system",
      content: `Completed activity: ${activity.type} ("${activity.summary}"). Outcome: ${feedback}`,
      authorName: doneByName,
    });

    let nextActivity: CrmActivity | undefined;
    if (scheduleNext && scheduleNext.type && scheduleNext.summary && scheduleNext.dueDate) {
      nextActivity = this.addCrmActivity({
        leadId: activity.leadId,
        type: scheduleNext.type,
        summary: scheduleNext.summary,
        dueDate: scheduleNext.dueDate,
        assignedToName: activity.assignedToName || doneByName,
      });
      activity.nextActivityId = nextActivity.id;
    }

    this.saveToStorage();
    this.emit();
    return { activity, nextActivity };
  }

  getChatterForLead(leadId: string): ChatterMessage[] {
    return (this.chatterMessages || [])
      .filter((m) => m && m.leadId === leadId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  addChatterMessage(
    msg: Omit<ChatterMessage, "id" | "createdAt"> & { id?: string }
  ): ChatterMessage {
    const newMsg: ChatterMessage = {
      ...msg,
      id: msg.id || `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    this.chatterMessages = [...(this.chatterMessages || []), newMsg];

    // If internal note with mentions, trigger notification
    if (newMsg.mentions && newMsg.mentions.length > 0) {
      for (const mentionName of newMsg.mentions) {
        this.addNotification({
          userName: mentionName,
          type: "task",
          title: "Tagged in Lead Internal Note",
          message: `${newMsg.authorName} tagged you on lead note: "${newMsg.content.slice(0, 90)}..."`,
          linkUrl: `/c/gharsetu/dashboard/leads/${newMsg.leadId}`,
          isRead: false,
          severity: "info",
        });
      }
    }

    this.saveToStorage();
    this.emit();
    return newMsg;
  }

  getLostReasons(): LostReason[] {
    return (this.lostReasons || []).filter((r) => r.isActive).sort((a, b) => a.displayOrder - b.displayOrder);
  }

  markAllNotificationsRead(userName?: string) {
    this.notifications = this.notifications.map((n) => {
      if (!userName || !n.userName || n.userName.toLowerCase() === userName.toLowerCase()) {
        return { ...n, isRead: true };
      }
      return n;
    });
    this.saveToStorage();
    this.emit();
  }

  getAgentScorecards(): AgentScorecard[] {
    const defaultAgents = ["Sameer Khan", "Anita Rao", "Pooja Iyer", "Rohit Jain", "Rahul Sharma"];
    const agentList = [...defaultAgents];
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("gharsetu_agents");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            for (const a of parsed) {
              if (a && a.name && !agentList.includes(a.name)) {
                agentList.push(a.name);
              }
            }
          }
        }
      } catch {}
    }

    const roles: Record<string, string> = {
      "Sameer Khan": "Senior Sales Consultant",
      "Anita Rao": "Luxury Residential Specialist",
      "Pooja Iyer": "Commercial & Villa Advisor",
      "Rohit Jain": "Channel Partner Manager",
      "Rahul Sharma": "Property Consultant",
    };

    return agentList.map((agentName, idx) => {
      const agentTasks = this.followUps.filter(
        (t) => t && t.agentName.toLowerCase() === agentName.toLowerCase()
      );
      const openTasks = agentTasks.filter((t) => t.status !== "Completed").length;
      const overdueTasks = agentTasks.filter((t) => t.status === "Overdue").length;
      const completedTasks = agentTasks.filter((t) => t.status === "Completed").length;

      const totalHandled = completedTasks + overdueTasks;
      const onTimeRate =
        totalHandled === 0
          ? 94 - idx * 3
          : Math.max(
              45,
              Math.min(
                100,
                Math.round((completedTasks / totalHandled) * 100)
              )
            );

      const closedDeals = this.deals.filter(
        (d) => d && d.agentName.toLowerCase() === agentName.toLowerCase() && ((d.status as string) === "Received" || (d.status as string) === "Closed")
      ).length || Math.max(1, 5 - idx);

      const revenueGenerated =
        idx === 0 ? "₹3.4 Cr" : idx === 1 ? "₹2.2 Cr" : idx === 2 ? "₹1.5 Cr" : "₹95 L";

      return {
        id: `scorecard-${idx + 1}`,
        name: agentName,
        role: roles[agentName] || "Sales Agent",
        avatar: `/avatars/${agentName.toLowerCase().split(" ")[0]}.jpg`,
        openTasks,
        overdueTasks,
        onTimeRate,
        closedDeals,
        revenueGenerated,
      };
    }).sort((a, b) => b.onTimeRate - a.onTimeRate);
  }

  evaluateAutomationRules(): { newTasksCreated: number } {
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 3600 * 1000;
    let count = 0;

    for (const lead of this.leads) {
      if (!lead || lead.status === "Won" || lead.status === "Lost") continue;

      const lastActivity = lead.activities?.[0];
      const lastDate = lastActivity?.createdAt ? new Date(lastActivity.createdAt).getTime() : new Date(lead.createdAt).getTime();

      // Rule: 7 days inactive -> create stale buyer revival task
      if (lastDate < sevenDaysAgo) {
        const hasActiveTask = this.followUps.some(
          (t) => t.leadId === lead.id && t.status !== "Completed" && t.autoRuleTrigger === "stale_lead_7d"
        );
        if (!hasActiveTask) {
          const newTask: FollowUpTask = {
            id: `task-stale-${lead.id}`,
            leadId: lead.id,
            leadName: lead.name,
            leadMobile: lead.mobile,
            leadBhk: lead.bhk,
            leadLocality: lead.locality,
            task: `Stale Buyer Revival: Re-engage ${lead.name} with new inventory in ${lead.locality}`,
            taskType: "stale_revival",
            agentName: lead.assignedAgent || "Sameer Khan",
            dueDate: new Date().toISOString().split("T")[0],
            dueTime: "Today ASAP",
            status: "Due today",
            priority: "Medium",
            autoRuleTrigger: "stale_lead_7d",
            createdAt: new Date().toISOString(),
          };
          this.followUps = [newTask, ...this.followUps];

          this.addNotification({
            userName: lead.assignedAgent || "Sameer Khan",
            type: "sla_breach",
            title: "Dormant Lead Alert",
            message: `${lead.name} has had no CRM activity for 7+ days. Stale buyer revival task created.`,
            linkUrl: `/c/gharsetu/dashboard/follow-ups`,
            isRead: false,
            severity: "warning",
          });

          count++;
        }
      }
    }

    if (count > 0) {
      this.saveToStorage();
      this.emit();
    }
    return { newTasksCreated: count };
  }

  addDeal(deal: Omit<Deal, "id"> & { id?: string }) {
    const newDeal: Deal = {
      ...deal,
      id: deal.id || `deal-${Date.now()}`,
    };
    this.deals = [newDeal, ...this.deals.filter((d) => d && d.id !== newDeal.id)];
    this.saveToStorage();
    this.emit();
    return newDeal;
  }

  addCoBrokingListing(listing: Omit<CoBrokingListing, "id"> & { id?: string }): CoBrokingListing {
    const newListing: CoBrokingListing = {
      ...listing,
      id: listing.id || `cb-${Date.now()}`,
    };
    this.coBrokingListings = [newListing, ...this.coBrokingListings.filter((cb) => cb && cb.id !== newListing.id)];
    this.saveToStorage();
    this.emit();
    return newListing;
  }

  updateCoBrokingAgreement(id: string, agreementStatus: "Signed by both" | "Waiting for partner"): void {
    this.coBrokingListings = this.coBrokingListings.map((cb) =>
      cb.id === id
        ? {
            ...cb,
            agreementStatus,
            status: agreementStatus === "Signed by both" ? "Signed" : cb.status,
          }
        : cb
    );
    this.saveToStorage();
    this.emit();
  }

  updateDealStatus(dealId: string, status: DealPayoutStatus): void {
    this.deals = this.deals.map((d) => (d.id === dealId ? { ...d, status } : d));
    this.saveToStorage();
    this.emit();
  }

  addDocument(doc: Omit<DocumentItem, "id"> & { id?: string }): DocumentItem {
    const newDoc: DocumentItem = {
      ...doc,
      id: doc.id || `doc-${Date.now()}`,
    };
    this.documents = [newDoc, ...this.documents.filter((d) => d && d.id !== newDoc.id)];
    this.saveToStorage();
    this.emit();
    return newDoc;
  }

  updateDocumentStatus(docId: string, status: DocumentItem["status"], note?: string): void {
    this.documents = this.documents.map((d) =>
      d.id === docId ? { ...d, status, ...(note ? { note } : {}) } : d
    );
    this.saveToStorage();
    this.emit();
  }
}

export const gharsetuStore = new GharsetuStore();
export const store = gharsetuStore;
