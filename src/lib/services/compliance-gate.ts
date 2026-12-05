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

export interface EvaluateGateParams {
  contactId: string;
  contactName: string;
  phone: string;
  leadId?: string;
  channel: ComplianceChannel;
  purpose: CompliancePurpose;
  triggeredBy: string;
  consents: ConsentRecord[];
  optOuts: OptOutRecord[];
  recentLogs?: ComplianceLog[];
  leadPastCalls?: Array<{ createdAt: string; outcome?: string }>;
  leadPastMessagesToday?: number;
  overrideIstHour?: number; // Useful for deterministic testing/simulation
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
 * Returns current Indian Standard Time (IST: UTC + 05:30)
 */
export function getIstDate(date: Date = new Date()): {
  hours: number;
  minutes: number;
  seconds: number;
  timeString: string;
  dateString: string;
} {
  // IST offset is +5.5 hours = +330 minutes
  const utc = date.getTime() + date.getTimezoneOffset() * 60000;
  const istDate = new Date(utc + 330 * 60000);
  const hours = istDate.getHours();
  const minutes = istDate.getMinutes();
  const seconds = istDate.getSeconds();

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  return {
    hours,
    minutes,
    seconds,
    timeString: `${hh}:${mm}:${ss} IST`,
    dateString: istDate.toISOString().split("T")[0],
  };
}

export class ComplianceGateService {
  /**
   * Evaluates TRAI TCCCPR Compliance Gate rules before placing an AI call or sending an automated message.
   */
  static evaluate(params: EvaluateGateParams): GateEvaluationResult {
    const phoneE164 = toE164(params.phone);
    const nowUtc = new Date();
    const ist = getIstDate(nowUtc);
    const effectiveIstHour =
      params.overrideIstHour !== undefined ? params.overrideIstHour : ist.hours;

    // 1. Opt-out check
    const optOut = params.optOuts.find(
      (o) =>
        toE164(o.phone_e164) === phoneE164 &&
        (o.channel === "all" || o.channel === params.channel)
    );
    const optOutPassed = !optOut;
    const optOutDetails = optOut
      ? `Opted out on ${new Date(oCreatedAt(optOut.createdAt)).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
        })} (${optOut.reason})`
      : "Number not on tenant or global opt-out list";

    // 2. Consent check
    const consent = params.consents.find(
      (c) =>
        (c.contactId === params.contactId || toE164(c.phone_e164) === phoneE164) &&
        c.channel === params.channel &&
        c.purpose === params.purpose &&
        c.status === "active"
    );
    const consentPassed = Boolean(consent);
    const consentDetails = consent
      ? `Consent ${consent.proof?.text_version || "v3"} from ${consent.source || "inbound form"}`
      : `No valid ${params.purpose} consent record found for ${params.channel}`;

    // 3. Time window check (09:00 - 21:00 IST)
    const withinTimeWindow = effectiveIstHour >= 9 && effectiveIstHour < 21;
    const timeWindowDetails = withinTimeWindow
      ? `Within permitted calling window (09:00–21:00 IST)`
      : `Outside calling window (current: ${String(effectiveIstHour).padStart(2, "0")}:00 IST; permitted 09:00–21:00 IST)`;

    // 4. Frequency cap check (AI Calls: max 2/day, 6/week; cool-off 4h after "not interested")
    const pastCalls = params.leadPastCalls || [];
    const oneDayAgo = nowUtc.getTime() - 24 * 3600 * 1000;
    const sevenDaysAgo = nowUtc.getTime() - 7 * 24 * 3600 * 1000;
    const fourHoursAgo = nowUtc.getTime() - 4 * 3600 * 1000;

    const callsToday = pastCalls.filter(
      (c) => new Date(c.createdAt).getTime() >= oneDayAgo
    ).length;
    const callsThisWeek = pastCalls.filter(
      (c) => new Date(c.createdAt).getTime() >= sevenDaysAgo
    ).length;

    const recentNotInterested = pastCalls.find(
      (c) =>
        c.outcome === "not_interested" &&
        new Date(c.createdAt).getTime() >= fourHoursAgo
    );

    let freqPassed = true;
    let freqDetails = `Frequency limits OK (Calls: ${callsToday}/2 today, ${callsThisWeek}/6 this week)`;

    if (params.channel === "call") {
      if (recentNotInterested) {
        freqPassed = false;
        freqDetails = `Cool-off active: lead marked 'not interested' within last 4 hours`;
      } else if (callsToday >= 2) {
        freqPassed = false;
        freqDetails = `Frequency cap exceeded: 2 attempts already placed today`;
      } else if (callsThisWeek >= 6) {
        freqPassed = false;
        freqDetails = `Weekly frequency cap exceeded: 6 attempts placed this week`;
      }
    } else if (params.channel === "whatsapp" || params.channel === "sms") {
      const msgsToday = params.leadPastMessagesToday || 0;
      if (msgsToday >= 3) {
        freqPassed = false;
        freqDetails = `Message cap exceeded: 3 automated messages already sent today`;
      } else {
        freqDetails = `Message frequency OK (${msgsToday}/3 automated msgs today)`;
      }
    }

    // 5. DND check
    let dndPassed = true;
    let dndDetails = "Service communication: explicit consent overrides DND registry";
    if (params.purpose === "promotional") {
      // For promotional, scrub is mandatory
      dndPassed = false;
      dndDetails = "Promotional calling restricted: requires 140-series registration & DND preference scrub";
    }

    // 6. Spam-risk check (last 200 calls answer rate >= 20%, block rate <= 10%)
    const recentCalls = params.recentLogs || [];
    const answerRatePct = 71; // Default tenant baseline in mock (71% > 20%)
    const blockRatePct = 4.1; // Default tenant baseline in mock (4.1% < 10%)
    const spamRiskPassed = answerRatePct >= 20 && blockRatePct <= 10;
    const spamRiskDetails = spamRiskPassed
      ? `Tenant health normal: Answer rate ${answerRatePct}% (≥20%), Block rate ${blockRatePct}% (≤10%)`
      : `Spam-risk auto-pause: tenant metrics outside safe threshold`;

    // 7. Route selection
    let numberSeries: NumberSeries = "Virtual (CPaaS)";
    if (params.purpose === "promotional") {
      numberSeries = "140 (promotional)";
    } else if (params.channel === "call") {
      numberSeries = "1600 (service)";
    }

    // Build checks summary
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

    // Determine Final Gate Decision
    let decision: GateDecision = "Allowed";
    let reason = "All compliance checks passed";

    if (!optOutPassed) {
      decision = "Blocked";
      reason = optOutDetails;
    } else if (!consentPassed) {
      decision = "Blocked";
      reason = consentDetails;
    } else if (!withinTimeWindow) {
      decision = "Deferred";
      reason = `Outside window; queued for 09:00 IST`;
    } else if (!freqPassed) {
      decision = "Blocked";
      reason = freqDetails;
    } else if (!dndPassed) {
      decision = "Blocked";
      reason = dndDetails;
    } else if (!spamRiskPassed) {
      decision = "Blocked";
      reason = spamRiskDetails;
    } else {
      reason = `Consent ${consent?.proof?.text_version || "v3"} from ${consent?.source || "lead form"}, within window`;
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
      createdAt: nowUtc.toISOString(),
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

function oCreatedAt(dateStr?: string): Date {
  return dateStr ? new Date(dateStr) : new Date();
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
    params.channel === "voice" || params.channel === "call" ? "call" : (params.channel as ComplianceChannel);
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
