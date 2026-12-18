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
import { toast } from "sonner";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { validateStageTransition } from "@/lib/services/lead-stage-rules";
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
  numberHealth: "No numbers",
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

  private async executeWithRollback<T = Record<string, unknown>>(params: {
    applyOptimistic: () => () => void;
    request: () => Promise<Response>;
    errorTitle: string;
    onSuccess?: (payload: T) => void;
  }): Promise<{ ok: boolean; payload?: T; error?: string }> {
    const rollback = params.applyOptimistic();
    this.emit();

    try {
      const res = await params.request();
      const payload = (await res.json().catch(() => ({}))) as T & {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        const msg = payload?.error || payload?.message || params.errorTitle;
        rollback();
        this.emit();
        if (typeof window !== "undefined") {
          toast.error(params.errorTitle, { description: msg });
        }
        return { ok: false, error: msg };
      }
      if (params.onSuccess) {
        params.onSuccess(payload);
        this.emit();
      }
      return { ok: true, payload };
    } catch (err) {
      const msg = err instanceof Error ? err.message : params.errorTitle;
      rollback();
      this.emit();
      if (typeof window !== "undefined") {
        toast.error(params.errorTitle, { description: msg });
      }
      return { ok: false, error: msg };
    }
  }

  async moveLeadStage(
    leadId: string,
    newStage: Lead["status"],
    actorName: string = "User",
    actorRole: UserRole = "SALES_AGENT",
    lostReason?: string,
    lostFeedback?: string
  ): Promise<{ success: boolean; noOp?: boolean; lead?: Lead; message?: string }> {
    const existingLead = this.leads.find((l) => l && l.id === leadId);
    if (!existingLead) {
      return { success: false, message: "Lead not found" };
    }
    const transition = validateStageTransition({
      fromStage: existingLead.status,
      toStage: newStage,
      lostReason,
    });
    if (!transition.allowed || !transition.canonicalTo) {
      return {
        success: false,
        noOp: transition.noOp,
        message: transition.error,
      };
    }
    const resolvedTargetStage = transition.canonicalTo;

    const res = await this.executeWithRollback<{ lead?: { id: string; status: string; lostReason?: string | null } }>({
      errorTitle: "Failed to update lead stage",
      applyOptimistic: () => {
        const prevLeads = this.leads.map((l) => ({ ...l }));
        const prevDeals = [...this.deals];
        const prevActivities = [...this.activities];
        const prevChatter = [...this.chatterMessages];
        const prevAudit = [...this.auditLogs];

        const lead = this.leads.find((l) => l && l.id === leadId);
        if (lead) {
          const prevStage = lead.status;
          lead.status = resolvedTargetStage;
          if (lostReason) lead.lostReason = lostReason;
          if (lostFeedback) lead.lostFeedback = lostFeedback;
          const scoreResult = calculateLeadScore(lead);
          lead.score = scoreResult.score;
          lead.heat = scoreResult.heat;
          lead.scoreReason = scoreResult.reason;
          lead.updatedAt = new Date().toISOString();

          if (resolvedTargetStage === "Booked / Won") {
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
            title: `Moved to ${resolvedTargetStage}`,
            description: `Lead moved from "${prevStage}" to "${resolvedTargetStage}" by ${actorName}${lostReason ? ` (${lostReason})` : ""}.`,
            createdByName: actorName,
          });

          this.addChatterMessage({
            leadId: lead.id,
            type: "system_log",
            channel: "system",
            content:
              resolvedTargetStage === "Lost"
                ? `Deal marked as Lost by ${actorName}. Reason: ${lostReason || "Unspecified"}`
                : `Lead stage progressed from "${prevStage}" to "${resolvedTargetStage}" by ${actorName}.`,
            authorName: actorName,
          });

          this.addAuditLog({
            entityType: "lead",
            entityId: lead.id,
            action: "STAGE_CHANGE",
            actorId: actorName,
            actorName,
            actorRole,
            changes: { stage: { from: prevStage, to: resolvedTargetStage } },
          });
        }

        return () => {
          this.leads = prevLeads;
          this.deals = prevDeals;
          this.activities = prevActivities;
          this.chatterMessages = prevChatter;
          this.auditLogs = prevAudit;
        };
      },
      request: () =>
        fetch(`/api/leads/${encodeURIComponent(leadId)}/stage`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            newStage: resolvedTargetStage,
            ...(lostReason ? { lostReason } : {}),
            ...(lostFeedback ? { lostFeedback } : {}),
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.lead) {
          this.leads = this.leads.map((l) =>
            l.id === leadId
              ? {
                  ...l,
                  status: payload.lead!.status as Lead["status"],
                  lostReason: payload.lead!.lostReason ?? l.lostReason,
                }
              : l
          );
        }
      },
    });

    if (!res.ok) {
      return { success: false, message: res.error };
    }
    return {
      success: true,
      lead: this.leads.find((l) => l.id === leadId),
    };
  }

  async assignLead(
    leadId: string,
    agentName: string,
    actorName: string = "Manager",
    actorRole: UserRole = "ADMIN",
    agentId?: string
  ): Promise<Lead | null> {
    const existing = this.leads.find((l) => l && l.id === leadId);
    if (!existing) return null;

    const matchedAgent = !agentId
      ? this.agentMiniSites.find(
          (u) => u.agentName.toLowerCase().trim() === agentName.toLowerCase().trim()
        )
      : undefined;
    const resolvedAgentId = agentId || matchedAgent?.userId;

    const res = await this.executeWithRollback({
      errorTitle: "Failed to assign lead",
      applyOptimistic: () => {
        const prevLeads = this.leads.map((l) => ({ ...l }));
        const prevActivities = [...this.activities];
        const prevAudit = [...this.auditLogs];
        const prevNotifications = [...this.notifications];

        const lead = this.leads.find((l) => l && l.id === leadId);
        if (lead) {
          const prevAgent = lead.assignedAgent;
          lead.assignedAgent = agentName;
          if (resolvedAgentId) lead.assignedAgentId = resolvedAgentId;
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
        }

        return () => {
          this.leads = prevLeads;
          this.activities = prevActivities;
          this.auditLogs = prevAudit;
          this.notifications = prevNotifications;
        };
      },
      request: () =>
        fetch(`/v1/leads/${encodeURIComponent(leadId)}/assign`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(resolvedAgentId ? { agentId: resolvedAgentId } : { agentName }),
        }),
    });

    if (!res.ok) return null;
    return this.leads.find((l) => l.id === leadId) || null;
  }

  async bulkAssignLeads(
    leadIds: string[],
    agentName: string,
    actorName: string = "Manager",
    actorRole: UserRole = "ADMIN",
    agentId?: string
  ): Promise<Lead[]> {
    if (leadIds.length === 0) return [];
    const matchedAgent = !agentId
      ? this.agentMiniSites.find(
          (u) => u.agentName.toLowerCase().trim() === agentName.toLowerCase().trim()
        )
      : undefined;
    const resolvedAgentId = agentId || matchedAgent?.userId;

    const res = await this.executeWithRollback<{
      assignedAgentId?: string;
      assignedAgentName?: string;
    }>({
      errorTitle: "Bulk lead assignment failed",
      applyOptimistic: () => {
        const prevLeads = this.leads.map((l) => ({ ...l }));
        const prevAudit = [...this.auditLogs];
        const targetSet = new Set(leadIds);

        this.leads = this.leads.map((l) =>
          targetSet.has(l.id)
            ? {
                ...l,
                assignedAgent: agentName,
                ...(resolvedAgentId ? { assignedAgentId: resolvedAgentId } : {}),
                updatedAt: new Date().toISOString(),
              }
            : l
        );
        this.addAuditLog({
          entityType: "lead",
          entityId: leadIds[0],
          action: "ASSIGN",
          actorId: actorName,
          actorName,
          actorRole,
          changes: { bulkAssign: true, leadIds, assignedAgent: agentName },
        });

        return () => {
          this.leads = prevLeads;
          this.auditLogs = prevAudit;
        };
      },
      request: () =>
        fetch("/api/leads/bulk-assign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leadIds,
            ...(resolvedAgentId ? { agentId: resolvedAgentId } : { agentName }),
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.assignedAgentName) {
          const targetSet = new Set(leadIds);
          this.leads = this.leads.map((l) =>
            targetSet.has(l.id)
              ? {
                  ...l,
                  assignedAgent: payload.assignedAgentName!,
                  ...(payload.assignedAgentId ? { assignedAgentId: payload.assignedAgentId } : {}),
                }
              : l
          );
        }
      },
    });

    if (!res.ok) return [];
    const targetSet = new Set(leadIds);
    return this.leads.filter((l) => targetSet.has(l.id));
  }

  async deactivateUser(
    agentIdOrName: string,
    actorName: string = "Manager",
    actorRole: UserRole = "ADMIN"
  ): Promise<{ success: boolean; reassignedCount: number; message: string }> {
    const fallbackQueue = "Unassigned (Team Lead)";
    const matchedAgent = this.agentMiniSites.find(
      (u) =>
        u.userId === agentIdOrName ||
        u.agentName.toLowerCase().trim() === agentIdOrName.toLowerCase().trim()
    );
    const targetName = matchedAgent?.agentName || agentIdOrName;
    const targetId = matchedAgent?.userId || agentIdOrName;

    let optimisticCount = 0;
    const res = await this.executeWithRollback<{ reassignedCount?: number }>({
      errorTitle: "Failed to deactivate user",
      applyOptimistic: () => {
        const prevLeads = this.leads.map((l) => ({ ...l }));
        const prevFollowUps = this.followUps.map((t) => ({ ...t }));
        const prevAudit = [...this.auditLogs];

        this.leads = this.leads.map((l) => {
          if (
            l &&
            (l.assignedAgent || "").toLowerCase().trim() === targetName.toLowerCase().trim() &&
            l.status !== "Lost" &&
            l.status !== "Booked / Won" &&
            l.status !== "Won"
          ) {
            optimisticCount++;
            return { ...l, assignedAgent: fallbackQueue, assignedAgentId: undefined };
          }
          return l;
        });

        this.followUps = this.followUps.map((t) =>
          t &&
          (t.agentName || "").toLowerCase().trim() === targetName.toLowerCase().trim() &&
          t.status !== "Completed"
            ? { ...t, agentName: fallbackQueue, agentId: undefined }
            : t
        );

        this.addAuditLog({
          entityType: "user",
          entityId: targetId,
          action: "DEACTIVATE",
          actorId: actorName,
          actorName,
          actorRole,
          changes: {
            status: { from: "ACTIVE", to: "INACTIVE" },
            reassignedLeadsCount: optimisticCount,
            fallbackQueue,
          },
        });

        return () => {
          this.leads = prevLeads;
          this.followUps = prevFollowUps;
          this.auditLogs = prevAudit;
        };
      },
      request: () =>
        fetch(`/api/staff/${encodeURIComponent(targetId)}/deactivate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fallbackQueue }),
        }),
    });

    if (!res.ok) {
      return { success: false, reassignedCount: 0, message: res.error || "Deactivation failed" };
    }
    const reassignedCount = res.payload?.reassignedCount ?? optimisticCount;
    return {
      success: true,
      reassignedCount,
      message: `Deactivated ${targetName}. Reassigned ${reassignedCount} leads to ${fallbackQueue}.`,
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

  async recordConsent(
    consent: Omit<ConsentRecord, "id" | "createdAt" | "status"> & {
      id?: string;
      status?: "active" | "revoked";
      createdAt?: string;
      leadId?: string;
    }
  ): Promise<ConsentRecord | null> {
    const phoneE164 = toE164(consent.phone_e164);
    const optimisticId = consent.id || generateUuid();
    const rec: ConsentRecord = {
      ...consent,
      phone_e164: phoneE164,
      id: optimisticId,
      status: consent.status || "active",
      createdAt: consent.createdAt || new Date().toISOString(),
    };

    const res = await this.executeWithRollback<{ consent?: { id: string; capturedAt?: string } }>({
      errorTitle: "Failed to record consent",
      applyOptimistic: () => {
        const prevConsents = [...this.consents];
        this.consents = [
          rec,
          ...this.consents.filter(
            (c) => !(c.contactId === rec.contactId && c.channel === rec.channel && c.purpose === rec.purpose)
          ),
        ];
        return () => {
          this.consents = prevConsents;
        };
      },
      request: () =>
        fetch("/v1/consents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(consent.leadId ? { leadId: consent.leadId } : { phone: phoneE164 }),
            channel: consent.channel,
            purpose: consent.purpose,
            ...(consent.proof
              ? {
                  proof: {
                    text_version: consent.proof.text_version || "v3",
                    ...(consent.proof.url ? { url: consent.proof.url } : {}),
                    ...(consent.proof.ip ? { ip: consent.proof.ip } : {}),
                  },
                }
              : {}),
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.consent?.id) {
          this.consents = this.consents.map((c) =>
            c.id === optimisticId ? { ...c, id: payload.consent!.id } : c
          );
        }
      },
    });

    if (!res.ok) return null;
    return this.consents.find((c) => c.phone_e164 === phoneE164 && c.channel === rec.channel) || rec;
  }

  async recordOptOut(
    optOut: Omit<OptOutRecord, "id" | "createdAt"> & {
      id?: string;
      createdAt?: string;
      leadId?: string;
    }
  ): Promise<OptOutRecord | null> {
    const phoneE164 = toE164(optOut.phone_e164);
    const optimisticId = optOut.id || generateUuid();
    const rec: OptOutRecord = {
      ...optOut,
      id: optimisticId,
      phone_e164: phoneE164,
      createdAt: optOut.createdAt || new Date().toISOString(),
    };

    const res = await this.executeWithRollback<{ optOut?: { id: string } }>({
      errorTitle: "Failed to record opt-out",
      applyOptimistic: () => {
        const prevOptOuts = [...this.optOuts];
        const prevConsents = [...this.consents];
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
        return () => {
          this.optOuts = prevOptOuts;
          this.consents = prevConsents;
        };
      },
      request: () =>
        fetch("/v1/opt-outs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(optOut.leadId ? { leadId: optOut.leadId } : { phone: phoneE164 }),
            channel: optOut.channel,
            reason: optOut.reason,
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.optOut?.id) {
          this.optOuts = this.optOuts.map((o) =>
            o.id === optimisticId ? { ...o, id: payload.optOut!.id } : o
          );
        }
      },
    });

    if (!res.ok) return null;
    return this.optOuts.find((o) => o.phone_e164 === phoneE164 && o.channel === rec.channel) || rec;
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

    const activeRoutesCount = this.numberRoutes.filter(
      (r) => r.status === "Active" || r.status === "Configured"
    ).length;
    const hasHealthSignal = totalEvaluated > 0 || this.calls.length > 0;

    return {
      leadsWithCallConsentPct: consentPct,
      leadsWithCallConsentCount: leadsWithConsent,
      totalLeads,
      callsBlockedMtd: blockedCount,
      optOutsMtd: optOutCount,
      aiAnswerRatePct,
      answeredCalls,
      totalCalls: this.calls.length,
      blockRatePct,
      totalEvaluations: totalEvaluated,
      configuredNumbersCount: activeRoutesCount,
      numberHealth:
        activeRoutesCount === 0
          ? "No numbers"
          : !hasHealthSignal
          ? "No telemetry"
          : blockRatePct > 15
          ? "Warning"
          : "Good",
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

  removeProperty(id: string) {
    this.properties = this.properties.filter((p) => p && p.id !== id);
    this.emit();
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

  async updateSiteVisit(
    visitId: string,
    updates: Partial<SiteVisit> & { latitude?: number; longitude?: number }
  ): Promise<boolean> {
    const res = await this.executeWithRollback<{ siteVisit?: SiteVisit }>({
      errorTitle: "Failed to update site visit",
      applyOptimistic: () => {
        const prev = this.siteVisits.map((v) => ({ ...v }));
        this.siteVisits = this.siteVisits.map((v) =>
          v && v.id === visitId ? { ...v, ...updates } : v
        );
        return () => {
          this.siteVisits = prev;
        };
      },
      request: () =>
        fetch("/api/site-visits", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: visitId,
            ...(updates.status ? { status: updates.status } : {}),
            ...(updates.feedback || updates.feedbackNotes
              ? { feedback: updates.feedbackNotes || updates.feedback }
              : {}),
            ...(updates.date ? { date: updates.date } : {}),
            ...(updates.time ? { time: updates.time } : {}),
            ...(updates.latitude !== undefined ? { latitude: updates.latitude } : {}),
            ...(updates.longitude !== undefined ? { longitude: updates.longitude } : {}),
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.siteVisit) {
          this.siteVisits = this.siteVisits.map((v) =>
            v.id === visitId ? { ...v, ...payload.siteVisit } : v
          );
        }
      },
    });
    return res.ok;
  }

  async createSiteVisit(visit: Omit<SiteVisit, "id"> & { id?: string }): Promise<SiteVisit | null> {
    const optimisticId = visit.id || generateUuid();
    const res = await this.executeWithRollback<{ siteVisit?: SiteVisit }>({
      errorTitle: "Failed to schedule site visit",
      applyOptimistic: () => {
        const prev = [...this.siteVisits];
        const newVisit: SiteVisit = { ...visit, id: optimisticId };
        this.siteVisits = [newVisit, ...this.siteVisits.filter((v) => v && v.id !== optimisticId)];
        return () => {
          this.siteVisits = prev;
        };
      },
      request: () =>
        fetch("/api/site-visits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leadId: visit.leadId,
            propertyId: visit.propertyId,
            date: visit.date,
            time: visit.time,
            agentName: visit.agentName,
            status: visit.status,
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.siteVisit) {
          this.siteVisits = this.siteVisits.map((v) =>
            v.id === optimisticId ? payload.siteVisit! : v
          );
        }
      },
    });
    if (!res.ok) return null;
    return res.payload?.siteVisit || this.siteVisits[0] || null;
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

  async createFollowUp(
    task: Omit<FollowUpTask, "id"> & { id?: string }
  ): Promise<FollowUpTask | null> {
    const optimisticId = task.id || generateUuid();
    const res = await this.executeWithRollback<{ task?: FollowUpTask; data?: FollowUpTask }>({
      errorTitle: "Failed to create follow-up task",
      applyOptimistic: () => {
        const prev = [...this.followUps];
        const newTask: FollowUpTask = { ...task, id: optimisticId };
        this.followUps = [newTask, ...this.followUps];
        return () => {
          this.followUps = prev;
        };
      },
      request: () =>
        fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(task.leadId ? { leadId: task.leadId } : {}),
            ...(task.leadName ? { leadName: task.leadName } : {}),
            task: task.task,
            ...(task.agentId ? { agentId: task.agentId } : {}),
            ...(task.agentName ? { agentName: task.agentName } : {}),
            ...(task.dueDate ? { dueDate: task.dueDate } : {}),
            ...(task.dueTime ? { dueTime: task.dueTime } : {}),
            ...(task.priority ? { priority: task.priority } : {}),
            ...(task.taskType ? { taskType: task.taskType } : {}),
          }),
        }),
      onSuccess: (payload) => {
        const saved = payload?.task || payload?.data;
        if (saved?.id) {
          this.followUps = this.followUps.map((t) =>
            t.id === optimisticId ? { ...t, ...saved } : t
          );
        }
      },
    });
    if (!res.ok) return null;
    return res.payload?.task || res.payload?.data || this.followUps[0] || null;
  }

  updateFollowUps(tasks: FollowUpTask[]) {
    this.followUps = tasks;
    this.emit();
  }

  async completeTask(
    taskId: string,
    actorName = "User",
    actorRole: UserRole = "SALES_AGENT"
  ): Promise<FollowUpTask | null> {
    const task = this.followUps.find((t) => t.id === taskId);
    if (!task) return null;

    const completedAt = new Date().toISOString();
    const updatedTask: FollowUpTask = {
      ...task,
      status: "Completed",
      completedAt,
    };

    const res = await this.executeWithRollback<{ data?: FollowUpTask }>({
      errorTitle: "Failed to complete follow-up task",
      applyOptimistic: () => {
        const prevFollowUps = this.followUps.map((t) => ({ ...t }));
        const prevActivities = [...this.activities];
        const prevAudit = [...this.auditLogs];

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

        return () => {
          this.followUps = prevFollowUps;
          this.activities = prevActivities;
          this.auditLogs = prevAudit;
        };
      },
      request: () =>
        fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "complete", actorName }),
        }),
      onSuccess: (payload) => {
        if (payload?.data) {
          this.followUps = this.followUps.map((t) =>
            t.id === taskId ? { ...t, status: "Completed" } : t
          );
        }
      },
    });

    if (!res.ok) return null;
    return this.followUps.find((t) => t.id === taskId) || updatedTask;
  }

  async snoozeTask(
    taskId: string,
    hoursOrPreset: number | string,
    actorName = "User"
  ): Promise<FollowUpTask | null> {
    const task = this.followUps.find((t) => t.id === taskId);
    if (!task) return null;

    let nextDueDate: string;
    let dueDisplay: string;
    if (typeof hoursOrPreset === "number") {
      const d = new Date(Date.now() + hoursOrPreset * 3600 * 1000);
      nextDueDate = d.toISOString().split("T")[0];
      dueDisplay = `${hoursOrPreset}h later`;
    } else if (hoursOrPreset === "4h") {
      const d = new Date(Date.now() + 4 * 3600 * 1000);
      nextDueDate = d.toISOString().split("T")[0];
      dueDisplay = "4h later";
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

    const res = await this.executeWithRollback({
      errorTitle: "Failed to snooze task",
      applyOptimistic: () => {
        const prevFollowUps = this.followUps.map((t) => ({ ...t }));
        const prevActivities = [...this.activities];
        this.followUps = this.followUps.map((t) => (t.id === taskId ? updatedTask : t));
        this.addActivity({
          leadId: task.leadId,
          type: "task",
          title: "Follow-up Task Snoozed",
          description: `Task "${task.task}" snoozed until ${dueDisplay}.`,
          createdByName: actorName,
        });
        return () => {
          this.followUps = prevFollowUps;
          this.activities = prevActivities;
        };
      },
      request: () =>
        fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "snooze", snoozePreset: hoursOrPreset }),
        }),
    });

    if (!res.ok) return null;
    return this.followUps.find((t) => t.id === taskId) || updatedTask;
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

  async markNotificationRead(id: string): Promise<boolean> {
    const res = await this.executeWithRollback({
      errorTitle: "Failed to mark notification as read",
      applyOptimistic: () => {
        const prev = this.notifications.map((n) => ({ ...n }));
        this.notifications = this.notifications.map((n) =>
          n.id === id ? { ...n, isRead: true } : n
        );
        return () => {
          this.notifications = prev;
        };
      },
      request: () =>
        fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        }),
    });
    return res.ok;
  }

  async markAllNotificationsRead(userName?: string): Promise<boolean> {
    const res = await this.executeWithRollback({
      errorTitle: "Failed to mark notifications as read",
      applyOptimistic: () => {
        const prev = this.notifications.map((n) => ({ ...n }));
        this.notifications = this.notifications.map((n) => {
          if (!userName || !n.userName || n.userName.toLowerCase() === userName.toLowerCase()) {
            return { ...n, isRead: true };
          }
          return n;
        });
        return () => {
          this.notifications = prev;
        };
      },
      request: () =>
        fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ markAllRead: true }),
        }),
    });
    return res.ok;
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

  async updateDealStatus(
    dealId: string,
    status: DealPayoutStatus
  ): Promise<{ success: boolean; message?: string }> {
    const res = await this.executeWithRollback<{ deal?: { id: string; status: DealPayoutStatus } }>({
      errorTitle: "Failed to update payout status",
      applyOptimistic: () => {
        const prev = this.deals.map((d) => ({ ...d }));
        this.deals = this.deals.map((d) => (d.id === dealId ? { ...d, status } : d));
        return () => {
          this.deals = prev;
        };
      },
      request: () =>
        fetch("/api/commissions", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dealId, status }),
        }),
      onSuccess: (payload) => {
        if (payload?.deal?.status) {
          this.deals = this.deals.map((d) =>
            d.id === dealId ? { ...d, status: payload.deal!.status } : d
          );
        }
      },
    });
    return { success: res.ok, message: res.error };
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

  async createCoBrokingListing(
    listing: Omit<CoBrokingListing, "id"> & { id?: string }
  ): Promise<CoBrokingListing | null> {
    const optimisticId = listing.id || generateUuid();
    const res = await this.executeWithRollback<{ listing?: CoBrokingListing }>({
      errorTitle: "Failed to publish co-broking listing",
      applyOptimistic: () => {
        const prev = [...this.coBrokingListings];
        const newListing: CoBrokingListing = { ...listing, id: optimisticId };
        this.coBrokingListings = [newListing, ...this.coBrokingListings];
        return () => {
          this.coBrokingListings = prev;
        };
      },
      request: () =>
        fetch("/api/co-broking", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: listing.title,
            locality: listing.locality,
            type: listing.type,
            priceDisplay: listing.priceDisplay,
            commissionSplit: listing.commissionSplit,
            sharedByAgent: listing.sharedByAgent,
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.listing) {
          this.coBrokingListings = this.coBrokingListings.map((cb) =>
            cb.id === optimisticId ? payload.listing! : cb
          );
        }
      },
    });
    if (!res.ok) return null;
    return res.payload?.listing || this.coBrokingListings[0] || null;
  }

  async updateCoBrokingAgreement(
    id: string,
    agreementStatus: "Signed by both" | "Waiting for partner"
  ): Promise<boolean> {
    const res = await this.executeWithRollback<{ listing?: CoBrokingListing }>({
      errorTitle: "Failed to update co-broking agreement",
      applyOptimistic: () => {
        const prev = this.coBrokingListings.map((cb) => ({ ...cb }));
        this.coBrokingListings = this.coBrokingListings.map((cb) =>
          cb.id === id
            ? {
                ...cb,
                agreementStatus,
                status: agreementStatus === "Signed by both" ? "Signed" : cb.status,
              }
            : cb
        );
        return () => {
          this.coBrokingListings = prev;
        };
      },
      request: () =>
        fetch("/api/co-broking", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, agreementStatus }),
        }),
      onSuccess: (payload) => {
        if (payload?.listing) {
          this.coBrokingListings = this.coBrokingListings.map((cb) =>
            cb.id === id ? { ...cb, ...payload.listing } : cb
          );
        }
      },
    });
    return res.ok;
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

  async createDocument(
    doc: Omit<DocumentItem, "id"> & { id?: string }
  ): Promise<DocumentItem | null> {
    const optimisticId = doc.id || generateUuid();
    const res = await this.executeWithRollback<{ document?: DocumentItem }>({
      errorTitle: "Failed to create document request",
      applyOptimistic: () => {
        const prev = [...this.documents];
        const newDoc: DocumentItem = { ...doc, id: optimisticId };
        this.documents = [newDoc, ...this.documents];
        return () => {
          this.documents = prev;
        };
      },
      request: () =>
        fetch("/api/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dealName: doc.dealName,
            docTitle: doc.docTitle,
            requiredFor: doc.requiredFor,
            status: doc.status,
            note: doc.note,
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.document) {
          this.documents = this.documents.map((d) =>
            d.id === optimisticId ? payload.document! : d
          );
        }
      },
    });
    if (!res.ok) return null;
    return res.payload?.document || this.documents[0] || null;
  }

  async updateDocumentStatus(
    docId: string,
    status: DocumentItem["status"],
    note?: string
  ): Promise<boolean> {
    const res = await this.executeWithRollback<{ document?: DocumentItem }>({
      errorTitle: "Failed to update document status",
      applyOptimistic: () => {
        const prev = this.documents.map((d) => ({ ...d }));
        this.documents = this.documents.map((d) =>
          d.id === docId ? { ...d, status, ...(note ? { note } : {}) } : d
        );
        return () => {
          this.documents = prev;
        };
      },
      request: () =>
        fetch("/api/documents", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: docId,
            status,
            ...(note !== undefined ? { note } : {}),
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.document) {
          this.documents = this.documents.map((d) =>
            d.id === docId ? { ...d, ...payload.document } : d
          );
        }
      },
    });
    return res.ok;
  }

  async createDeal(
    deal: Omit<Deal, "id"> & { id?: string; leadId?: string }
  ): Promise<Deal | null> {
    const optimisticId = deal.id || generateUuid();
    const res = await this.executeWithRollback<{ deal?: Deal }>({
      errorTitle: "Failed to register deal",
      applyOptimistic: () => {
        const prev = [...this.deals];
        const newDeal: Deal = { ...deal, id: optimisticId };
        this.deals = [newDeal, ...this.deals.filter((d) => d && d.id !== optimisticId)];
        return () => {
          this.deals = prev;
        };
      },
      request: () =>
        fetch("/api/commissions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(deal.leadId ? { leadId: deal.leadId } : {}),
            leadName: deal.leadName,
            propertyTitle: deal.propertyTitle,
            locality: deal.locality,
            builder: deal.builder,
            dealValue: deal.dealValue,
            commissionRate: deal.commissionRate,
            commissionAmount: deal.commissionAmount,
            agentSplit: deal.agentSplit,
            agentName: deal.agentName,
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.deal) {
          this.deals = this.deals.map((d) => (d.id === optimisticId ? payload.deal! : d));
        }
      },
    });
    if (!res.ok) return null;
    return res.payload?.deal || this.deals[0] || null;
  }

  async createChatterMessage(
    msg: Omit<ChatterMessage, "id" | "createdAt"> & { id?: string }
  ): Promise<ChatterMessage | null> {
    const optimisticId = msg.id || generateUuid();
    const res = await this.executeWithRollback<{ chatter?: ChatterMessage }>({
      errorTitle: "Failed to save note",
      applyOptimistic: () => {
        const prev = [...this.chatterMessages];
        const newMsg: ChatterMessage = {
          ...msg,
          id: optimisticId,
          createdAt: new Date().toISOString(),
        };
        this.chatterMessages = [...this.chatterMessages, newMsg];
        return () => {
          this.chatterMessages = prev;
        };
      },
      request: () =>
        fetch(`/api/leads/${encodeURIComponent(msg.leadId)}/chatter`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: msg.type,
            channel: msg.channel,
            content: msg.content,
            ...(msg.mentions ? { mentions: msg.mentions } : {}),
            ...(msg.metadata ? { metadata: msg.metadata } : {}),
          }),
        }),
      onSuccess: (payload) => {
        if (payload?.chatter) {
          this.chatterMessages = this.chatterMessages.map((m) =>
            m.id === optimisticId ? payload.chatter! : m
          );
        }
      },
    });
    if (!res.ok) return null;
    return res.payload?.chatter || this.chatterMessages[this.chatterMessages.length - 1] || null;
  }

  async createReferral(input: {
    referrerName: string;
    relation: string;
    mobile: string;
    pan?: string;
    upiId?: string;
    consentGranted: true;
    rewardAmount?: string;
  }): Promise<Referral | null> {
    const optimisticId = generateUuid();
    const res = await this.executeWithRollback<{ referral?: Referral }>({
      errorTitle: "Failed to enroll referrer",
      applyOptimistic: () => {
        const prev = [...this.referrals];
        const rec: Referral = {
          id: optimisticId,
          referrerName: input.referrerName,
          relation: input.relation,
          consentGranted: true,
          leadsSent: 0,
          closedDeals: 0,
          rewardAmount: input.rewardAmount || "₹0",
          rewardStatus: "No reward yet",
        };
        this.referrals = [rec, ...this.referrals];
        return () => {
          this.referrals = prev;
        };
      },
      request: () =>
        fetch("/api/referrals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }),
      onSuccess: (payload) => {
        if (payload?.referral) {
          this.referrals = this.referrals.map((r) =>
            r.id === optimisticId ? payload.referral! : r
          );
        }
      },
    });
    if (!res.ok) return null;
    return res.payload?.referral || this.referrals[0] || null;
  }

  async payReferralReward(id: string, paymentReference: string): Promise<boolean> {
    const res = await this.executeWithRollback<{ referral?: Referral }>({
      errorTitle: "Failed to update referral payout",
      applyOptimistic: () => {
        const prev = this.referrals.map((r) => ({ ...r }));
        this.referrals = this.referrals.map((r) =>
          r.id === id
            ? { ...r, rewardStatus: "Paid" as const, paymentReference }
            : r
        );
        return () => {
          this.referrals = prev;
        };
      },
      request: () =>
        fetch("/api/referrals", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "settle_one", id, paymentReference }),
        }),
      onSuccess: (payload) => {
        if (payload?.referral) {
          this.referrals = this.referrals.map((r) =>
            r.id === id ? { ...r, ...payload.referral } : r
          );
        }
      },
    });
    return res.ok;
  }
}

export const crmStore = new CrmStore();
export const gharsetuStore = crmStore;
export const store = crmStore;
