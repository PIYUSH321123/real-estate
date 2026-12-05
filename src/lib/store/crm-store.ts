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
  AgentMiniSite,
  CallLog,
  Referral,
  CANONICAL_LOST_REASONS,
} from "@/types/real-estate";
import { normalizePhone, toE164 } from "@/lib/utils/phone-normalize";
import {
  generateUniqueSlug,
  generateUuid,
  normalizeEditableSlug,
} from "@/lib/utils/slugify";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { ComplianceGateService, GateEvaluationResult } from "@/lib/services/compliance-gate";

export interface WhatsAppMessageItem {
  id: string;
  leadId?: string;
  contactName: string;
  phone: string;
  sender: "agent" | "client" | "system";
  content: string;
  messageType?: string;
  status?: string;
  createdAt: string;
}

export interface LoanApplicationItem {
  id: string;
  leadId?: string;
  clientName: string;
  propertyTitle?: string;
  bankName: string;
  loanAmount: string;
  interestRate: number;
  tenureYears: number;
  emiDisplay?: string;
  stage: string;
  agentName?: string;
  notes?: string;
  createdAt: string;
}

type Listener = () => void;

const EMPTY_COMPLIANCE_STATS: ComplianceStats = {
  leadsWithCallConsentPct: 0,
  callsBlockedMtd: 0,
  optOutsMtd: 0,
  aiAnswerRatePct: 0,
  blockRatePct: 0,
  numberHealth: "Good",
  isSpamPaused: false,
};

const DEFAULT_LOST_REASONS: LostReason[] = CANONICAL_LOST_REASONS.map((r, idx) => ({
  id: `lost-reason-${r.code}`,
  code: r.code,
  label: r.label,
  description: r.description,
  isActive: true,
  displayOrder: idx + 1,
}));

export interface CurrentUserInfo {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  companyId: string;
  companySlug: string;
}

interface CrmDataState {
  currentUser: CurrentUserInfo | null;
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
  agentMiniSites: AgentMiniSite[];
  calls: CallLog[];
  whatsappMessages: WhatsAppMessageItem[];
  loans: LoanApplicationItem[];
  referrals: Referral[];
  isHydrated: boolean;
  isSyncing: boolean;
  listeners: Set<Listener>;
}

declare const globalThis: {
  __crmStoreData?: CrmDataState;
  __crmBootstrapPromise?: Promise<void> | null;
} & typeof global;

function getSharedData(): CrmDataState {
  if (!globalThis.__crmStoreData) {
    globalThis.__crmStoreData = {
      currentUser: null,
      contacts: [],
      leads: [],
      activities: [],
      auditLogs: [],
      properties: [],
      followUps: [],
      siteVisits: [],
      deals: [],
      notifications: [],
      coBrokingListings: [],
      documents: [],
      crmActivities: [],
      chatterMessages: [],
      lostReasons: [...DEFAULT_LOST_REASONS],
      consents: [],
      optOuts: [],
      complianceLogs: [],
      numberRoutes: [],
      complianceStats: { ...EMPTY_COMPLIANCE_STATS },
      agentMiniSites: [],
      calls: [],
      whatsappMessages: [],
      loans: [],
      referrals: [],
      isHydrated: false,
      isSyncing: false,
      listeners: new Set<Listener>(),
    };
  }
  return globalThis.__crmStoreData;
}

class CrmStore {
  private get data(): CrmDataState {
    return getSharedData();
  }

  get currentUser(): CurrentUserInfo | null {
    return this.data.currentUser;
  }
  set currentUser(val: CurrentUserInfo | null) {
    this.data.currentUser = val;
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
    return this.data.crmActivities;
  }
  set crmActivities(val: CrmActivity[]) {
    this.data.crmActivities = val;
  }

  get chatterMessages(): ChatterMessage[] {
    return this.data.chatterMessages;
  }
  set chatterMessages(val: ChatterMessage[]) {
    this.data.chatterMessages = val;
  }

  get lostReasons(): LostReason[] {
    return this.data.lostReasons;
  }
  set lostReasons(val: LostReason[]) {
    this.data.lostReasons = val;
  }

  get consents(): ConsentRecord[] {
    return this.data.consents;
  }
  set consents(val: ConsentRecord[]) {
    this.data.consents = val;
  }

  get optOuts(): OptOutRecord[] {
    return this.data.optOuts;
  }
  set optOuts(val: OptOutRecord[]) {
    this.data.optOuts = val;
  }

  get complianceLogs(): ComplianceLog[] {
    return this.data.complianceLogs;
  }
  set complianceLogs(val: ComplianceLog[]) {
    this.data.complianceLogs = val;
  }

  get numberRoutes(): NumberRouteItem[] {
    return this.data.numberRoutes;
  }
  set numberRoutes(val: NumberRouteItem[]) {
    this.data.numberRoutes = val;
  }

