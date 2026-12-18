import twilio from "twilio";
import db from "@/lib/db";
import { toE164 } from "@/lib/utils/phone-normalize";
import { evaluateServerCompliance } from "@/lib/services/compliance-server";
import {
  isWhatsAppCloudConfigured,
  sendWhatsAppCloudMessage,
} from "@/lib/services/whatsapp-cloud";
import { INDIA_CALLER_ID_REGEX, normalizeIndiaPhone } from "@/lib/validation/agency-profile";

export class TwilioConfigError extends Error {
  missingOrInvalidVars: string[];
  statusCode = 503 as const;

  constructor(missingOrInvalidVars: string[], message?: string) {
    super(
      message ||
        `Twilio configuration error. Missing or invalid environment variables: ${missingOrInvalidVars.join(", ")}`
    );
    this.name = "TwilioConfigError";
    this.missingOrInvalidVars = missingOrInvalidVars;
  }
}

const COUNTRY_PHONE_PATTERNS: Record<string, RegExp> = {
  IN: /^\+91[6-9]\d{9}$/,
  US: /^\+1[2-9]\d{9}$/,
  AE: /^\+9715[024568]\d{7}$/,
  SG: /^\+65[689]\d{7}$/,
  GB: /^\+447\d{9}$/,
};

export function getAllowedCallCountries(): string[] {
  const raw = (process.env.ALLOWED_CALL_COUNTRIES || "IN").trim();
  const list = raw
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  return list.length > 0 ? list : ["IN"];
}

export function isAllowedTelephonyPhone(phoneE164: string): boolean {
  const cleaned = (phoneE164 || "").trim();
  const allowed = getAllowedCallCountries();
  return allowed.some((country) => {
    const pattern = COUNTRY_PHONE_PATTERNS[country];
    return pattern ? pattern.test(cleaned) : false;
  });
}

export function normalizeAndValidateLeadPhone(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const e164 = toE164(rawPhone);
  return isAllowedTelephonyPhone(e164) ? e164 : null;
}

/**
 * Pure helper picking workspace-configured Indian caller ID over global env default.
 */
export function pickWorkspaceCallerId(
  rawProfile: unknown,
  envFallback?: string
): string | undefined {
  if (rawProfile && typeof rawProfile === "object" && !Array.isArray(rawProfile)) {
    const candidateRaw = (rawProfile as Record<string, unknown>).outboundCallerId;
    if (typeof candidateRaw === "string" && candidateRaw.trim()) {
      const normalized = normalizeIndiaPhone(candidateRaw);
      if (INDIA_CALLER_ID_REGEX.test(normalized)) {
        return normalized;
      }
    }
  }
  return envFallback?.trim() || undefined;
}

export async function resolveWorkspaceCallerId(
  companyId: string,
  envFallback?: string
): Promise<string | undefined> {
  const accessConfig = await db.companyAccessConfig.findUnique({
    where: { companyId },
    select: { agencyProfile: true },
  });
  return pickWorkspaceCallerId(accessConfig?.agencyProfile, envFallback);
}

export const WHATSAPP_APPROVED_TEMPLATES = {
  brochure_dispatch: (p: { leadName: string; projectName: string }) =>
    `Hello ${p.leadName}, thank you for your interest in ${p.projectName}. Here are the floor plan and brochure details you requested.`,
  site_visit_confirmation: (p: { leadName: string; projectName: string; slot?: string }) =>
    `Hello ${p.leadName}, your site visit for ${p.projectName} is confirmed${
      p.slot ? ` for ${p.slot}` : ""
    }. Our advisor will assist you on arrival.`,
  follow_up_reminder: (p: { leadName: string; projectName: string }) =>
    `Hello ${p.leadName}, following up on your ${p.projectName} property enquiry. Please reply with a convenient time to connect.`,
  callback_confirmation: (p: { leadName: string; projectName: string }) =>
    `Hello ${p.leadName}, we received your callback request regarding ${p.projectName} and an advisor will reach out shortly.`,
  loan_emi_quote: (p: { leadName: string; projectName: string; slot?: string }) =>
    `Hello ${p.leadName}, here is your indicative home loan EMI quote${p.projectName ? ` for ${p.projectName}` : ""}.${p.slot ? ` ${p.slot}` : ""} Indicative figures only; final sanction depends on the bank.`,
  document_upload_request: (p: { leadName: string; projectName: string; slot?: string }) =>
    `Hello ${p.leadName}, please upload your ${p.projectName} securely using this expiring single-use link${p.slot ? `: ${p.slot}` : "."}`,
} as const;

