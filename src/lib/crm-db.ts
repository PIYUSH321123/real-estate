import db from "@/lib/db";
import { verifyCompanyJwtPayload } from "@/lib/auth-server";
import { ForbiddenError } from "@/lib/tenant-guard";
import {
  Lead,
  Contact,
  Property,
  SiteVisit,
  Deal,
  DealPayoutStatus,
  FollowUpTask,
  NotificationItem,
  CoBrokingListing,
  DocumentItem,
  Referral,
  CallLog,
  AuditLog,
  CrmActivity,
  CrmActivityType,
  ChatterMessage,
  ChatterMessageType,
  ChatterChannel,
  LostReason,
  PropertyStatus,
  PropertyType,
  SiteVisitStatus,
  TaskType,
  TaskStatus,
  TaskPriority,
  NotificationType,
  LeadSource,
  LeadStatus,
  UserRole,
} from "@/types/real-estate";
import {
  ComplianceLog,
  ComplianceStats,
  ConsentRecord,
  NumberRouteItem,
  OptOutRecord,
} from "@/types/compliance";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { normalizePhone, toE164 } from "@/lib/utils/phone-normalize";
import { ComplianceGateService } from "@/lib/services/compliance-gate";
import { isExternalNdncWired } from "@/lib/services/dnd-provider";
import { resolveConsentStatus, resolveDndStatus } from "@/lib/services/consent-status";

export interface CrmSessionContext {
  companyId: string;
  companySlug: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: UserRole;
}

export async function getCrmSessionContext(): Promise<CrmSessionContext | null> {
  const payload = await verifyCompanyJwtPayload();
  if (!payload) {
    return null;
  }

  const user = await db.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      companyId: true,
      company: {
        select: {
          id: true,
          slug: true,
          status: true,
        },
      },
    },
  });

  if (!user || user.companyId !== payload.companyId || !user.company) {
    return null;
  }

  if (!user.isActive) {
    throw new ForbiddenError(
      "Your account has been deactivated. Contact your workspace administrator.",
      "USER_DEACTIVATED"
    );
  }

  if (user.company.status !== "Active") {
    throw new ForbiddenError(
      "This organization workspace is suspended or inactive.",
      "COMPANY_SUSPENDED"
    );
  }

  return {
    companyId: user.companyId,
    companySlug: user.company.slug,
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    userRole: user.role as unknown as UserRole,
  };
}

export function formatRupeeShort(paiseOrRupees: bigint | number, isPaise = true): string {
  const rupees = isPaise ? Number(paiseOrRupees) / 100 : Number(paiseOrRupees);
  if (!Number.isFinite(rupees) || rupees <= 0) return "₹0";
  if (rupees >= 10000000) return `₹${(rupees / 10000000).toFixed(2)} Cr`;
  if (rupees >= 100000) return `₹${Math.round(rupees / 100000)} L`;
  return `₹${Math.round(rupees).toLocaleString("en-IN")}`;
}

export function parseBudgetToPaise(display?: string): number {
  if (!display) return 0;
  const lower = display.toLowerCase();
  const num = parseFloat(display.replace(/[^0-9.]/g, "") || "0");
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (lower.includes("cr")) return Math.round(num * 10000000 * 100);
  if (lower.includes("l")) return Math.round(num * 100000 * 100);
  return Math.round(num * 100);
}