  get complianceStats(): ComplianceStats {
    return this.data.complianceStats;
  }
  set complianceStats(val: ComplianceStats) {
    this.data.complianceStats = val;
  }

  get agentMiniSites(): AgentMiniSite[] {
    return this.data.agentMiniSites;
  }
  set agentMiniSites(val: AgentMiniSite[]) {
    this.data.agentMiniSites = val;
  }

  get calls(): CallLog[] {
    return this.data.calls;
  }
  set calls(val: CallLog[]) {
    this.data.calls = val;
  }

  get whatsappMessages(): WhatsAppMessageItem[] {
    return this.data.whatsappMessages;
  }
  set whatsappMessages(val: WhatsAppMessageItem[]) {
    this.data.whatsappMessages = val;
  }

  get loans(): LoanApplicationItem[] {
    return this.data.loans;
  }
  set loans(val: LoanApplicationItem[]) {
    this.data.loans = val;
  }

  get referrals(): Referral[] {
    return this.data.referrals;
  }
  set referrals(val: Referral[]) {
    this.data.referrals = val;
  }

  get isHydrated(): boolean {
    return this.data.isHydrated;
  }

  constructor() {
    if (typeof window !== "undefined") {
      // Purge any legacy client-side demo localStorage keys immediately
      try {
        [
          "gharsetu_crm_store_v1",
          "gharsetu_crm_store_v2",
          "gharsetu_crm_store_v3",
          "gharsetu_crm_store_v4",
          "gharsetu_crm_store_v5",
          "gharsetu_agents",
        ].forEach((k) => window.localStorage.removeItem(k));
      } catch {
        // ignore storage errors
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
        console.error("CRM store listener error:", err);
      }
    });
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
    this.consents = [];
    this.optOuts = [];
    this.complianceLogs = [];
    this.numberRoutes = [];
    this.calls = [];
    this.whatsappMessages = [];
    this.loans = [];
    this.referrals = [];
    this.properties = [];
    this.complianceStats = { ...EMPTY_COMPLIANCE_STATS };
    this.data.isHydrated = false;
    this.emit();
  }

  async syncFromServer(force = false): Promise<void> {
    if (typeof window === "undefined") return;
    if (!force && globalThis.__crmBootstrapPromise) {
      return globalThis.__crmBootstrapPromise;
    }

    const runner = (async () => {
      this.data.isSyncing = true;
      try {
        const res = await fetch("/api/crm/bootstrap", { cache: "no-store" });
        if (!res.ok) {
          this.data.isHydrated = true;
          this.emit();
          return;
        }
        const payload = await res.json();

        if (payload.currentUser) this.currentUser = payload.currentUser;
        if (Array.isArray(payload.contacts)) this.contacts = payload.contacts;
        if (Array.isArray(payload.leads)) this.leads = payload.leads;
        if (Array.isArray(payload.activities)) this.activities = payload.activities;
        if (Array.isArray(payload.auditLogs)) this.auditLogs = payload.auditLogs;
        if (Array.isArray(payload.properties)) this.properties = payload.properties;
        if (Array.isArray(payload.followUps)) this.followUps = payload.followUps;
        if (Array.isArray(payload.siteVisits)) this.siteVisits = payload.siteVisits;
        if (Array.isArray(payload.deals)) this.deals = payload.deals;
        if (Array.isArray(payload.notifications)) this.notifications = payload.notifications;
        if (Array.isArray(payload.coBrokingListings)) this.coBrokingListings = payload.coBrokingListings;
        if (Array.isArray(payload.documents)) this.documents = payload.documents;
        if (Array.isArray(payload.crmActivities)) this.crmActivities = payload.crmActivities;
        if (Array.isArray(payload.chatterMessages)) this.chatterMessages = payload.chatterMessages;
        if (Array.isArray(payload.lostReasons) && payload.lostReasons.length > 0) {
          this.lostReasons = payload.lostReasons;
        }
        if (Array.isArray(payload.consents)) this.consents = payload.consents;
        if (Array.isArray(payload.optOuts)) this.optOuts = payload.optOuts;
        if (Array.isArray(payload.complianceLogs)) this.complianceLogs = payload.complianceLogs;
        if (Array.isArray(payload.numberRoutes)) this.numberRoutes = payload.numberRoutes;
        if (payload.complianceStats) this.complianceStats = payload.complianceStats;
        if (Array.isArray(payload.agentMiniSites)) this.agentMiniSites = payload.agentMiniSites;
        if (Array.isArray(payload.calls)) this.calls = payload.calls;
        if (Array.isArray(payload.whatsappMessages)) this.whatsappMessages = payload.whatsappMessages;
        if (Array.isArray(payload.loans)) this.loans = payload.loans;
        if (Array.isArray(payload.referrals)) this.referrals = payload.referrals;

        this.data.isHydrated = true;
        this.emit();
      } catch (err) {
        console.warn("CRM bootstrap sync failed:", err);
        this.data.isHydrated = true;
        this.emit();
      } finally {
        this.data.isSyncing = false;
        globalThis.__crmBootstrapPromise = null;
      }
    })();

    globalThis.__crmBootstrapPromise = runner;
    return runner;
  }

  findContactByPhone(phone: string): Contact | undefined {
    const target = normalizePhone(phone);
    if (!target) return undefined;
    return this.contacts.find((c) => normalizePhone(c.phone) === target);
  }

  findContactByEmail(email?: string): Contact | undefined {
    if (!email) return undefined;
    const target = email.toLowerCase().trim();
    return this.contacts.find((c) => c.email?.toLowerCase().trim() === target);
  }

  findFuzzyNameMatches(name: string, excludePhone?: string): Contact[] {
    if (!name || name.trim().length < 3) return [];
    const target = name.toLowerCase().trim();
    const excludeNorm = excludePhone ? normalizePhone(excludePhone) : "";
    return this.contacts.filter((c) => {
      if (excludeNorm && normalizePhone(c.phone) === excludeNorm) return false;
      const cName = c.name.toLowerCase().trim();
      return cName === target || cName.includes(target) || target.includes(cName);
    });
  }

  getActivitiesForLead(leadId: string): Activity[] {
    return this.activities
      .filter((a) => a && a.leadId === leadId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  addActivity(act: Omit<Activity, "id" | "createdAt"> & { id?: string; createdAt?: string }): Activity {
    const newAct: Activity = {
      ...act,
      id: act.id || generateUuid(),
      createdAt: act.createdAt || new Date().toISOString(),
    };
    this.activities = [newAct, ...this.activities];
    const lead = this.leads.find((l) => l.id === act.leadId);
    if (lead) {
      lead.activities = [newAct, ...(lead.activities || [])];
    }
    this.emit();
    return newAct;
  }

  addAuditLog(log: Omit<AuditLog, "id" | "createdAt">): AuditLog {
    const entry: AuditLog = {
      ...log,
      id: generateUuid(),
      createdAt: new Date().toISOString(),
    };
    this.auditLogs = [entry, ...this.auditLogs];
    this.emit();
    return entry;
  }

  moveLeadStage(
    leadId: string,
    newStage: Lead["status"],
    actorName: string = "User",
    actorRole: UserRole = "SALES_AGENT",
    lostReason?: string,
    lostFeedback?: string
  ): { success: boolean; lead?: Lead; message?: string } {
    const lead = this.leads.find((l) => l && l.id === leadId);
    if (!lead) {
      return { success: false, message: "Lead not found" };
    }
    if (newStage === "Lost" && !lostReason) {
      return {
        success: false,
        message: "A lost reason is mandatory when marking a lead as Lost.",
      };
    }

    const prevStage = lead.status;
    lead.status = newStage;
    if (lostReason) lead.lostReason = lostReason;
    if (lostFeedback) lead.lostFeedback = lostFeedback;

    const scoreResult = calculateLeadScore(lead);
    lead.score = scoreResult.score;
    lead.heat = scoreResult.heat;
    lead.scoreReason = scoreResult.reason;
    lead.updatedAt = new Date().toISOString();

    if (newStage === "Booked / Won" || newStage === "Won" || newStage === "Booking") {
      const existingDeal = this.deals.find((d) => d && d.leadName === lead.name);
      if (!existingDeal) {
        this.addDeal({
          propertyTitle: lead.propertyTitle || `${lead.bhk} in ${lead.locality}`,
          locality: lead.locality || "",
          builder: "",
          dealValue: lead.budgetDisplay || "₹0",
          commissionRate: 2.0,
          commissionAmount: "₹0",
          agentSplit: "₹0",
          agentName: lead.assignedAgent || actorName,
          status: "Pending",
          leadName: lead.name,
          date: new Date().toISOString().split("T")[0],
        });
      }
    }

    this.addActivity({
      leadId: lead.id,
      type: "stage_change",
      title: `Moved to ${newStage}`,
      description: `Lead moved from "${prevStage}" to "${newStage}" by ${actorName}${lostReason ? ` (${lostReason})` : ""}.`,
      createdByName: actorName,
    });

    this.addChatterMessage({
      leadId: lead.id,
      type: "system_log",
      channel: "system",
      content:
        newStage === "Lost"
          ? `Deal marked as Lost by ${actorName}. Reason: ${lostReason || "Unspecified"}`
          : `Lead stage progressed from "${prevStage}" to "${newStage}" by ${actorName}.`,
      authorName: actorName,
    });

    this.addAuditLog({
      entityType: "lead",
      entityId: lead.id,
      action: "STAGE_CHANGE",
      actorId: actorName,
      actorName,
      actorRole,
      changes: {
        stage: { from: prevStage, to: newStage },
      },
    });

    this.emit();
    return { success: true, lead };
  }

  assignLead(
    leadId: string,
    agentName: string,
    actorName: string = "Manager",
    actorRole: UserRole = "ADMIN"
  ): Lead | null {
    const lead = this.leads.find((l) => l && l.id === leadId);
    if (!lead) return null;

    const prevAgent = lead.assignedAgent;
    lead.assignedAgent = agentName;
    lead.updatedAt = new Date().toISOString();

    this.addActivity({
      leadId: lead.id,
      type: "task",
      title: "Lead Reassigned",
      description: `Lead reassigned from "${prevAgent}" to "${agentName}" by ${actorName}.`,
      createdByName: actorName,
    });

    this.addAuditLog({
      entityType: "lead",
      entityId: lead.id,
      action: "ASSIGN",
      actorId: actorName,
      actorName,
      actorRole,
      changes: { assignedAgent: { from: prevAgent, to: agentName } },
    });

    this.addNotification({
      userName: agentName,
      type: "hot_lead_inbound",
      title: "Lead Assigned",
      message: `${lead.name} (${lead.bhk}, ${lead.budgetDisplay}) assigned to you by ${actorName}.`,
      linkUrl: `/leads/${lead.id}`,
      isRead: false,
      severity: "info",
    });

    this.emit();
    return lead;
  }

  bulkAssignLeads(
    leadIds: string[],
    agentName: string,
    actorName: string = "Manager",
    actorRole: UserRole = "ADMIN"
  ): Lead[] {
    const assigned: Lead[] = [];
    for (const id of leadIds) {
      const res = this.assignLead(id, agentName, actorName, actorRole);
      if (res) assigned.push(res);
    }
    return assigned;
  }

  deactivateUser(
    agentName: string,
    actorName: string = "Manager",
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

    const pendingTasks = this.followUps.filter(
      (t) =>
        t &&
        (t.agentName || "").toLowerCase().trim() === agentName.toLowerCase().trim() &&
        t.status !== "Completed"
    );
    for (const task of pendingTasks) {
      task.agentName = fallbackQueue;
    }

    this.addAuditLog({
      entityType: "user",
      entityId: agentName,
      action: "DEACTIVATE",
      actorId: actorName,
      actorName,
      actorRole,
      changes: {
        status: { from: "ACTIVE", to: "INACTIVE" },
        reassignedLeadsCount: activeLeads.length,
        fallbackQueue,
      },
    });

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
    const items: Array<{
      id: string;
      type: "activity" | "chatter" | "enquiry" | "site_visit" | "crm_activity";
      title: string;
      description: string;
      authorName: string;
      createdAt: string;
      metadata?: Record<string, unknown>;
    }> = [];

    const lead = this.leads.find((l) => l && l.id === leadId);
    if (lead?.enquiries) {
      for (const enq of lead.enquiries) {
        items.push({
          id: `tl-enq-${enq.id}`,
          type: "enquiry",
          title: `Inbound Enquiry (${enq.source})`,
          description: `${enq.sourceRef || enq.source}${enq.propertyTitle ? ` - Interested in ${enq.propertyTitle}` : ""}`,
          authorName: "System Capture",
          createdAt: enq.createdAt,
        });
      }
    }

    const leadActs = this.activities.filter((a) => a && a.leadId === leadId);
    for (const act of leadActs) {
      items.push({
        id: `tl-act-${act.id}`,
        type: "activity",
        title: act.title,
        description: act.description,
        authorName: act.createdByName || "User",
        createdAt: act.createdAt,
        metadata: act.metadata,
      });
    }

    const chats = (this.chatterMessages || []).filter((c) => c && c.leadId === leadId);
    for (const chat of chats) {
      items.push({
        id: `tl-chat-${chat.id}`,
        type: "chatter",
        title: chat.type === "internal_note" ? "Internal Note" : `${chat.channel.toUpperCase()} Message`,
        description: chat.content,
        authorName: chat.authorName,
        createdAt: chat.createdAt,
        metadata: chat.metadata,
      });
    }

    const visits = (this.siteVisits || []).filter((v) => v && v.leadId === leadId);
    for (const visit of visits) {
      items.push({
        id: `tl-visit-${visit.id}`,
        type: "site_visit",
        title: `Site Visit (${visit.status})`,
        description: `${visit.propertyTitle} at ${visit.locality} on ${visit.date} ${visit.time}`,
        authorName: visit.agentName,
        createdAt: visit.date,
      });
    }

    const crmActs = (this.crmActivities || []).filter((a) => a && a.leadId === leadId);
    for (const crmAct of crmActs) {
      items.push({
        id: `tl-crm-${crmAct.id}`,
        type: "crm_activity",
        title: `${crmAct.type} (${crmAct.status})`,
        description: crmAct.summary + (crmAct.feedback ? ` -> Outcome: ${crmAct.feedback}` : ""),
        authorName: crmAct.doneByName || crmAct.assignedToName,
        createdAt: crmAct.createdAt,
      });
    }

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
    const leadId = lead.id || generateUuid();
    const normPhone = normalizePhone(lead.mobile);
    const phoneE164 = toE164(lead.mobile);

    let contact =
      this.findContactByPhone(lead.mobile) ||
      (lead.email ? this.findContactByEmail(lead.email) : undefined);

    if (contact) {
      const existingLead = this.leads.find(
        (l) =>
          l &&
          (l.contactId === contact!.id ||
            l.normalizedPhone === normPhone ||
            l.phoneE164 === phoneE164)
      );

      if (existingLead) {
        const newEnquiry: Enquiry = {
          id: generateUuid(),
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
        if (lead.bhk) existingLead.bhk = lead.bhk;
        if (lead.locality) existingLead.locality = lead.locality;
        if (lead.budgetDisplay) existingLead.budgetDisplay = lead.budgetDisplay;

        existingLead.score = Math.min(100, (existingLead.score || 50) + 12);
        if (existingLead.score >= 75) existingLead.heat = "Hot";

        this.emit();
        return Object.assign(existingLead, { isDuplicate: true, enquiry: newEnquiry });
      }
    }

    if (!contact) {
      contact = {
        id: generateUuid(),
        name: lead.name,
        phone: lead.mobile,
        normalizedPhone: normPhone,
        email: lead.email,
        city: lead.city || "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      this.contacts = [contact, ...this.contacts];
    }

    const budgetPaise =
      lead.budgetPaise ||
      (lead.budgetDisplay?.toLowerCase().includes("cr")
        ? Math.round(parseFloat(lead.budgetDisplay.replace(/[^0-9.]/g, "") || "0") * 10000000 * 100)
        : lead.budgetDisplay?.toLowerCase().includes("l")
        ? Math.round(parseFloat(lead.budgetDisplay.replace(/[^0-9.]/g, "") || "0") * 100000 * 100)
        : 0);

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
      id: generateUuid(),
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

    const newLead: Lead = {
      ...lead,
      id: leadId,
      contactId: contact.id,
      contact,
      normalizedPhone: normPhone,
      phoneE164,
      budgetPaise,
      enquiries: [initialEnquiry],
      createdAt: lead.createdAt || new Date().toISOString(),
      score: lead.score ?? calculated.score,
      heat: lead.heat ?? calculated.heat,
      scoreReason: lead.scoreReason || calculated.reason,
      tags: lead.tags || (lead.locality ? [lead.locality] : []),
      activities: lead.activities || [],
    };

    this.leads = [newLead, ...this.leads.filter((l) => l && l.id !== newLead.id)];
    this.emit();
    return Object.assign(newLead, { isDuplicate: false, enquiry: initialEnquiry });
  }

  recordConsent(
    consent: Omit<ConsentRecord, "id" | "createdAt" | "status"> & {
      id?: string;
      status?: "active" | "revoked";
      createdAt?: string;
    }
  ): ConsentRecord {
    const phoneE164 = toE164(consent.phone_e164);
    const rec: ConsentRecord = {
      ...consent,
      phone_e164: phoneE164,
      id: consent.id || generateUuid(),
      status: consent.status || "active",
      createdAt: consent.createdAt || new Date().toISOString(),
    };
    this.consents = [
      rec,
      ...this.consents.filter(
        (c) => !(c.contactId === rec.contactId && c.channel === rec.channel && c.purpose === rec.purpose)
      ),
    ];
    this.emit();
    return rec;
  }

  recordOptOut(
    optOut: Omit<OptOutRecord, "id" | "createdAt"> & { id?: string; createdAt?: string }
  ): OptOutRecord {
    const phoneE164 = toE164(optOut.phone_e164);
    const rec: OptOutRecord = {
      ...optOut,
      id: optOut.id || generateUuid(),
      phone_e164: phoneE164,
      createdAt: optOut.createdAt || new Date().toISOString(),
    };
    this.optOuts = [
      rec,
      ...this.optOuts.filter((o) => !(toE164(o.phone_e164) === phoneE164 && o.channel === rec.channel)),
    ];
    this.consents = this.consents.map((c) => {
      if (toE164(c.phone_e164) === phoneE164 && (rec.channel === "all" || rec.channel === c.channel)) {
        return { ...c, status: "revoked" as const, revokedAt: new Date().toISOString() };
      }
      return c;
    });
    this.emit();
    return rec;
  }

  recordComplianceLog(log: ComplianceLog): ComplianceLog {
    this.complianceLogs = [log, ...this.complianceLogs];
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
    const leadPastCalls =
      lead?.activities
        ?.filter((a) => a.type === "call")
        .map((a) => ({
          createdAt: a.createdAt,
          outcome: ((a.metadata as Record<string, unknown> | undefined)?.outcome as string) || "connected",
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
        (c) =>
          (toE164(c.phone_e164) === phone || c.contactId === l.contactId) &&
          c.status === "active" &&
          c.channel === "call"
      );
    }).length;

    const totalEvaluated = this.complianceLogs.length;
    const blockedCount = this.complianceLogs.filter((l) => l.decision === "Blocked").length;
    const optOutCount = this.optOuts.length;
    const consentPct = totalLeads > 0 ? Math.round((leadsWithConsent / totalLeads) * 100) : 0;
    const blockRatePct =
      totalEvaluated > 0 ? Number(((blockedCount / totalEvaluated) * 100).toFixed(1)) : 0;
    const answeredCalls = this.calls.filter((c) => c.status === "Answered").length;
    const aiAnswerRatePct =
      this.calls.length > 0 ? Math.round((answeredCalls / this.calls.length) * 100) : 0;

    return {
      leadsWithCallConsentPct: consentPct,
      callsBlockedMtd: blockedCount,
      optOutsMtd: optOutCount,
      aiAnswerRatePct,
      blockRatePct,
      numberHealth: totalEvaluated === 0 ? "Good" : blockRatePct > 15 ? "Warning" : "Good",
      isSpamPaused: this.complianceStats.isSpamPaused || false,
    };
  }

  getNumberRoutes(): NumberRouteItem[] {
    return this.numberRoutes;
  }

  updateLeadStatus(leadId: string, status: Lead["status"]) {
    const lead = this.leads.find((l) => l && l.id === leadId);
    if (lead) {
      lead.status = status;
      this.emit();
    }
  }

  addProperty(prop: Omit<Property, "id"> & { id?: string }) {
    const existingSlugs = this.properties
      .filter((p) => p && p.id !== prop.id)
      .map((p) => p.slug || "");
    const rawSlug = prop.slug ? normalizeEditableSlug(prop.slug) : "";
    const slug = generateUniqueSlug(rawSlug || prop.title, existingSlugs, "property");

    const newProp: Property = {
      ...prop,
      id: prop.id || generateUuid(),
      slug,
    };
    this.properties = [newProp, ...this.properties.filter((p) => p && p.id !== newProp.id)];
    this.emit();
    return newProp;
  }

  updatePropertySlug(idOrSlug: string, requestedSlug: string): Property | null {
    const cleanRequested = normalizeEditableSlug(requestedSlug);
    if (!cleanRequested) return null;

    const target = this.properties.find(
      (p) => p && (p.id === idOrSlug || (p.slug && p.slug.toLowerCase() === idOrSlug.toLowerCase()))
    );
    if (!target) return null;

    const otherSlugs = this.properties
      .filter((p) => p && p.id !== target.id)
      .map((p) => p.slug || "");
    const uniqueSlug = generateUniqueSlug(cleanRequested, otherSlugs, "property");

    target.slug = uniqueSlug;
    this.properties = this.properties.map((p) => (p.id === target.id ? { ...target } : p));
    this.emit();
    return target;
  }

  upsertAgentMiniSite(
    input: Omit<AgentMiniSite, "id" | "updatedAt"> & { id?: string }
  ): AgentMiniSite {
    const existingOtherSlugs = this.agentMiniSites
      .filter((s) => s.userId !== input.userId && s.id !== input.id)
      .map((s) => s.slug);
    const cleanRequested = normalizeEditableSlug(input.slug || input.agentName || "advisor");
    const uniqueSlug = generateUniqueSlug(cleanRequested, existingOtherSlugs, "advisor");

    const existing = this.agentMiniSites.find(
      (s) => (input.userId && s.userId === input.userId) || (input.id && s.id === input.id)
    );

    const record: AgentMiniSite = {
      id: existing?.id || input.id || generateUuid(),
      userId: input.userId,
      agentName: input.agentName,
      agentEmail: input.agentEmail,
      slug: uniqueSlug,
      template: input.template || "Clean",
      headline: input.headline,
      bio: input.bio,
      whatsappPhone: input.whatsappPhone,
      published: input.published ?? true,
      updatedAt: new Date().toISOString(),
    };

    this.agentMiniSites = [record, ...this.agentMiniSites.filter((s) => s.id !== record.id)];
    this.emit();
    return record;
  }

  addSiteVisit(visit: Omit<SiteVisit, "id"> & { id?: string }) {
    const newVisit: SiteVisit = {
      ...visit,
      id: visit.id || generateUuid(),
    };
    this.siteVisits = [newVisit, ...this.siteVisits.filter((v) => v && v.id !== newVisit.id)];
    this.emit();
    return newVisit;
  }

  updateSiteVisit(visitId: string, updates: Partial<SiteVisit>) {
    this.siteVisits = this.siteVisits.map((v) => (v && v.id === visitId ? { ...v, ...updates } : v));
    this.emit();
  }

  addFollowUp(task: Omit<FollowUpTask, "id"> & { id?: string }) {
    const newTask: FollowUpTask = {
      ...task,
      id: task.id || generateUuid(),
    };
    this.followUps = [newTask, ...this.followUps.filter((t) => t && t.id !== newTask.id)];
    this.emit();
    return newTask;
  }

  updateFollowUps(tasks: FollowUpTask[]) {
    this.followUps = tasks;
    this.emit();
  }

  completeTask(taskId: string, actorName = "User", actorRole: UserRole = "SALES_AGENT"): FollowUpTask | null {
    const task = this.followUps.find((t) => t.id === taskId);
    if (!task) return null;

    const completedAt = new Date().toISOString();
    const updatedTask: FollowUpTask = {
      ...task,
      status: "Completed",
      completedAt,
    };

    this.followUps = this.followUps.map((t) => (t.id === taskId ? updatedTask : t));
    this.addActivity({
      leadId: task.leadId,
      type: "task",
      title: "Follow-up Task Completed",
      description: `Task "${task.task}" was completed by ${actorName}.`,
      createdByName: actorName,
    });
    this.addAuditLog({
      entityType: "lead",
      entityId: task.leadId,
      action: "UPDATE",
      actorId: actorName,
      actorName,
      actorRole,
      changes: { taskStatus: { from: task.status, to: "Completed" } },
    });
    this.emit();
    return updatedTask;
  }

  snoozeTask(taskId: string, hoursOrPreset: number | string, actorName = "User"): FollowUpTask | null {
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
    this.emit();
    return updatedTask;
  }

  addNotification(
    notif: Omit<NotificationItem, "id" | "createdAt"> & { id?: string; createdAt?: string }
  ): NotificationItem {
    const newNotif: NotificationItem = {
      ...notif,
      id: notif.id || generateUuid(),
      createdAt: notif.createdAt || new Date().toISOString(),
      isRead: notif.isRead ?? false,
    };
    this.notifications = [newNotif, ...this.notifications.filter((n) => n.id !== newNotif.id)];
    this.emit();
    return newNotif;
  }

  markNotificationRead(id: string) {
    this.notifications = this.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n));
    this.emit();
  }

  markAllNotificationsRead(userName?: string) {
    this.notifications = this.notifications.map((n) => {
      if (!userName || !n.userName || n.userName.toLowerCase() === userName.toLowerCase()) {
        return { ...n, isRead: true };
      }
      return n;
    });
    this.emit();
  }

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
      id: act.id || generateUuid(),
      status: act.status || "pending",
      createdAt: new Date().toISOString(),
    };
    this.crmActivities = [newAct, ...(this.crmActivities || [])];
    this.emit();
    return newAct;
  }

  markCrmActivityDone(
    activityId: string,
    feedback: string,
    doneByName: string = "User",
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

    this.emit();
    return { activity, nextActivity };
  }

  getChatterForLead(leadId: string): ChatterMessage[] {
    return (this.chatterMessages || [])
      .filter((m) => m && m.leadId === leadId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  addChatterMessage(msg: Omit<ChatterMessage, "id" | "createdAt"> & { id?: string }): ChatterMessage {
    const newMsg: ChatterMessage = {
      ...msg,
      id: msg.id || generateUuid(),
      createdAt: new Date().toISOString(),
    };
    this.chatterMessages = [...(this.chatterMessages || []), newMsg];
    this.emit();
    return newMsg;
  }

  getLostReasons(): LostReason[] {
    return (this.lostReasons || []).filter((r) => r.isActive).sort((a, b) => a.displayOrder - b.displayOrder);
  }

  getAgentScorecards(): AgentScorecard[] {
    const agentSet = new Set<string>();
    for (const l of this.leads) {
      if (l?.assignedAgent && l.assignedAgent !== "Unassigned") agentSet.add(l.assignedAgent);
    }
    for (const t of this.followUps) {
      if (t?.agentName && t.agentName !== "Unassigned") agentSet.add(t.agentName);
    }
    for (const d of this.deals) {
      if (d?.agentName) agentSet.add(d.agentName);
    }

    const agentList = Array.from(agentSet);
    return agentList
      .map((agentName, idx) => {
        const agentTasks = this.followUps.filter(
          (t) => t && t.agentName.toLowerCase() === agentName.toLowerCase()
        );
        const openTasks = agentTasks.filter((t) => t.status !== "Completed").length;
        const overdueTasks = agentTasks.filter((t) => t.status === "Overdue").length;
        const completedTasks = agentTasks.filter((t) => t.status === "Completed").length;

        const totalHandled = completedTasks + overdueTasks;
        const onTimeRate =
          totalHandled === 0
            ? 0
            : Math.min(100, Math.round((completedTasks / totalHandled) * 100));

        const closedAgentDeals = this.deals.filter(
          (d) =>
            d &&
            d.agentName.toLowerCase() === agentName.toLowerCase() &&
            ((d.status as string) === "Received" || (d.status as string) === "Closed")
        );

        const revenueNumeric = closedAgentDeals.reduce((sum, d) => {
          const valStr = d.dealValue || "";
          const num = parseFloat(valStr.replace(/[^0-9.]/g, "") || "0");
          if (valStr.toLowerCase().includes("cr")) return sum + num * 10000000;
          if (valStr.toLowerCase().includes("l")) return sum + num * 100000;
          return sum + num;
        }, 0);

        const revenueGenerated =
          revenueNumeric >= 10000000
            ? `₹${(revenueNumeric / 10000000).toFixed(2)} Cr`
            : revenueNumeric > 0
            ? `₹${Math.round(revenueNumeric / 100000)} L`
            : "₹0";

        return {
          id: `scorecard-${idx + 1}`,
          name: agentName,
          role: "Sales Agent",
          openTasks,
          overdueTasks,
          onTimeRate,
          closedDeals: closedAgentDeals.length,
          revenueGenerated,
        };
      })
      .sort((a, b) => b.onTimeRate - a.onTimeRate);
  }

  evaluateAutomationRules(): { newTasksCreated: number } {
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 3600 * 1000;
    let count = 0;

    for (const lead of this.leads) {
      if (!lead || lead.status === "Won" || lead.status === "Lost") continue;
      const lastActivity = lead.activities?.[0];
      const lastDate = lastActivity?.createdAt
        ? new Date(lastActivity.createdAt).getTime()
        : new Date(lead.createdAt).getTime();

      if (lastDate < sevenDaysAgo) {
        const hasActiveTask = this.followUps.some(
          (t) => t.leadId === lead.id && t.status !== "Completed" && t.autoRuleTrigger === "stale_lead_7d"
        );
        if (!hasActiveTask) {
          const newTask: FollowUpTask = {
            id: generateUuid(),
            leadId: lead.id,
            leadName: lead.name,
            leadMobile: lead.mobile,
            leadBhk: lead.bhk,
            leadLocality: lead.locality,
            task: `Stale Buyer Revival: Re-engage ${lead.name} with new inventory in ${lead.locality}`,
            taskType: "stale_revival",
            agentName: lead.assignedAgent || "Unassigned",
            dueDate: new Date().toISOString().split("T")[0],
            dueTime: "Today ASAP",
            status: "Due today",
            priority: "Medium",
            autoRuleTrigger: "stale_lead_7d",
            createdAt: new Date().toISOString(),
          };
          this.followUps = [newTask, ...this.followUps];
          count++;
        }
      }
    }

    if (count > 0) this.emit();
    return { newTasksCreated: count };
  }

  addDeal(deal: Omit<Deal, "id"> & { id?: string }) {
    const newDeal: Deal = {
      ...deal,
      id: deal.id || generateUuid(),
    };
    this.deals = [newDeal, ...this.deals.filter((d) => d && d.id !== newDeal.id)];
    this.emit();
    return newDeal;
  }

  updateDealStatus(dealId: string, status: DealPayoutStatus): void {
    this.deals = this.deals.map((d) => (d.id === dealId ? { ...d, status } : d));
    this.emit();
  }

  addCoBrokingListing(listing: Omit<CoBrokingListing, "id"> & { id?: string }): CoBrokingListing {
    const newListing: CoBrokingListing = {
      ...listing,
      id: listing.id || generateUuid(),
    };
    this.coBrokingListings = [
      newListing,
      ...this.coBrokingListings.filter((cb) => cb && cb.id !== newListing.id),
    ];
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
    this.emit();
  }

  addDocument(doc: Omit<DocumentItem, "id"> & { id?: string }): DocumentItem {
    const newDoc: DocumentItem = {
      ...doc,
      id: doc.id || generateUuid(),
    };
    this.documents = [newDoc, ...this.documents.filter((d) => d && d.id !== newDoc.id)];
    this.emit();
    return newDoc;
  }

  updateDocumentStatus(docId: string, status: DocumentItem["status"], note?: string): void {
    this.documents = this.documents.map((d) =>
      d.id === docId ? { ...d, status, ...(note ? { note } : {}) } : d
    );
    this.emit();
  }
}

export const crmStore = new CrmStore();
export const gharsetuStore = crmStore;
export const store = crmStore;