export type ApprovedWhatsAppTemplateId = keyof typeof WHATSAPP_APPROVED_TEMPLATES;

function getTwilioCoreConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const phoneNumber = process.env.TWILIO_PHONE_NUMBER?.trim();
  const whatsappNumber =
    process.env.TWILIO_WHATSAPP_NUMBER?.trim() || process.env.TWILIO_PHONE_NUMBER?.trim();

  const configured = Boolean(
    accountSid &&
      accountSid.startsWith("AC") &&
      !accountSid.startsWith("ACxxxx") &&
      authToken &&
      !authToken.startsWith("your") &&
      phoneNumber &&
      !phoneNumber.includes("XXXX")
  );

  return {
    configured,
    accountSid,
    authToken,
    phoneNumber,
    whatsappNumber,
  };
}

function getTwilioSoftphoneConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  // Support canonical TWILIO_API_KEY_SID / TWILIO_API_KEY_SECRET and legacy TWILIO_API_KEY / TWILIO_API_SECRET aliases.
  // Never fall back apiKeySid to accountSid.
  const apiKeySid = (process.env.TWILIO_API_KEY_SID || process.env.TWILIO_API_KEY || "").trim();
  const apiKeySecret = (
    process.env.TWILIO_API_KEY_SECRET ||
    process.env.TWILIO_API_SECRET ||
    ""
  ).trim();
  const twimlAppSid = (process.env.TWILIO_TWIML_APP_SID || "").trim();

  const invalidVars: string[] = [];
  if (!accountSid || !accountSid.startsWith("AC") || accountSid.startsWith("ACxxxx")) {
    invalidVars.push("TWILIO_ACCOUNT_SID");
  }
  if (!apiKeySid || !apiKeySid.startsWith("SK") || apiKeySid.startsWith("SKxxxx")) {
    invalidVars.push("TWILIO_API_KEY_SID (or TWILIO_API_KEY starting with SK)");
  }
  if (!apiKeySecret || apiKeySecret.toLowerCase().startsWith("your")) {
    invalidVars.push("TWILIO_API_KEY_SECRET (or TWILIO_API_SECRET)");
  }
  if (!twimlAppSid || !twimlAppSid.startsWith("AP") || twimlAppSid.startsWith("APxxxx")) {
    invalidVars.push("TWILIO_TWIML_APP_SID");
  }

  return {
    configured: invalidVars.length === 0,
    invalidVars,
    accountSid,
    apiKeySid,
    apiKeySecret,
    twimlAppSid,
  };
}

function getTwilioDltSmsConfig() {
  const accountSid = (process.env.TWILIO_ACCOUNT_SID || "").trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN || "").trim();
  const entityId = (process.env.TWILIO_DLT_ENTITY_ID || "").trim();
  const senderId = (process.env.TWILIO_DLT_SENDER_ID || "").trim();
  const messagingServiceSid = (process.env.TWILIO_MESSAGING_SERVICE_SID || "").trim();

  const invalidVars: string[] = [];
  if (!accountSid || !accountSid.startsWith("AC") || accountSid.startsWith("ACxxxx")) {
    invalidVars.push("TWILIO_ACCOUNT_SID");
  }
  if (!authToken || authToken.toLowerCase().startsWith("your")) {
    invalidVars.push("TWILIO_AUTH_TOKEN");
  }
  if (!entityId || entityId.includes("XXXX") || !/^\d{10,25}$/.test(entityId)) {
    invalidVars.push("TWILIO_DLT_ENTITY_ID");
  }
  if (!senderId || !/^[A-Za-z0-9]{3,11}$/.test(senderId)) {
    invalidVars.push("TWILIO_DLT_SENDER_ID");
  }

  return {
    configured: invalidVars.length === 0,
    invalidVars,
    accountSid,
    authToken,
    entityId,
    senderId,
    messagingServiceSid,
  };
}

