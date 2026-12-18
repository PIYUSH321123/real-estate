import {
  ComplianceChannel,
  CompliancePurpose,
  ConsentRecord,
  OptOutRecord,
} from "@/types/compliance";
import { toE164 } from "@/lib/utils/phone-normalize";

export type ConsentVerificationStatus = "Verified" | "Missing" | "Expired" | "Revoked";
export type DndCheckState = "Clear" | "Listed" | "Unknown";
export type NdncRegistryUiState = "Clear" | "Listed" | "Not checked";

export const DEFAULT_CONSENT_VALIDITY_DAYS = 365;

export interface ConsentStatusInputRecord {
  id?: string;
  contactId?: string;
  phone_e164?: string;
  phoneE164?: string;
  channel?: ComplianceChannel;
  channels?: string[];
  purpose?: CompliancePurpose | string;
  status?: "active" | "revoked" | string;
  source?: string | null;
  url?: string | null;
  ip?: string | null;
  textVersion?: string | null;
  capturedAt?: Date | string;
  createdAt?: Date | string;
  revokedAt?: Date | string | null;
  expiresAt?: Date | string | null;
  proof?: {
    url?: string;
    ip?: string;
    text_version?: string;
    timestamp?: string;
  };
}

export interface OptOutStatusInputRecord {
  id?: string;
  phone_e164?: string;
  phoneE164?: string;
  channel?: ComplianceChannel | "all" | string;
  channels?: string[];
  reason?: string | null;
  optedOutAt?: Date | string;
  createdAt?: Date | string;
}

export interface ConsentResolution {
  status: ConsentVerificationStatus;
  allowed: boolean;
  channel: ComplianceChannel;
  purpose: CompliancePurpose;
  timestamp: string | null;
  source: string | null;
  ip: string | null;
  url: string | null;
  textVersion: string | null;
  consentId: string | null;
  reason: string;
}

export interface DndResolutionInput {
  isDnd?: boolean;
  source?: string;
  reason?: string;
  lookupFailed?: boolean;
  externalChecked?: boolean;
}

export interface DndResolution {
  passed: boolean;
  dndStatus: DndCheckState;
  ndncRegistryState: NdncRegistryUiState;
  source: string | null;
  reason: string;
}

