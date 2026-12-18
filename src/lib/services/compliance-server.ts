import db from "@/lib/db";
import { toE164 } from "@/lib/utils/phone-normalize";
import {
  COMPLIANCE_THRESHOLDS,
  ComplianceGateService,
  GateEvaluationResult,
} from "@/lib/services/compliance-gate";
import { checkDndStatus, isExternalNdncWired } from "@/lib/services/dnd-provider";
import {
  ConsentResolution,
  DndResolution,
  resolveConsentStatus,
  resolveDndStatus,
} from "@/lib/services/consent-status";
import { ComplianceChannel, CompliancePurpose, ConsentRecord, OptOutRecord } from "@/types/compliance";

export interface ServerComplianceParams {
  companyId: string;
  phoneE164: string;
  contactId?: string;
  contactName: string;
  leadId?: string;
  channel: ComplianceChannel;
  purpose: CompliancePurpose;
  triggeredBy: string;
  dltTemplateId?: string;
  persistLog?: boolean;
  overrideIstHour?: number;
}

/**
 * Loads real tenant consents, opt-outs, internal/external DND status, and CallLog metrics
 * from PostgreSQL and evaluates ComplianceGateService fail-closed.
 */
export async function evaluateServerCompliance(
  params: ServerComplianceParams
): Promise<GateEvaluationResult> {
  const phoneE164 = toE164(params.phoneE164);
  const now = new Date();
  const windowStart = new Date(
    now.getTime() - COMPLIANCE_THRESHOLDS.CALL_METRICS_WINDOW_DAYS * 24 * 3600 * 1000
  );
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 3600 * 1000);

  let consents: ConsentRecord[] | undefined;
  let consentsLookupFailed = false;
  try {
    const dbConsents = await db.consent.findMany({
      where: { companyId: params.companyId, phoneE164 },
      orderBy: { capturedAt: "desc" },
    });
    consents = dbConsents.map((c) => ({
      id: c.id,
      contactId: params.contactId || "",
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
  } catch (err) {
    console.error("[Compliance] Failed loading Consent records (failing closed):", err);
    consentsLookupFailed = true;
  }

  let optOuts: OptOutRecord[] | undefined;
  let optOutsLookupFailed = false;
  try {
    const dbOptOuts = await db.optOut.findMany({
      where: { companyId: params.companyId, phoneE164 },
      orderBy: { optedOutAt: "desc" },
    });
    optOuts = dbOptOuts.map((o) => ({
      id: o.id,
      phone_e164: o.phoneE164,
      channel: ((o.channels && o.channels[0]) as OptOutRecord["channel"]) || "all",
      scope: "tenant",
      reason: o.reason || "opt_out",
      createdAt: o.optedOutAt.toISOString(),
    }));
  } catch (err) {
    console.error("[Compliance] Failed loading OptOut records (failing closed):", err);
    optOutsLookupFailed = true;
  }

  const dndResult = await checkDndStatus({
    companyId: params.companyId,
    phoneE164,
  });

  let recentCallLogs:
    | Array<{ status: string; autoAction?: string | null; createdAt: Date }>
    | undefined;
  let callMetricsLookupFailed = false;
  let leadPastCalls: Array<{ createdAt: string; outcome?: string }> | undefined;
  let leadPastMessagesToday = 0;
  let frequencyLookupFailed = false;

  try {
    const [companyCalls, leadCalls, messagesTodayCount] = await Promise.all([
      db.callLog.findMany({
        where: {
          companyId: params.companyId,
          createdAt: { gte: windowStart },
        },
        select: { status: true, autoAction: true, createdAt: true },
        take: 500,
        orderBy: { createdAt: "desc" },
      }),
      db.callLog.findMany({
        where: {
          companyId: params.companyId,
          createdAt: { gte: sevenDaysAgo },
          ...(params.leadId
            ? { OR: [{ leadId: params.leadId }, { callerNumber: phoneE164 }] }
            : { callerNumber: phoneE164 }),
        },
        select: { createdAt: true, autoAction: true },
        orderBy: { createdAt: "desc" },
      }),
      db.whatsAppMessage.count({
        where: {
          companyId: params.companyId,
          phone: phoneE164,
          createdAt: { gte: oneDayAgo },
        },
      }),
    ]);

    recentCallLogs = companyCalls;
    leadPastCalls = leadCalls.map((c) => ({
      createdAt: c.createdAt.toISOString(),
      outcome: c.autoAction?.toLowerCase().includes("not interested")
        ? "not_interested"
        : undefined,
    }));
    leadPastMessagesToday = messagesTodayCount;
  } catch (err) {
    console.error("[Compliance] Failed loading CallLog telemetry (failing closed):", err);
    callMetricsLookupFailed = true;
    frequencyLookupFailed = true;
  }

  const evaluation = ComplianceGateService.evaluate({
    contactId: params.contactId || params.leadId || "",
    contactName: params.contactName,
    phone: phoneE164,
    leadId: params.leadId,
    channel: params.channel,
    purpose: params.purpose,
    triggeredBy: params.triggeredBy,
    consents,
    consentsLookupFailed,
    optOuts,
    optOutsLookupFailed,
    dndResult,
    recentCallLogs,
    callMetricsLookupFailed,
    leadPastCalls,
    frequencyLookupFailed,
    leadPastMessagesToday,
    dltTemplateId: params.dltTemplateId,
    evaluatedAt: now,
    overrideIstHour: params.overrideIstHour,
  });

  if (params.persistLog !== false) {
    try {
      await db.complianceLog.create({
        data: {
          companyId: params.companyId,
          phoneE164,
          channel: params.channel,
          decision: evaluation.decision,
          reason: evaluation.reason,
          ruleTriggered: params.triggeredBy,
        },
      });
    } catch (logErr) {
      console.error("[Compliance] Failed to persist ComplianceLog:", logErr);
    }
  }

  return evaluation;
}

export interface LeadComplianceSnapshot {
  call: ConsentResolution;
  whatsapp: ConsentResolution;
  dnd: DndResolution;
}

/**
 * Computes live per-lead compliance state using the exact same single source of truth
 * (`resolveConsentStatus` + `checkDndStatus` + `resolveDndStatus`) used by all outbound channels.
 */
export async function evaluateLeadComplianceSnapshot(params: {
  companyId: string;
  phoneE164: string;
  contactId?: string | null;
  purpose?: CompliancePurpose;
}): Promise<LeadComplianceSnapshot> {
  const normalizedPhone = params.phoneE164 ? toE164(params.phoneE164) : "";
  const purpose = params.purpose || "service";

  let consentsLookupFailed = false;
  let optOutsLookupFailed = false;
  let consents: ConsentRecord[] = [];
  let optOuts: OptOutRecord[] = [];

  try {
    const dbConsents = normalizedPhone
      ? await db.consent.findMany({
          where: { companyId: params.companyId, phoneE164: normalizedPhone },
          orderBy: { capturedAt: "desc" },
        })
      : [];
    consents = dbConsents.map((c) => ({
      id: c.id,
      contactId: params.contactId || "",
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
  } catch (err) {
    console.error("[ComplianceSnapshot] Failed loading consents (failing closed):", err);
    consentsLookupFailed = true;
  }

  try {
    const dbOptOuts = normalizedPhone
      ? await db.optOut.findMany({
          where: { companyId: params.companyId, phoneE164: normalizedPhone },
          orderBy: { optedOutAt: "desc" },
        })
      : [];
    optOuts = dbOptOuts.map((o) => ({
      id: o.id,
      phone_e164: o.phoneE164,
      channel: ((o.channels && o.channels[0]) as OptOutRecord["channel"]) || "all",
      scope: "tenant",
      reason: o.reason || "opt_out",
      createdAt: o.optedOutAt.toISOString(),
    }));
  } catch (err) {
    console.error("[ComplianceSnapshot] Failed loading opt-outs (failing closed):", err);
    optOutsLookupFailed = true;
  }

  const dndLookup = normalizedPhone
    ? await checkDndStatus({ companyId: params.companyId, phoneE164: normalizedPhone })
    : {
        isDnd: true,
        source: "internal_db",
        reason: "Phone number missing (DND status unknown)",
        lookupFailed: true,
        externalChecked: false,
      };

  const dnd = resolveDndStatus({
    dndResult: dndLookup,
    purpose,
    externalNdncWired: isExternalNdncWired(),
  });

  const call = resolveConsentStatus({
    phone: normalizedPhone,
    contactId: params.contactId || undefined,
    channel: "call",
    purpose,
    consents,
    consentsLookupFailed,
    optOuts,
    optOutsLookupFailed,
  });

  const whatsapp = resolveConsentStatus({
    phone: normalizedPhone,
    contactId: params.contactId || undefined,
    channel: "whatsapp",
    purpose,
    consents,
    consentsLookupFailed,
    optOuts,
    optOutsLookupFailed,
  });

  return { call, whatsapp, dnd };
}