export interface ClickToCallParams {
  agentPhone: string;
  leadPhoneE164: string;
  leadId: string;
  leadName: string;
  companyId: string;
  agentId: string;
  agentName: string;
  purpose?: "service" | "promotional";
}

export interface SendWhatsAppTemplateParams {
  leadId: string;
  leadName: string;
  leadPhoneE164: string;
  companyId: string;
  agentName: string;
  templateId: ApprovedWhatsAppTemplateId;
  renderedMessage: string;
}

export interface SendDltSmsParams {
  companyId: string;
  leadId?: string;
  leadName?: string;
  toPhoneE164: string;
  body: string;
  dltTemplateId: string;
  contentSid?: string;
  contentVariables?: Record<string, string>;
  purpose?: "service" | "promotional";
  agentName: string;
}

export class TelephonyService {
  static isLive(): boolean {
    return getTwilioCoreConfig().configured;
  }

  /**
   * 1. CLICK-TO-CALL (Number Masking & Call Bridging)
   * Evaluates real tenant consent, opt-out, DND registry, IST window, frequency caps,
   * and CallLog health metrics before bridging via Twilio. Fails closed on rejection.
   */
  static async initiateClickToCall(params: ClickToCallParams) {
    const compliance = await evaluateServerCompliance({
      companyId: params.companyId,
      phoneE164: params.leadPhoneE164,
      contactId: params.leadId,
      contactName: params.leadName,
      leadId: params.leadId,
      channel: "call",
      purpose: params.purpose || "service",
      triggeredBy: "Click-to-Call",
    });

    if (!compliance.allowed) {
      await db.callLog.create({
        data: {
          companyId: params.companyId,
          leadId: params.leadId,
          callerNumber: params.leadPhoneE164,
          callerName: params.leadName,
          direction: "Outbound",
          status: "Blocked",
          autoAction: `Compliance Rejected (${compliance.decision})`,
          summary: compliance.reason,
          agentName: params.agentName,
        },
      });
      return {
        success: false,
        statusCode: 403 as const,
        code: compliance.decision === "Deferred" ? "COMPLIANCE_DEFERRED" : "COMPLIANCE_BLOCKED",
        error: compliance.reason,
        checks: compliance.checks,
      };
    }

    const core = getTwilioCoreConfig();
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
    const effectiveCallerId = await resolveWorkspaceCallerId(params.companyId, core.phoneNumber);

    if (!core.configured || !core.accountSid || !core.authToken || !effectiveCallerId) {
      if (process.env.NODE_ENV === "production") {
        await db.callLog.create({
          data: {
            companyId: params.companyId,
            leadId: params.leadId,
            callerNumber: params.leadPhoneE164,
            callerName: params.leadName,
            direction: "Outbound",
            status: "Failed",
            autoAction: "Click-to-Call Blocked (Provider Unconfigured)",
            summary: "Twilio credentials missing in production.",
            agentName: params.agentName,
          },
        });
        return {
          success: false,
          statusCode: 503 as const,
          code: "TELEPHONY_UNCONFIGURED",
          error: "Telephony provider is not configured.",
        };
      }

      const mockSid = `CA_mock_${Date.now()}`;
      await db.callLog.create({
        data: {
          companyId: params.companyId,
          leadId: params.leadId,
          callSid: mockSid,
          callerNumber: params.leadPhoneE164,
          callerName: params.leadName,
          direction: "Outbound",
          status: "Queued (Dev Mock)",
          autoAction: "Outbound Click-to-Call (Dev Mock)",
          summary: "Simulated outbound call in non-production environment.",
          agentName: params.agentName,
        },
      });

      return {
        success: true,
        mock: true,
        callSid: mockSid,
        status: "queued",
      };
    }

    const formattedAgentPhone = toE164(params.agentPhone);
    if (!isAllowedTelephonyPhone(formattedAgentPhone)) {
      await db.callLog.create({
        data: {
          companyId: params.companyId,
          leadId: params.leadId,
          callerNumber: params.leadPhoneE164,
          callerName: params.leadName,
          direction: "Outbound",
          status: "Failed",
          autoAction: "Click-to-Call Blocked (Invalid Agent Phone)",
          summary: "Agent profile does not have a valid phone number.",
          agentName: params.agentName,
        },
      });
      return {
        success: false,
        statusCode: 400 as const,
        code: "INVALID_AGENT_PHONE",
        error: "Your agent profile must have a valid phone number before placing click-to-call.",
      };
    }

    try {
      const client = twilio(core.accountSid, core.authToken);
      const call = await client.calls.create({
        to: formattedAgentPhone,
        from: effectiveCallerId,
        url: `${baseUrl}/api/telephony/voice-webhook?targetPhone=${encodeURIComponent(
          params.leadPhoneE164
        )}`,
        statusCallback: `${baseUrl}/api/telephony/callbacks/voice`,
        statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
        record: true,
      });

      await db.callLog.create({
        data: {
          companyId: params.companyId,
          leadId: params.leadId,
          callSid: call.sid,
          callerNumber: params.leadPhoneE164,
          callerName: params.leadName,
          direction: "Outbound",
          status: call.status || "queued",
          autoAction: "Outbound Click-to-Call",
          summary: `Call initiated via ${effectiveCallerId}`,
          agentName: params.agentName,
        },
      });

      await db.crmActivity.create({
        data: {
          leadId: params.leadId,
          type: "call",
          summary: "Outbound Click-to-Call Initiated",
          dueDate: new Date(),
          status: "pending",
          assignedToName: params.agentName,
          feedback: `Twilio Call SID: ${call.sid}. Status: ${call.status}.`,
        },
      });

      return {
        success: true,
        callSid: call.sid,
        status: call.status,
      };
    } catch (error) {
      console.error("[Twilio Call Error]:", error);
      await db.callLog.create({
        data: {
          companyId: params.companyId,
          leadId: params.leadId,
          callerNumber: params.leadPhoneE164,
          callerName: params.leadName,
          direction: "Outbound",
          status: "Failed",
          autoAction: "Outbound Click-to-Call Failed",
          summary: "Twilio API call failed.",
          agentName: params.agentName,
        },
      });
      return {
        success: false,
        statusCode: 502 as const,
        code: "TWILIO_API_ERROR",
        error: "Failed to initiate call via telephony provider.",
      };
    }
  }