function toTimestampMs(val?: Date | string | null): number | null {
  if (!val) return null;
  const ms = new Date(val).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function consentCoversChannel(rec: ConsentStatusInputRecord, channel: ComplianceChannel): boolean {
  if (Array.isArray(rec.channels) && rec.channels.length > 0) {
    return rec.channels.includes(channel) || rec.channels.includes("all");
  }
  return rec.channel === channel;
}

function optOutCoversChannel(rec: OptOutStatusInputRecord, channel: ComplianceChannel): boolean {
  if (Array.isArray(rec.channels) && rec.channels.length > 0) {
    return rec.channels.includes("all") || rec.channels.includes(channel);
  }
  return rec.channel === "all" || rec.channel === channel;
}

function formatReadableSource(rec: ConsentStatusInputRecord): string | null {
  if (rec.source && rec.source !== "database") {
    return rec.source;
  }
  const url = rec.proof?.url || rec.url;
  if (url) {
    if (url.includes("/mini-website") || url.includes("/api/public/inquiry")) {
      return "Website digital form";
    }
    if (url.includes("/lead-form") || url.includes("/consent")) {
      return "Digital consent capture";
    }
    return url;
  }
  if (rec.source === "database") {
    return "Stored CRM consent record";
  }
  return null;
}

/**
 * SINGLE SOURCE OF TRUTH for lead/contact consent status across:
 * - Lead Detail UI
 * - Dialer (/api/telephony/call & calls UI)
 * - AI Voice Agent (/api/ai-voice/simulate & /v1/ai-calls)
 * - WhatsApp Sender (/api/telephony/whatsapp, /api/whatsapp & whatsapp UI)
 *
 * Returns strict status: "Verified" | "Missing" | "Expired" | "Revoked".
 */
export function resolveConsentStatus(params: {
  phone: string;
  contactId?: string;
  channel: ComplianceChannel;
  purpose?: CompliancePurpose;
  consents?: ConsentStatusInputRecord[] | ConsentRecord[];
  consentsLookupFailed?: boolean;
  optOuts?: OptOutStatusInputRecord[] | OptOutRecord[];
  optOutsLookupFailed?: boolean;
  now?: Date;
  validityDays?: number;
}): ConsentResolution {
  const purpose: CompliancePurpose = params.purpose || "service";
  const channel = params.channel;
  const now = params.now || new Date();
  const validityDays =
    params.validityDays ??
    (Number(process.env.CONSENT_VALIDITY_DAYS) || DEFAULT_CONSENT_VALIDITY_DAYS);

  if (params.consentsLookupFailed || !Array.isArray(params.consents)) {
    return {
      status: "Missing",
      allowed: false,
      channel,
      purpose,
      timestamp: null,
      source: null,
      ip: null,
      url: null,
      textVersion: null,
      consentId: null,
      reason: "Consent lookup unavailable (failing closed)",
    };
  }

  if (params.optOutsLookupFailed || !Array.isArray(params.optOuts)) {
    return {
      status: "Revoked",
      allowed: false,
      channel,
      purpose,
      timestamp: null,
      source: null,
      ip: null,
      url: null,
      textVersion: null,
      consentId: null,
      reason: "Opt-out lookup unavailable (failing closed)",
    };
  }

  const targetE164 = params.phone ? toE164(params.phone) : "";

  const matchingOptOuts = (params.optOuts as OptOutStatusInputRecord[])
    .filter((o) => {
      const recPhone = toE164(o.phone_e164 || o.phoneE164 || "");
      return Boolean(targetE164) && recPhone === targetE164 && optOutCoversChannel(o, channel);
    })
    .sort((a, b) => {
      const ta = toTimestampMs(a.optedOutAt || a.createdAt) ?? 0;
      const tb = toTimestampMs(b.optedOutAt || b.createdAt) ?? 0;
      return tb - ta;
    });

  const latestOptOut = matchingOptOuts[0];
  const latestOptOutMs = latestOptOut
    ? toTimestampMs(latestOptOut.optedOutAt || latestOptOut.createdAt)
    : null;

  const matchingConsents = (params.consents as ConsentStatusInputRecord[])
    .filter((c) => {
      const recPhone = c.phone_e164 || c.phoneE164 || "";
      const phoneMatches = Boolean(targetE164) && recPhone ? toE164(recPhone) === targetE164 : false;
      const contactMatches = Boolean(params.contactId) && c.contactId === params.contactId;
      const channelMatches = consentCoversChannel(c, channel);
      const recPurpose = (c.purpose || "service") as string;
      const purposeMatches = recPurpose === purpose || recPurpose === "all";
      return (phoneMatches || contactMatches) && channelMatches && purposeMatches;
    })
    .sort((a, b) => {
      const ta = toTimestampMs(a.proof?.timestamp || a.capturedAt || a.createdAt) ?? 0;
      const tb = toTimestampMs(b.proof?.timestamp || b.capturedAt || b.createdAt) ?? 0;
      return tb - ta;
    });

  const latestConsent = matchingConsents[0];

  if (!latestConsent) {
    if (latestOptOut) {
      const optedTs = latestOptOutMs ? new Date(latestOptOutMs).toISOString() : null;
      return {
        status: "Revoked",
        allowed: false,
        channel,
        purpose,
        timestamp: optedTs,
        source: latestOptOut.reason || "Opt-out STOP",
        ip: null,
        url: null,
        textVersion: null,
        consentId: latestOptOut.id || null,
        reason: `Revoked via opt-out${latestOptOut.reason ? ` (${latestOptOut.reason})` : ""}`,
      };
    }

    return {
      status: "Missing",
      allowed: false,
      channel,
      purpose,
      timestamp: null,
      source: null,
      ip: null,
      url: null,
      textVersion: null,
      consentId: null,
      reason: `No valid consent on file for ${channel} (${purpose})`,
    };
  }

  const capturedMs = toTimestampMs(
    latestConsent.proof?.timestamp || latestConsent.capturedAt || latestConsent.createdAt
  );
  const capturedIso = capturedMs !== null ? new Date(capturedMs).toISOString() : null;
  const sourceLabel = formatReadableSource(latestConsent);
  const ip = latestConsent.proof?.ip || latestConsent.ip || null;
  const url = latestConsent.proof?.url || latestConsent.url || null;
  const textVersion = latestConsent.proof?.text_version || latestConsent.textVersion || null;

  // Explicit revocation or opt-out newer than/equal to consent capture
  const revokedMs = toTimestampMs(latestConsent.revokedAt);
  if (
    latestConsent.status === "revoked" ||
    revokedMs !== null ||
    (latestOptOutMs !== null && (capturedMs === null || latestOptOutMs >= capturedMs))
  ) {
    const revIso =
      (revokedMs ? new Date(revokedMs).toISOString() : null) ||
      (latestOptOutMs ? new Date(latestOptOutMs).toISOString() : null) ||
      capturedIso;
    return {
      status: "Revoked",
      allowed: false,
      channel,
      purpose,
      timestamp: revIso,
      source: latestOptOut?.reason || sourceLabel,
      ip,
      url,
      textVersion,
      consentId: latestConsent.id || null,
      reason: latestOptOut
        ? `Consent revoked via opt-out (${latestOptOut.reason || "STOP"})`
        : "Consent was revoked by contact",
    };
  }

  // Expiry check
  const explicitExpiryMs = toTimestampMs(latestConsent.expiresAt);
  const isExplicitlyExpired = explicitExpiryMs !== null && now.getTime() >= explicitExpiryMs;
  const isAgeExpired =
    capturedMs !== null &&
    validityDays > 0 &&
    now.getTime() - capturedMs > validityDays * 86_400_000;

  if (isExplicitlyExpired || isAgeExpired) {
    return {
      status: "Expired",
      allowed: false,
      channel,
      purpose,
      timestamp: capturedIso,
      source: sourceLabel,
      ip,
      url,
      textVersion,
      consentId: latestConsent.id || null,
      reason: `Consent expired for ${channel} (${purpose}); re-capture required`,
    };
  }

  return {
    status: "Verified",
    allowed: true,
    channel,
    purpose,
    timestamp: capturedIso,
    source: sourceLabel,
    ip,
    url,
    textVersion,
    consentId: latestConsent.id || null,
    reason: `Consent verified${textVersion ? ` (${textVersion})` : ""}${sourceLabel ? ` via ${sourceLabel}` : ""}`,
  };
}

/**
 * SINGLE SOURCE OF TRUTH for DND / TRAI NDNC Registry evaluation.
 * - Never claims "Service Overridden" or green state when external NDNC is unwired.
 * - Always fails closed (dndStatus: "Unknown", passed: false) when lookup data is missing/errored/unverified.
 */
export function resolveDndStatus(params: {
  dndResult?: DndResolutionInput;
  purpose: CompliancePurpose;
  externalNdncWired: boolean;
}): DndResolution {
  const { dndResult, purpose, externalNdncWired } = params;

  if (
    !dndResult ||
    dndResult.lookupFailed ||
    dndResult.source === "store" ||
    dndResult.source === "unverified_client"
  ) {
    return {
      passed: false,
      dndStatus: "Unknown",
      ndncRegistryState: externalNdncWired ? "Not checked" : "Not checked",
      source: dndResult?.source || null,
      reason:
        dndResult?.reason ||
        "DND status is unknown or lookup unavailable (failing closed)",
    };
  }

  if (dndResult.isDnd) {
    return {
      passed: false,
      dndStatus: "Listed",
      ndncRegistryState: "Listed",
      source: dndResult.source || "internal_db",
      reason: dndResult.reason || "Number is listed on DND",
    };
  }

  const externalChecked = Boolean(dndResult.externalChecked || externalNdncWired);
  const ndncRegistryState: NdncRegistryUiState = externalChecked ? "Clear" : "Not checked";

  // Promotional outreach requires external TRAI NDNC scrub; service calls with verified
  // affirmative consent still require internal DND suppression table check to pass cleanly.
  if (purpose === "promotional" && !externalChecked) {
    return {
      passed: false,
      dndStatus: "Unknown",
      ndncRegistryState: "Not checked",
      source: dndResult.source || "internal_db",
      reason:
        "TRAI NDNC check is not wired up for promotional calls/messages (status Not checked)",
    };
  }

  return {
    passed: true,
    dndStatus: "Clear",
    ndncRegistryState,
    source: dndResult.source || "internal_db",
    reason:
      dndResult.reason ||
      (externalChecked
        ? "Clear on internal DND & external NDNC registry"
        : "Clear on internal DND table (external NDNC registry not checked)"),
  };
}
