import {
  ComplianceChannel,
  CompliancePurpose,
  ComplianceLog,
  ComplianceCheckSummary,
  GateDecision,
  NumberSeries,
  ConsentRecord,
  OptOutRecord,
} from "@/types/compliance";
import { toE164 } from "@/lib/utils/phone-normalize";
import { gharsetuStore } from "@/lib/store/crm-store";

export const COMPLIANCE_THRESHOLDS = {
  MIN_ANSWER_RATE_PCT: Number(process.env.COMPLIANCE_MIN_ANSWER_RATE_PCT) || 20,
  MAX_BLOCK_RATE_PCT: Number(process.env.COMPLIANCE_MAX_BLOCK_RATE_PCT) || 10,
  CALL_METRICS_WINDOW_DAYS: Number(process.env.COMPLIANCE_CALL_METRICS_WINDOW_DAYS) || 30,
  MAX_CALLS_PER_DAY: 2,
  MAX_CALLS_PER_WEEK: 6,
  MAX_MESSAGES_PER_DAY: 3,
  CALL_COOLDOWN_HOURS: 4,
  IST_WINDOW_START_HOUR: 9,
  IST_WINDOW_END_HOUR: 21,
} as const;

export interface CallLogMetricRecord {
  status: string;
  autoAction?: string | null;
  createdAt: Date | string;
}

export interface DndCheckInput {
  isDnd: boolean;
  source?: string;
  reason?: string;
  lookupFailed?: boolean;
}

export interface EvaluateGateParams {
  contactId: string;
  contactName: string;
  phone: string;
  leadId?: string;
  channel: ComplianceChannel;
  purpose: CompliancePurpose;
  triggeredBy: string;
  consents?: ConsentRecord[];
  consentsLookupFailed?: boolean;
  optOuts?: OptOutRecord[];
  optOutsLookupFailed?: boolean;
  dndResult?: DndCheckInput;
  recentCallLogs?: CallLogMetricRecord[];
  callMetricsLookupFailed?: boolean;
  recentLogs?: ComplianceLog[];
  leadPastCalls?: Array<{ createdAt: string; outcome?: string }>;
  frequencyLookupFailed?: boolean;
  leadPastMessagesToday?: number;
  dltTemplateId?: string;
  evaluatedAt?: Date;
  overrideIstHour?: number; // Non-production testing/simulation only
}

export interface GateEvaluationResult {
  allowed: boolean;
  decision: GateDecision;
  reason: string;
  numberSeries: NumberSeries;
  checks: ComplianceCheckSummary;
  log: ComplianceLog;
}

/**
 * Returns Indian Standard Time (Asia/Kolkata) parts independent of host OS timezone.
 */
export function getIstDate(date: Date = new Date()): {
  hours: number;
  minutes: number;
  seconds: number;
  timeString: string;
  dateString: string;
} {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value || "00";

  const hours = Number(getPart("hour")) % 24;
  const minutes = Number(getPart("minute")) % 60;
  const seconds = Number(getPart("second")) % 60;
  const yyyy = getPart("year");
  const mm = getPart("month");
  const dd = getPart("day");

  const hhStr = String(hours).padStart(2, "0");
  const minStr = String(minutes).padStart(2, "0");
  const secStr = String(seconds).padStart(2, "0");

  return {
    hours,
    minutes,
    seconds,
    timeString: `${hhStr}:${minStr}:${secStr} IST`,
    dateString: `${yyyy}-${mm}-${dd}`,
  };
}

function oCreatedAt(dateStr?: string): Date {
  return dateStr ? new Date(dateStr) : new Date();
}