  /**
   * 2. WHATSAPP TEMPLATE GATEWAY
   * Always records a WhatsAppMessage row with `companyId` for every attempt.
   */
  static async sendWhatsAppTemplate(params: SendWhatsAppTemplateParams) {
    const core = getTwilioCoreConfig();
    const preferredProvider = (process.env.WHATSAPP_PROVIDER || "twilio").trim().toLowerCase();
    const useMetaCloud =
      preferredProvider === "meta_cloud" ||
      (!core.configured && isWhatsAppCloudConfigured());

    if (useMetaCloud) {
      const cloudRes = await sendWhatsAppCloudMessage({
        toPhoneE164: params.leadPhoneE164,
        bodyText: params.renderedMessage,
      });

      await db.whatsAppMessage.create({
        data: {
          companyId: params.companyId,
          leadId: params.leadId,
          contactName: params.leadName,
          phone: params.leadPhoneE164,
          sender: "agent",
          content: params.renderedMessage,
          messageType: `template:${params.templateId}`,
          status: cloudRes.ok ? "sent_meta_cloud" : "failed",
        },
      });

      if (!cloudRes.ok) {
        return {
          success: false,
          statusCode: cloudRes.statusCode as 400 | 502 | 503,
          error: cloudRes.error || "Meta WhatsApp Cloud API dispatch failed.",
        };
      }

      await db.crmActivity.create({
        data: {
          leadId: params.leadId,
          type: "whatsapp",
          summary: `WhatsApp Template Sent via Meta Cloud (${params.templateId})`,
          dueDate: new Date(),
          status: "done",
          assignedToName: params.agentName,
          feedback: params.renderedMessage,
        },
      });

      return {
        success: true,
        provider: "meta_cloud" as const,
        messageSid: cloudRes.messageId,
        status: "sent",
      };
    }

    if (!core.configured || !core.accountSid || !core.authToken || !core.whatsappNumber) {
      if (process.env.NODE_ENV === "production") {
        await db.whatsAppMessage.create({
          data: {
            companyId: params.companyId,
            leadId: params.leadId,
            contactName: params.leadName,
            phone: params.leadPhoneE164,
            sender: "agent",
            content: params.renderedMessage,
            messageType: `template:${params.templateId}`,
            status: "failed",
          },
        });
        return {
          success: false,
          statusCode: 503 as const,
          error: "WhatsApp provider is not configured.",
        };
      }

      await db.whatsAppMessage.create({
        data: {
          companyId: params.companyId,
          leadId: params.leadId,
          contactName: params.leadName,
          phone: params.leadPhoneE164,
          sender: "agent",
          content: params.renderedMessage,
          messageType: `template:${params.templateId}`,
          status: "mock_sent",
        },
      });

      return {
        success: true,
        mock: true,
        messageSid: `SM_mock_wa_${Date.now()}`,
      };
    }

    const toWhatsApp = `whatsapp:${params.leadPhoneE164}`;
    const fromWhatsApp = core.whatsappNumber.startsWith("whatsapp:")
      ? core.whatsappNumber
      : `whatsapp:${core.whatsappNumber}`;

    try {
      const client = twilio(core.accountSid, core.authToken);
      const msg = await client.messages.create({
        to: toWhatsApp,
        from: fromWhatsApp,
        body: params.renderedMessage,
      });

      await db.whatsAppMessage.create({
        data: {
          companyId: params.companyId,
          leadId: params.leadId,
          contactName: params.leadName,
          phone: params.leadPhoneE164,
          sender: "agent",
          content: params.renderedMessage,
          messageType: `template:${params.templateId}`,
          status: msg.status || "sent",
        },
      });

      await db.crmActivity.create({
        data: {
          leadId: params.leadId,
          type: "whatsapp",
          summary: `WhatsApp Template Sent (${params.templateId})`,
          dueDate: new Date(),
          status: "done",
          assignedToName: params.agentName,
          feedback: params.renderedMessage,
        },
      });

      return {
        success: true,
        messageSid: msg.sid,
        status: msg.status,
      };
    } catch (error) {
      console.error("[Twilio WhatsApp Error]:", error);
      await db.whatsAppMessage.create({
        data: {
          companyId: params.companyId,
          leadId: params.leadId,
          contactName: params.leadName,
          phone: params.leadPhoneE164,
          sender: "agent",
          content: params.renderedMessage,
          messageType: `template:${params.templateId}`,
          status: "failed",
        },
      });
      return {
        success: false,
        statusCode: 502 as const,
        error: "Failed to dispatch WhatsApp template.",
      };
    }
  }