export async function loadFullCrmBootstrap(
  companyId: string,
  options?: { limit?: number; includeActivityDetails?: boolean }
) {
  const safeLimit = Math.min(Math.max(options?.limit ?? 50, 1), 100);
  const logLimit = Math.min(safeLimit, 50);
  const includeDetails = options?.includeActivityDetails ?? false;

  const [
    dbContacts,
    dbLeads,
    dbProps,
    dbVisits,
    dbFollowUps,
    dbDeals,
    dbNotifications,
    dbCoBroking,
    dbDocuments,
    dbLoans,
    dbReferrals,
    dbCalls,
    dbWhatsApp,
    dbNumberRoutes,
    dbComplianceLogs,
    dbConsents,
    dbOptOuts,
    dbDndEntries,
    dbAuditLogs,
    dbLostReasons,
    dbUsers,
  ] = await Promise.all([
    db.contact.findMany({ where: { companyId }, orderBy: { updatedAt: "desc" }, take: safeLimit }),
    db.lead.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: safeLimit,
      include: {
        assignedTherapist: { select: { id: true, name: true } },
        ...(includeDetails
          ? {
              activities: { orderBy: { createdAt: "desc" }, take: 20 },
              crmActivities: { orderBy: { dueDate: "asc" }, take: 20 },
              chatterMessages: { orderBy: { createdAt: "asc" }, take: 20 },
            }
          : {}),
      },
    }),
    db.property.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: safeLimit }),
    db.siteVisit.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: safeLimit,
      include: {
        lead: { select: { name: true, mobile: true } },
        property: { select: { title: true, locality: true } },
      },
    }),
    db.followUpTask.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: safeLimit }),
    db.deal.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: safeLimit,
      include: { lead: { select: { name: true, locality: true } } },
    }),
    db.notification.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: logLimit }),
    db.coBrokingListing.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: safeLimit }),
    db.documentRecord.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: safeLimit }),
    db.loanApplication.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: safeLimit }),
    db.referral.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: safeLimit,
      select: {
        id: true,
        referrerName: true,
        relation: true,
        mobileMasked: true,
        panMasked: true,
        upiMasked: true,
        consentGranted: true,
        leadsSent: true,
        closedDeals: true,
        rewardAmount: true,
        rewardStatus: true,
        paymentReference: true,
        settledAt: true,
        leads: {
          where: { companyId },
          select: {
            id: true,
            deals: {
              where: {
                companyId,
                status: { notIn: ["Cancelled", "Draft", "CANCELLED", "DRAFT"] },
              },
              select: { id: true },
            },
          },
        },
      },
    }),
    db.callLog.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: logLimit }),
    db.whatsAppMessage.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: logLimit }),
    db.numberRoute.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.complianceLog.findMany({ where: { companyId }, orderBy: { evaluatedAt: "desc" }, take: logLimit }),
    db.consent.findMany({ where: { companyId }, orderBy: { capturedAt: "desc" }, take: logLimit }),
    db.optOut.findMany({ where: { companyId }, orderBy: { optedOutAt: "desc" }, take: logLimit }),
    db.dndEntry.findMany({ where: { companyId, isActive: true }, orderBy: { registeredAt: "desc" }, take: logLimit }),
    db.auditLog.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: logLimit }),
    db.lostReason.findMany({ where: { isActive: true }, orderBy: { displayOrder: "asc" }, take: 50 }),
    db.user.findMany({
      where: { companyId, isActive: true },
      take: 100,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        miniSiteSlug: true,
        miniSiteTemplate: true,
        miniSiteHeadline: true,
        miniSiteBio: true,
        updatedAt: true,
      },
    }),
  ]);

  const contacts: Contact[] = dbContacts.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phoneE164,
    normalizedPhone: normalizePhone(c.phoneE164),
    email: c.email || undefined,
    city: c.city || "",
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }));

  const activities: Lead["activities"] = [];
  const crmActivities: CrmActivity[] = [];
  const chatterMessages: ChatterMessage[] = [];

  const leads: Lead[] = dbLeads.map((l) => {
    const budgetPaiseNum = l.budgetPaise ? Number(l.budgetPaise) : parseBudgetToPaise(l.budgetDisplay || "");
    const scoreMeta = calculateLeadScore({
      status: (l.status as LeadStatus) || "New",
      budgetDisplay: l.budgetDisplay || "",
      budgetPaise: budgetPaiseNum,
      bhk: l.bhk || "",
      locality: l.locality || "",
      source: (l.source as LeadSource) || "Website",
    });

    const leadWithNested = l as typeof l & {
      activities?: Array<{
        id: string;
        leadId: string;
        type: string;
        title: string;
        description: string;
        operator: string | null;
        createdAt: Date;
      }>;
      crmActivities?: Array<{
        id: string;
        leadId: string;
        type: string;
        summary: string;
        dueDate: Date;
        status: string;
        assignedToName: string;
        doneAt: Date | null;
        doneByName: string | null;
        feedback: string | null;
        nextActivityId: string | null;
        createdAt: Date;
        updatedAt: Date;
      }>;
      chatterMessages?: Array<{
        id: string;
        leadId: string;
        type: string;
        channel: string;
        content: string;
        authorId: string | null;
        authorName: string;
        authorRole: string | null;
        mentions: string[];
        metadata: unknown;
        createdAt: Date;
      }>;
    };

    const leadActs = (leadWithNested.activities || []).map((a) => ({
      id: a.id,
      leadId: a.leadId,
      type: (a.type as "stage_change" | "call" | "whatsapp" | "site_visit" | "note" | "task" | "brochure_view" | "form") || "note",
      title: a.title,
      description: a.description,
      operator: a.operator || undefined,
      createdByName: a.operator || undefined,
      createdAt: a.createdAt.toISOString(),
    }));
    activities!.push(...leadActs);

    for (const ca of leadWithNested.crmActivities || []) {
      crmActivities.push({
        id: ca.id,
        leadId: ca.leadId,
        type: (ca.type as CrmActivityType) || "Call",
        summary: ca.summary,
        dueDate: ca.dueDate.toISOString().split("T")[0],
        status: (ca.status as "pending" | "done" | "cancelled") || "pending",
        assignedToName: ca.assignedToName,
        doneAt: ca.doneAt?.toISOString(),
        doneByName: ca.doneByName || undefined,
        feedback: ca.feedback || undefined,
        nextActivityId: ca.nextActivityId || undefined,
        createdAt: ca.createdAt.toISOString(),
        updatedAt: ca.updatedAt.toISOString(),
      });
    }

    for (const cm of leadWithNested.chatterMessages || []) {
      chatterMessages.push({
        id: cm.id,
        leadId: cm.leadId,
        type: (cm.type as ChatterMessageType) || "internal_note",
        channel: (cm.channel as ChatterChannel) || "internal",
        content: cm.content,
        authorId: cm.authorId || undefined,
        authorName: cm.authorName,
        authorRole: cm.authorRole || undefined,
        mentions: cm.mentions || [],
        metadata: (cm.metadata as Record<string, unknown> | null) || undefined,
        createdAt: cm.createdAt.toISOString(),
      });
    }

    return {
      id: l.id,
      tenantId: l.companyId,
      contactId: l.contactId || undefined,
      name: l.name,
      mobile: l.mobile,
      normalizedPhone: normalizePhone(l.mobile),
      phoneE164: l.phoneE164 || toE164(l.mobile),
      email: l.email || undefined,
      budgetDisplay: l.budgetDisplay || formatRupeeShort(budgetPaiseNum, true),
      budgetPaise: budgetPaiseNum,
      bhk: l.bhk || "",
      locality: l.locality || "",
      city: l.city || "",
      source: (l.source as LeadSource) || "Website",
      assignedAgent: l.assignedAgentName || l.assignedTherapist?.name || "Unassigned",
      assignedAgentId: l.assignedTherapistId || undefined,
      status: (l.status as LeadStatus) || "New",
      lostReason: l.lostReason || undefined,
      score: l.score || scoreMeta.score,
      heat: (l.score || scoreMeta.score) >= 75 ? "Hot" : (l.score || scoreMeta.score) >= 45 ? "Warm" : "Cold",
      scoreReason: scoreMeta.reason,
      notes: l.notes || undefined,
      activities: leadActs,
      createdAt: l.createdAt.toISOString(),
      updatedAt: l.updatedAt.toISOString(),
    };
  });

  const properties: Property[] = dbProps.map((p) => ({
    id: p.id,
    slug: p.slug || p.id,
    title: p.title,
    project: p.builder || p.title,
    locality: p.locality,
    city: p.city || "",
    bhk: p.bhk,
    sqft: p.carpetAreaSqft || 0,
    price: p.pricePaise ? Number(p.pricePaise) / 100 : 0,
    pricePaise: p.pricePaise ? Number(p.pricePaise) : undefined,
    priceDisplay: p.priceDisplay,
    status: (p.status as PropertyStatus) || "Ready",
    type: (p.type as PropertyType) || "Apartment",
    imageUrl: p.imageUrl || undefined,
    builder: p.builder || undefined,
    possessionDate: p.possessionDate || undefined,
    reraNumber: p.reraId || undefined,
    amenities: p.amenities || [],
    description: p.description || undefined,
    tower: p.tower || undefined,
    floor: p.floor ?? undefined,
    unitNumber: p.unitNumber || undefined,
    facing: (p.facing as Property["facing"]) || undefined,
    furnishing: (p.furnishing as Property["furnishing"]) || undefined,
    carpetAreaSqft: p.carpetAreaSqft || undefined,
    isShared: p.isShared,
    coBrokeSplit: p.coBrokeSplit || undefined,
  }));

  const siteVisits: SiteVisit[] = dbVisits.map((v) => ({
    id: v.id,
    leadId: v.leadId,
    leadName: v.lead?.name || "",
    leadMobile: v.lead?.mobile || "",
    propertyId: v.propertyId,
    propertyTitle: v.property?.title || "",
    locality: v.property?.locality || "",
    date: v.scheduledDate,
    time: v.scheduledTime,
    status: (v.status as SiteVisitStatus) || "Confirmed",
    agentName: v.agentName || "Unassigned",
    feedback: (v.clientFeedback as SiteVisit["feedback"]) || undefined,
  }));

  const followUps: FollowUpTask[] = dbFollowUps.map((t) => ({
    id: t.id,
    leadId: t.leadId || "",
    leadName: t.leadName,
    leadMobile: t.leadMobile || undefined,
    leadBhk: t.leadBhk || undefined,
    leadLocality: t.leadLocality || undefined,
    task: t.task,
    taskType: (t.taskType as TaskType) || "general",
    agentName: t.agentName,
    agentId: t.agentId || undefined,
    dueDate: t.dueDate,
    dueTime: t.dueTime || undefined,
    status: (t.status as TaskStatus) || "Due today",
    overdueDays: t.overdueDays || undefined,
    priority: (t.priority as TaskPriority) || "Medium",
    completedAt: t.completedAt?.toISOString() || null,
    snoozedUntil: t.snoozedUntil || null,
    snoozeCount: t.snoozeCount,
    autoRuleTrigger: (t.autoRuleTrigger as FollowUpTask["autoRuleTrigger"]) || undefined,
    createdAt: t.createdAt.toISOString(),
  }));

  const deals: Deal[] = dbDeals.map((d) => ({
    id: d.id,
    leadName: d.lead?.name || "",
    propertyTitle: d.propertyTitle || "",
    locality: d.locality || d.lead?.locality || "",
    builder: d.builder || "",
    dealValue: formatRupeeShort(d.dealValuePaise, true),
    commissionRate: d.commissionRate ?? 2.0,
    commissionAmount: formatRupeeShort(d.brokeragePaise, true),
    agentSplit: d.agentSplit || "₹0",
    agentName: d.agentName || "Unassigned",
    status: (d.status as DealPayoutStatus) || "Pending",
    date: d.createdAt.toISOString().split("T")[0],
    dueDate: d.dueDate || undefined,
  }));

  const notifications: NotificationItem[] = dbNotifications.map((n) => ({
    id: n.id,
    userId: n.userId || undefined,
    userName: n.userName || undefined,
    type: (n.type as NotificationType) || "task",
    title: n.title,
    message: n.message,
    linkUrl: n.linkUrl || undefined,
    isRead: n.isRead,
    severity: (n.severity as "urgent" | "warning" | "info") || "info",
    isUrgent: n.isUrgent,
    createdAt: n.createdAt.toISOString(),
  }));

  const coBrokingListings: CoBrokingListing[] = dbCoBroking.map((cb) => ({
    id: cb.id,
    title: cb.title,
    locality: cb.locality,
    sharedByAgent: cb.sharedByAgent,
    type: cb.type,
    priceDisplay: cb.priceDisplay,
    commissionSplit: cb.commissionSplit,
    status: (cb.status as CoBrokingListing["status"]) || "Available",
    agreementStatus: (cb.agreementStatus as CoBrokingListing["agreementStatus"]) || undefined,
  }));

  const documents: DocumentItem[] = dbDocuments.map((d) => ({
    id: d.id,
    dealName: d.dealName,
    docTitle: d.docTitle,
    status: (d.status as DocumentItem["status"]) || "Draft",
    note: d.note,
    requiredFor: d.requiredFor,
  }));

  const loans = dbLoans.map((l) => ({
    id: l.id,
    leadId: l.leadId || undefined,
    clientName: l.clientName,
    propertyTitle: l.propertyTitle || undefined,
    bankName: l.bankName,
    loanAmount: l.loanAmount,
    interestRate: l.interestRate,
    tenureYears: l.tenureYears,
    emiDisplay: l.emiDisplay || undefined,
    stage: l.stage,
    agentName: l.agentName || undefined,
    notes: l.notes || undefined,
    createdAt: l.createdAt.toISOString(),
  }));

  const referrals: Referral[] = dbReferrals.map((r) => {
    const computedLeads = r.leads.length;
    const computedDeals = r.leads.reduce((acc, l) => acc + l.deals.length, 0);
    const derivedStatus: Referral["rewardStatus"] =
      r.rewardStatus === "Paid"
        ? "Paid"
        : r.rewardStatus === "Due" || computedDeals > 0
          ? "Due"
          : "No reward yet";

    return {
      id: r.id,
      referrerName: r.referrerName,
      relation: r.relation,
      mobileMasked: r.mobileMasked,
      panMasked: r.panMasked,
      upiMasked: r.upiMasked,
      consentGranted: r.consentGranted,
      leadsSent: computedLeads,
      closedDeals: computedDeals,
      rewardAmount: r.rewardAmount,
      rewardStatus: derivedStatus,
      paymentReference: r.paymentReference,
      settledAt: r.settledAt ? r.settledAt.toISOString() : null,
    };
  });

  const calls: CallLog[] = dbCalls.map((c) => ({
    id: c.id,
    callerNumber: c.callerNumber,
    callerName: c.callerName || undefined,
    time: c.createdAt.toISOString(),
    duration: c.duration,
    status: (c.status as "Missed" | "Answered") || "Answered",
    autoAction: c.autoAction,
    summary: c.summary || undefined,
    aiAnalyzed: c.aiAnalyzed,
  }));

  const whatsappMessages = dbWhatsApp.map((w) => ({
    id: w.id,
    leadId: w.leadId || undefined,
    contactName: w.contactName,
    phone: w.phone,
    sender: (w.sender as "agent" | "client" | "system") || "agent",
    content: w.content,
    messageType: w.messageType,
    status: w.status,
    createdAt: w.createdAt.toISOString(),
  }));

  const dbMappedRoutes: NumberRouteItem[] = dbNumberRoutes.map((nr) => ({
    id: nr.id,
    number: nr.virtualNumber,
    displayNumber: nr.virtualNumber,
    series: nr.seriesType === "140-series" ? "140 (promotional)" : "1600 (service)",
    use: nr.sourceChannel,
    status: nr.isActive ? "Active" : "Not set up",
    purpose: nr.seriesType === "140-series" ? "promotional" : "service",
    source: "Database Route",
    description: nr.assignedAgent ? `Assigned to ${nr.assignedAgent}` : undefined,
  }));
  const { mergeConfiguredNumberRoutes } = await import("@/lib/services/configured-numbers");
  const numberRoutes = mergeConfiguredNumberRoutes(dbMappedRoutes);

  const consents: ConsentRecord[] = dbConsents.map((c) => ({
    id: c.id,
    contactId: "",
    phone_e164: c.phoneE164,
    channel: ((c.channels && c.channels[0]) as ConsentRecord["channel"]) || "call",
    channels: (c.channels as ConsentRecord["channels"]) || ["call"],
    purpose: (c.purpose as ConsentRecord["purpose"]) || "service",
    source: c.url ? c.url : "database",
    status: "active",
    proof: {
      text_version: c.textVersion,
      url: c.url || "",
      ip: c.ip || "",
      timestamp: c.capturedAt.toISOString(),
    },
    createdAt: c.capturedAt.toISOString(),
  }));

  const optOuts: OptOutRecord[] = dbOptOuts.map((o) => ({
    id: o.id,
    phone_e164: o.phoneE164,
    channel: ((o.channels && o.channels[0]) as OptOutRecord["channel"]) || "all",
    scope: "tenant",
    reason: o.reason || "opt_out",
    createdAt: o.optedOutAt.toISOString(),
  }));

  const dndPhoneMap = new Map(
    dbDndEntries.map((d) => [toE164(d.phoneE164), d])
  );

  const externalNdncWired = isExternalNdncWired();
  for (const lead of leads) {
    const rawPhone = lead.phoneE164 || toE164(lead.mobile || "");
    const dndEntry = rawPhone ? dndPhoneMap.get(rawPhone) : undefined;
    lead.complianceSummary = {
      call: resolveConsentStatus({
        phone: rawPhone,
        contactId: lead.contactId,
        channel: "call",
        purpose: "service",
        consents,
        optOuts,
      }),
      whatsapp: resolveConsentStatus({
        phone: rawPhone,
        contactId: lead.contactId,
        channel: "whatsapp",
        purpose: "service",
        consents,
        optOuts,
      }),
      dnd: resolveDndStatus({
        dndResult: rawPhone
          ? dndEntry
            ? {
                isDnd: true,
                source: dndEntry.source,
                reason: dndEntry.reason || "Number is on DND",
                externalChecked: externalNdncWired,
              }
            : {
                isDnd: false,
                source: "internal_db",
                reason: "Clear on internal DND registry",
                externalChecked: externalNdncWired,
              }
          : undefined,
        purpose: "service",
        externalNdncWired,
      }),
    };
  }

  const complianceLogs: ComplianceLog[] = dbComplianceLogs.map((cl) => {
    const ch = (cl.channel || "call").toLowerCase();
    const isMsg = ch === "whatsapp" || ch === "sms" || ch === "email";
    const evalChannel: "call" | "whatsapp" | "sms" | "email" =
      ch === "whatsapp" || ch === "sms" || ch === "email" ? ch : "call";
    const logType: ComplianceLog["type"] =
      ch === "whatsapp"
        ? "WhatsApp · service"
        : ch === "sms"
        ? "SMS · transactional"
        : "AI call · service";
    const normalizedPhone = toE164(cl.phoneE164);
    const dndMatch = dndPhoneMap.get(normalizedPhone);
    const leadCalls = dbCalls
      .filter((c) => toE164(c.callerNumber) === normalizedPhone)
      .map((c) => ({ createdAt: c.createdAt.toISOString() }));

    const evaluated = ComplianceGateService.evaluate({
      contactId: "",
      contactName: normalizedPhone,
      phone: normalizedPhone,
      channel: evalChannel,
      purpose: "service",
      triggeredBy: cl.ruleTriggered || "system",
      consents,
      optOuts,
      dndResult: dndMatch
        ? {
            isDnd: true,
            source: dndMatch.source,
            reason: dndMatch.reason || "Number is on DND",
          }
        : {
            isDnd: false,
            source: "internal_db",
            reason: "Clear on internal DND registry",
          },
      recentCallLogs: dbCalls,
      leadPastCalls: leadCalls,
      evaluatedAt: cl.evaluatedAt,
    });

    return {
      id: cl.id,
      subject: isMsg ? "message" : "call",
      contactId: "",
      contactName: cl.phoneE164,
      contactPhone: cl.phoneE164,
      type: logType,
      checks: evaluated.checks,
      decision: (cl.decision as ComplianceLog["decision"]) || evaluated.decision,
      reason: cl.reason || evaluated.reason,
      numberSeries: evaluated.numberSeries,
      triggeredBy: cl.ruleTriggered || "system",
      createdAt: cl.evaluatedAt.toISOString(),
    };
  });

  const auditLogs: AuditLog[] = dbAuditLogs.map((a) => ({
    id: a.id,
    entityType: (a.entityType as AuditLog["entityType"]) || "lead",
    entityId: a.entityId,
    action: (a.action as AuditLog["action"]) || "UPDATE",
    actorId: a.actorId,
    actorName: a.actorName,
    actorRole: (a.actorRole as UserRole) || "ADMIN",
    changes: (a.changes as Record<string, unknown> | undefined) || undefined,
    createdAt: a.createdAt.toISOString(),
  }));

  const lostReasons: LostReason[] = dbLostReasons.map((r) => ({
    id: r.id,
    code: r.code,
    label: r.label,
    description: r.description || undefined,
    isActive: r.isActive,
    displayOrder: r.displayOrder,
  }));

  const agentMiniSites = dbUsers.map((u) => ({
    id: u.id,
    userId: u.id,
    agentName: u.name,
    agentEmail: u.email,
    slug: u.miniSiteSlug || "",
    template: u.miniSiteTemplate || "Clean",
    headline: u.miniSiteHeadline || "",
    bio: u.miniSiteBio || "",
    whatsappPhone: u.phone || "",
    published: Boolean(u.miniSiteSlug),
    updatedAt: u.updatedAt.toISOString(),
  }));

  const totalLeads = leads.length;
  const leadsWithConsent = leads.filter((l) => {
    const p = toE164(l.mobile);
    return consents.some((c) => toE164(c.phone_e164) === p && c.status === "active");
  }).length;
  const totalLogs = complianceLogs.length;
  const blockedLogs = complianceLogs.filter((l) => l.decision === "Blocked").length;
  const answeredCalls = calls.filter((c) => c.status === "Answered").length;
  const blockRatePct = totalLogs > 0 ? Number(((blockedLogs / totalLogs) * 100).toFixed(1)) : 0;

  const activeNumbersCount = numberRoutes.filter(
    (r) => r.status === "Active" || r.status === "Configured"
  ).length;
  const hasHealthSignal = totalLogs > 0 || calls.length > 0;

  const complianceStats: ComplianceStats = {
    leadsWithCallConsentPct: totalLeads > 0 ? Math.round((leadsWithConsent / totalLeads) * 100) : 0,
    leadsWithCallConsentCount: leadsWithConsent,
    totalLeads,
    callsBlockedMtd: blockedLogs,
    optOutsMtd: optOuts.length,
    aiAnswerRatePct: calls.length > 0 ? Math.round((answeredCalls / calls.length) * 100) : 0,
    answeredCalls,
    totalCalls: calls.length,
    blockRatePct,
    totalEvaluations: totalLogs,
    configuredNumbersCount: activeNumbersCount,
    numberHealth:
      activeNumbersCount === 0
        ? "No numbers"
        : !hasHealthSignal
        ? "No telemetry"
        : blockRatePct > 15
        ? "Warning"
        : "Good",
    isSpamPaused: false,
  };

  return {
    contacts,
    leads,
    activities,
    auditLogs,
    properties,
    followUps,
    siteVisits,
    deals,
    notifications,
    coBrokingListings,
    documents,
    crmActivities,
    chatterMessages,
    lostReasons,
    consents,
    optOuts,
    complianceLogs,
    numberRoutes,
    complianceStats,
    agentMiniSites,
    calls,
    whatsappMessages,
    loans,
    referrals,
  };
}