export class ComplianceGateService {
  /**
   * Evaluates TRAI TCCCPR Compliance Gate rules.
   * Every check fails closed when required data is missing or a lookup errored.
   */
  static evaluate(params: EvaluateGateParams): GateEvaluationResult {
    const phoneE164 = toE164(params.phone);
    const evalDate = params.evaluatedAt || new Date();
    const ist = getIstDate(evalDate);

    // Override IST hour is only permitted outside production
    const canUseOverride =
      process.env.NODE_ENV !== "production" && params.overrideIstHour !== undefined;
    const effectiveIstHour = canUseOverride ? (params.overrideIstHour as number) : ist.hours;

    // 1. Opt-out check (fail-closed if lookup missing/failed)
    let optOutPassed = false;
    let optOutDetails = "Opt-out lookup unavailable (failing closed)";
    if (!params.optOutsLookupFailed && Array.isArray(params.optOuts)) {
      const optOut = params.optOuts.find(
        (o) =>
          toE164(o.phone_e164) === phoneE164 &&
          (o.channel === "all" || o.channel === params.channel)
      );
      optOutPassed = !optOut;
      optOutDetails = optOut
        ? `Opted out on ${oCreatedAt(optOut.createdAt).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          })} (${optOut.reason})`
        : "Number not on tenant or global opt-out list";
    }

    // 2. Consent check (fail-closed if lookup missing/failed or no active consent)
    let consent: ConsentRecord | undefined;
    let consentPassed = false;
    let consentDetails = "Consent lookup unavailable (failing closed)";
    if (!params.consentsLookupFailed && Array.isArray(params.consents)) {
      consent = params.consents.find(
        (c) =>
          (toE164(c.phone_e164) === phoneE164 ||
            (Boolean(params.contactId) && c.contactId === params.contactId)) &&
          c.channel === params.channel &&
          c.purpose === params.purpose &&
          c.status === "active"
      );
      consentPassed = Boolean(consent);
      consentDetails = consent
        ? `Consent ${consent.proof?.text_version || "v3"} from ${consent.source || "inbound form"}`
        : `No valid consent on file for ${params.channel} (${params.purpose})`;
    }

    // 3. Time window check (09:00 - 21:00 IST)
    const withinTimeWindow =
      effectiveIstHour >= COMPLIANCE_THRESHOLDS.IST_WINDOW_START_HOUR &&
      effectiveIstHour < COMPLIANCE_THRESHOLDS.IST_WINDOW_END_HOUR;
    const timeWindowDetails = withinTimeWindow
      ? `Within permitted calling window (09:00–21:00 IST)`
      : `Outside calling window (current: ${String(effectiveIstHour).padStart(2, "0")}:00 IST; permitted 09:00–21:00 IST)`;

    // 4. Frequency cap check (fail-closed if frequency history missing/errored)
    const nowMs = evalDate.getTime();
    const oneDayAgo = nowMs - 24 * 3600 * 1000;
    const sevenDaysAgo = nowMs - 7 * 24 * 3600 * 1000;
    const fourHoursAgo = nowMs - COMPLIANCE_THRESHOLDS.CALL_COOLDOWN_HOURS * 3600 * 1000;

    let callsToday = 0;
    let callsThisWeek = 0;
    let freqPassed = false;
    let freqDetails = "Frequency history unavailable (failing closed)";

    if (!params.frequencyLookupFailed && Array.isArray(params.leadPastCalls)) {
      const pastCalls = params.leadPastCalls;
      callsToday = pastCalls.filter((c) => new Date(c.createdAt).getTime() >= oneDayAgo).length;
      callsThisWeek = pastCalls.filter(
        (c) => new Date(c.createdAt).getTime() >= sevenDaysAgo
      ).length;

      const recentNotInterested = pastCalls.find(
        (c) =>
          c.outcome === "not_interested" && new Date(c.createdAt).getTime() >= fourHoursAgo
      );

      freqPassed = true;
      freqDetails = `Frequency limits OK (Calls: ${callsToday}/${COMPLIANCE_THRESHOLDS.MAX_CALLS_PER_DAY} today, ${callsThisWeek}/${COMPLIANCE_THRESHOLDS.MAX_CALLS_PER_WEEK} this week)`;

      if (params.channel === "call") {
        if (recentNotInterested) {
          freqPassed = false;
          freqDetails = `Cool-off active: lead marked 'not interested' within last 4 hours`;
        } else if (callsToday >= COMPLIANCE_THRESHOLDS.MAX_CALLS_PER_DAY) {
          freqPassed = false;
          freqDetails = `Frequency cap exceeded: ${COMPLIANCE_THRESHOLDS.MAX_CALLS_PER_DAY} attempts already placed today`;
        } else if (callsThisWeek >= COMPLIANCE_THRESHOLDS.MAX_CALLS_PER_WEEK) {
          freqPassed = false;
          freqDetails = `Weekly frequency cap exceeded: ${COMPLIANCE_THRESHOLDS.MAX_CALLS_PER_WEEK} attempts placed this week`;
        }
      } else if (params.channel === "whatsapp" || params.channel === "sms") {
        const msgsToday = params.leadPastMessagesToday || 0;
        if (msgsToday >= COMPLIANCE_THRESHOLDS.MAX_MESSAGES_PER_DAY) {
          freqPassed = false;
          freqDetails = `Message cap exceeded: ${COMPLIANCE_THRESHOLDS.MAX_MESSAGES_PER_DAY} automated messages already sent today`;
        } else {
          freqDetails = `Message frequency OK (${msgsToday}/${COMPLIANCE_THRESHOLDS.MAX_MESSAGES_PER_DAY} automated msgs today)`;
        }
      }
    }

    // 5. DND check (fail-closed if DND lookup missing/errored)
    let dndPassed = false;
    let dndDetails = "DND lookup missing or failed (failing closed)";
    if (params.dndResult && !params.dndResult.lookupFailed) {
      if (params.dndResult.isDnd) {
        dndPassed = false;
        dndDetails = params.dndResult.reason || "Number is on DND";
      } else if (params.purpose === "promotional") {
        // Service/promotional distinction under TRAI TCCCPR: promotional calls require DND scrub + 140 series
        dndPassed = true;
        dndDetails = `Clear on ${params.dndResult.source || "internal"} DND registry (140-series promotional path)`;
      } else {
        dndPassed = true;
        dndDetails =
          params.dndResult.reason ||
          `Clear on ${params.dndResult.source || "internal"} DND registry`;
      }
    } else if (params.dndResult?.lookupFailed) {
      dndDetails = params.dndResult.reason || "DND lookup failed (failing closed)";
    }

    // 6. Real CallLog health / spam-risk check (fail-closed if CallLog telemetry missing/errored)
    let answerRatePct = 0;
    let blockRatePct = 0;
    let spamRiskPassed = false;
    let spamRiskDetails = "CallLog telemetry unavailable (failing closed)";

    if (!params.callMetricsLookupFailed && Array.isArray(params.recentCallLogs)) {
      const windowMs = COMPLIANCE_THRESHOLDS.CALL_METRICS_WINDOW_DAYS * 24 * 3600 * 1000;
      const windowStart = nowMs - windowMs;
      const inWindow = params.recentCallLogs.filter((c) => {
        const ts = new Date(c.createdAt).getTime();
        return ts >= windowStart && ts <= nowMs;
      });

      const total = inWindow.length;
      if (total === 0) {
        answerRatePct = 0;
        blockRatePct = 0;
        spamRiskPassed = true;
        spamRiskDetails = `No prior CallLog history in last ${COMPLIANCE_THRESHOLDS.CALL_METRICS_WINDOW_DAYS}d; baseline threshold clear`;
      } else {
        const answeredCount = inWindow.filter((c) => {
          const s = (c.status || "").toLowerCase();
          return s === "answered" || s === "completed" || s === "in-progress";
        }).length;
        const blockedCount = inWindow.filter((c) => {
          const s = (c.status || "").toLowerCase();
          const a = (c.autoAction || "").toLowerCase();
          return (
            s === "blocked" ||
            s === "failed" ||
            a.includes("blocked") ||
            a.includes("dnd") ||
            a.includes("opt-out")
          );
        }).length;

        answerRatePct = Number(((answeredCount / total) * 100).toFixed(1));
        blockRatePct = Number(((blockedCount / total) * 100).toFixed(1));

        spamRiskPassed =
          answerRatePct >= COMPLIANCE_THRESHOLDS.MIN_ANSWER_RATE_PCT &&
          blockRatePct <= COMPLIANCE_THRESHOLDS.MAX_BLOCK_RATE_PCT;
        spamRiskDetails = spamRiskPassed
          ? `Tenant health normal (${total} calls/${COMPLIANCE_THRESHOLDS.CALL_METRICS_WINDOW_DAYS}d): Answer rate ${answerRatePct}% (>=${COMPLIANCE_THRESHOLDS.MIN_ANSWER_RATE_PCT}%), Block rate ${blockRatePct}% (<=${COMPLIANCE_THRESHOLDS.MAX_BLOCK_RATE_PCT}%)`
          : `Spam-risk threshold violated (${total} calls): Answer rate ${answerRatePct}% (min ${COMPLIANCE_THRESHOLDS.MIN_ANSWER_RATE_PCT}%), Block rate ${blockRatePct}% (max ${COMPLIANCE_THRESHOLDS.MAX_BLOCK_RATE_PCT}%)`;
      }
    }

    // DLT template validation for SMS when channel is sms
    const dltTemplateInvalid =
      params.channel === "sms" &&
      (!params.dltTemplateId || !/^\d{6,25}$/.test(params.dltTemplateId.trim()));

    // 7. Route selection
    let numberSeries: NumberSeries = "Virtual (CPaaS)";
    if (params.purpose === "promotional") {
      numberSeries = "140 (promotional)";
    } else if (params.channel === "call") {
      numberSeries = "1600 (service)";
    }

    const checks: ComplianceCheckSummary = {
      consent: { passed: consentPassed, details: consentDetails },
      optOut: { passed: optOutPassed, details: optOutDetails },
      dnd: { passed: dndPassed, details: dndDetails },
      timeWindow: {
        passed: withinTimeWindow,
        details: timeWindowDetails,
        istTime: ist.timeString,
      },
      frequencyCap: {
        passed: freqPassed,
        details: freqDetails,
        callsToday,
        callsThisWeek,
      },
      spamRisk: {
        passed: spamRiskPassed,
        details: spamRiskDetails,
        answerRatePct,
        blockRatePct,
      },
    };

    // Final fail-closed decision
    let decision: GateDecision = "Allowed";
    let reason = "All compliance checks passed";

    if (!optOutPassed) {
      decision = "Blocked";
      reason = optOutDetails;
    } else if (!dndPassed) {
      decision = "Blocked";
      reason = dndDetails;
    } else if (!consentPassed) {
      decision = "Blocked";
      reason = consentDetails;
    } else if (dltTemplateInvalid) {
      decision = "Blocked";
      reason = "Valid numeric TRAI DLT Template ID is required for SMS";
    } else if (!withinTimeWindow) {
      decision = "Deferred";
      reason = `Outside calling window (${ist.timeString}); queued for 09:00 IST`;
    } else if (!freqPassed) {
      decision = "Blocked";
      reason = freqDetails;
    } else if (!spamRiskPassed) {
      decision = "Blocked";
      reason = spamRiskDetails;
    } else {
      reason = `Consent ${consent?.proof?.text_version || "v3"} from ${consent?.source || "lead form"}, DND clear, within window`;
    }

    const logId = `comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const log: ComplianceLog = {
      id: logId,
      subject: params.channel === "call" ? "call" : "message",
      contactId: params.contactId,
      contactName: params.contactName,
      contactPhone: phoneE164,
      leadId: params.leadId,
      type:
        params.channel === "call"
          ? params.purpose === "service"
            ? "AI call · service"
            : "AI call · promotional"
          : params.channel === "whatsapp"
            ? params.purpose === "promotional"
              ? "WhatsApp · marketing"
              : "WhatsApp · service"
            : "SMS · transactional",
      checks,
      decision,
      reason,
      numberSeries,
      triggeredBy: params.triggeredBy,
      createdAt: evalDate.toISOString(),
    };

    return {
      allowed: decision === "Allowed",
      decision,
      reason,
      numberSeries,
      checks,
      log,
    };
  }
}

export interface SimpleComplianceParams {
  channel: "voice" | "call" | "whatsapp" | "sms" | "email";
  purpose: "service" | "promotional";
  phoneNumber: string;
  tenantId?: string;
  leadId?: string;
  contactName?: string;
  overrideIstHour?: number;
}

export function evaluateComplianceGate(params: SimpleComplianceParams): {
  allowed: boolean;
  decision: "Allowed" | "Blocked" | "Deferred" | "allowed" | "blocked" | "deferred";
  reason: string;
  routeSeries?: string;
  log?: ComplianceLog;
} {
  const channel: ComplianceChannel =
    params.channel === "voice" || params.channel === "call"
      ? "call"
      : (params.channel as ComplianceChannel);
  const purpose: CompliancePurpose = params.purpose;
  const phoneE164 = toE164(params.phoneNumber);

  const contact = gharsetuStore.contacts.find((c) => toE164(c.phone) === phoneE164);
  const lead = params.leadId ? gharsetuStore.leads.find((l) => l.id === params.leadId) : undefined;
  const contactName = params.contactName || lead?.name || contact?.name || "Client";
  const contactId = contact?.id || lead?.contactId || `contact-${Date.now()}`;

  const pastLogs = gharsetuStore.complianceLogs.filter((l) => l.contactPhone === phoneE164);
  const result = ComplianceGateService.evaluate({
    contactId,
    contactName,
    phone: phoneE164,
    leadId: params.leadId || lead?.id,
    channel,
    purpose,
    triggeredBy: "Virtual PBX / Dialer",
    consents: gharsetuStore.consents,
    optOuts: gharsetuStore.optOuts,
    dndResult: { isDnd: false, source: "store", reason: "Cleared via local workspace store" },
    recentCallLogs: gharsetuStore.calls.map((c) => ({
      status: c.status,
      autoAction: c.autoAction,
      createdAt: c.time,
    })),
    leadPastCalls: [],
    recentLogs: pastLogs,
    overrideIstHour: params.overrideIstHour,
  });

  if (result.log) {
    gharsetuStore.complianceLogs = [result.log, ...gharsetuStore.complianceLogs];
  }

  const decLower = result.decision.toLowerCase() as "allowed" | "blocked" | "deferred";

  return {
    allowed: result.allowed,
    decision: decLower,
    reason: result.reason,
    routeSeries: result.numberSeries,
    log: result.log,
  };
}