  /**
   * 3. BROWSER WEBRTC SOFTPHONE ACCESS TOKEN
   * Requires TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID (starting with "SK"),
   * TWILIO_API_KEY_SECRET, and TWILIO_TWIML_APP_SID. Never falls back to accountSid.
   * Throws TwilioConfigError (logging variable NAMES only) if missing or invalid.
   */
  static generateVoiceToken(identity: string) {
    const softphone = getTwilioSoftphoneConfig();
    if (!softphone.configured) {
      console.error(
        "[Twilio Voice Token] Configuration error. Missing or invalid variables:",
        softphone.invalidVars.join(", ")
      );
      throw new TwilioConfigError(softphone.invalidVars);
    }

    const AccessToken = twilio.jwt.AccessToken;
    const VoiceGrant = AccessToken.VoiceGrant;

    const voiceGrant = new VoiceGrant({
      outgoingApplicationSid: softphone.twimlAppSid,
      incomingAllow: false,
    });

    const token = new AccessToken(
      softphone.accountSid!,
      softphone.apiKeySid,
      softphone.apiKeySecret,
      {
        identity,
        ttl: 600,
      }
    );

    token.addGrant(voiceGrant);

    return {
      success: true,
      token: token.toJwt(),
      identity,
      ttl: 600,
    };
  }

  /**
   * 4. TRAI INDIA DLT SMS DISPATCH
   * Follows Twilio India DLT Programmable Messaging documentation:
   * - Business PE ID (`TWILIO_DLT_ENTITY_ID`) and Alphanumeric Sender ID (`TWILIO_DLT_SENDER_ID`)
   *   are pre-registered and mapped to the Twilio account / Messaging Service.
   * - Every outbound SMS requires an approved numeric `dltTemplateId` matching the message body
   *   (and optionally uses Twilio Content API `contentSid` + `contentVariables` when mapped).
   * - Compliance gate (consent, opt-out, DND, IST window, frequency cap, DLT ID) runs first.
   */
  static async sendDltSms(params: SendDltSmsParams) {
    const trimmedTemplateId = (params.dltTemplateId || "").trim();
    if (!/^\d{6,25}$/.test(trimmedTemplateId)) {
      return {
        success: false,
        statusCode: 400 as const,
        code: "INVALID_DLT_TEMPLATE_ID",
        error: "Valid numeric TRAI DLT Template ID is required for Indian SMS dispatch.",
      };
    }

    const compliance = await evaluateServerCompliance({
      companyId: params.companyId,
      phoneE164: params.toPhoneE164,
      contactId: params.leadId,
      contactName: params.leadName || params.toPhoneE164,
      leadId: params.leadId,
      channel: "sms",
      purpose: params.purpose || "service",
      triggeredBy: `DLT SMS (${trimmedTemplateId})`,
      dltTemplateId: trimmedTemplateId,
    });

    if (!compliance.allowed) {
      return {
        success: false,
        statusCode: 403 as const,
        code: compliance.decision === "Deferred" ? "COMPLIANCE_DEFERRED" : "COMPLIANCE_BLOCKED",
        error: compliance.reason,
        checks: compliance.checks,
      };
    }

    const dltConfig = getTwilioDltSmsConfig();
    if (!dltConfig.configured) {
      console.error(
        "[Twilio DLT SMS] Configuration error. Missing or invalid variables:",
        dltConfig.invalidVars.join(", ")
      );
      if (process.env.NODE_ENV === "production") {
        throw new TwilioConfigError(
          dltConfig.invalidVars,
          `Twilio India DLT SMS is not configured. Missing or invalid variables: ${dltConfig.invalidVars.join(", ")}`
        );
      }

      return {
        success: true,
        mock: true,
        messageSid: `SM_mock_dlt_${Date.now()}`,
        dltEntityId: dltConfig.entityId || "dev-entity",
        dltSenderId: dltConfig.senderId || "DEVCRM",
        dltTemplateId: trimmedTemplateId,
      };
    }

    const client = twilio(dltConfig.accountSid, dltConfig.authToken);
    const payload = params.contentSid
      ? {
          to: params.toPhoneE164,
          ...(dltConfig.messagingServiceSid
            ? { messagingServiceSid: dltConfig.messagingServiceSid, from: dltConfig.senderId }
            : { from: dltConfig.senderId }),
          contentSid: params.contentSid,
          ...(params.contentVariables
            ? { contentVariables: JSON.stringify(params.contentVariables) }
            : {}),
        }
      : {
          to: params.toPhoneE164,
          ...(dltConfig.messagingServiceSid
            ? { messagingServiceSid: dltConfig.messagingServiceSid, from: dltConfig.senderId }
            : { from: dltConfig.senderId }),
          body: params.body,
        };

    const msg = await client.messages.create(payload);

    if (params.leadId) {
      await db.crmActivity.create({
        data: {
          leadId: params.leadId,
          type: "note",
          summary: `DLT SMS Sent (Template ${trimmedTemplateId})`,
          dueDate: new Date(),
          status: "done",
          assignedToName: params.agentName,
          feedback: `Twilio SID: ${msg.sid} | Entity: ${dltConfig.entityId} | Sender: ${dltConfig.senderId}`,
        },
      });
    }

    return {
      success: true,
      messageSid: msg.sid,
      status: msg.status,
      dltTemplateId: trimmedTemplateId,
      dltSenderId: dltConfig.senderId,
    };
  }
}
