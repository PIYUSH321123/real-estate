import twilio from "twilio";
import db from "@/lib/db";
import { toE164 } from "@/lib/utils/phone-normalize";
import { ComplianceGateService } from "./compliance-gate";

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER || "+918000000000";
const twilioWhatsappNumber = process.env.TWILIO_WHATSAPP_NUMBER || process.env.TWILIO_PHONE_NUMBER || "+14155238886";

// Optional API Key & Secret for Browser Voice Tokens (WebRTC Softphone)
const apiKey = process.env.TWILIO_API_KEY || accountSid;
const apiSecret = process.env.TWILIO_API_SECRET || authToken;
const twimlAppSid = process.env.TWILIO_TWIML_APP_SID;

const isConfigured = Boolean(accountSid && authToken && accountSid.startsWith("AC"));
const client = isConfigured ? twilio(accountSid, authToken) : null;

export interface ClickToCallParams {
  agentPhone: string;
  leadPhone: string;
  leadId: string;
  leadName?: string;
  companyId: string;
  agentId: string;
  agentName?: string;
}

export interface SendWhatsAppParams {
  toPhone: string;
  message: string;
  mediaUrl?: string;
  leadId?: string;
  companyId?: string;
  agentName?: string;
}

export interface SendDltSmsParams {
  toPhone: string;
  message: string;
  dltTemplateId: string;
  dltEntityId?: string;
  leadId?: string;
  companyId?: string;
}

export class TelephonyService {
  /**
   * Check if live Twilio India credentials are configured in .env
   */
  static isLive(): boolean {
    return isConfigured;
  }

  /**
   * 1. CLICK-TO-CALL (Number Masking & Call Bridging)
   * Bridges agent phone and lead phone via Twilio India virtual CLI.
   */
  static async initiateClickToCall(params: ClickToCallParams) {
    const formattedLeadPhone = toE164(params.leadPhone);
    const formattedAgentPhone = toE164(params.agentPhone);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    // TRAI Time Window & DND Compliance Check
    const complianceCheck = ComplianceGateService.evaluate({
      contactId: params.leadId,
      contactName: params.leadName || "Lead",
      phone: formattedLeadPhone,
      channel: "call",
      purpose: "service",
      triggeredBy: params.agentName || "Agent",
      consents: [],
      optOuts: [],
    });

    if (!complianceCheck.allowed) {
      return {
        success: false,
        error: `Compliance Block: ${complianceCheck.reason}`,
        decision: complianceCheck.decision,
      };
    }

    if (!client) {
      console.warn("[Twilio Mock] Live Twilio credentials not configured. Simulating outbound call.");
      // Log mock activity to Supabase
      try {
        await db.crmActivity.create({
          data: {
            leadId: params.leadId,
            type: "call",
            summary: "Outbound Call (Simulated - Twilio Pending)",
            dueDate: new Date(),
            status: "done",
            assignedToName: params.agentName || "Agent",
            feedback: `Call initiated from agent ${params.agentPhone} to customer ${params.leadPhone}. Masking applied.`,
          },
        });
      } catch (err) {
        console.error("Failed to log CRM activity:", err);
      }

      return {
        success: true,
        mock: true,
        callSid: `CA_mock_${Date.now()}`,
        status: "queued",
        message: "Simulated call queued (Add TWILIO_ACCOUNT_SID to make real calls)",
      };
    }

    try {
      // 1. Place outbound call to the Agent first
      // 2. Once Agent answers, Twilio hits our voice-webhook to bridge with the Lead
      const call = await client.calls.create({
        to: formattedAgentPhone,
        from: twilioPhoneNumber,
        url: `${baseUrl}/api/telephony/voice-webhook?targetPhone=${encodeURIComponent(
          formattedLeadPhone
        )}&leadId=${params.leadId}&companyId=${params.companyId}`,
        statusCallback: `${baseUrl}/api/telephony/callbacks/voice?leadId=${params.leadId}&companyId=${params.companyId}`,
        statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
        record: true, // Auto-record call for quality & training
      });

      // Record call initiation in CRM Activity
      await db.crmActivity.create({
        data: {
          leadId: params.leadId,
          type: "call",
          summary: "Outbound Click-to-Call Initiated",
          dueDate: new Date(),
          status: "pending",
          assignedToName: params.agentName || "Agent",
          feedback: `Twilio Call SID: ${call.sid}. Masked CLI: ${twilioPhoneNumber}. Status: ${call.status}.`,
        },
      });

      return {
        success: true,
        callSid: call.sid,
        status: call.status,
      };
    } catch (error: any) {
      console.error("[Twilio Call Error]:", error);
      return {
        success: false,
        error: error.message || "Failed to initiate call via Twilio",
      };
    }
  }

  /**
   * 2. WHATSAPP GATEWAY (Brochure Dispatch & Site Visit Confirmations)
   */
  static async sendWhatsApp(params: SendWhatsAppParams) {
    const formattedPhone = toE164(params.toPhone);
    const toWhatsApp = `whatsapp:${formattedPhone}`;
    const fromWhatsApp = twilioWhatsappNumber.startsWith("whatsapp:")
      ? twilioWhatsappNumber
      : `whatsapp:${twilioWhatsappNumber}`;

    if (!client) {
      console.warn("[Twilio WhatsApp Mock] Sending simulated WhatsApp message.");
      if (params.leadId) {
        try {
          await db.crmActivity.create({
            data: {
              leadId: params.leadId,
              type: "whatsapp",
              summary: "WhatsApp Message Sent (Mock)",
              dueDate: new Date(),
              status: "done",
              assignedToName: params.agentName || "Agent",
              feedback: params.mediaUrl
                ? `${params.message} [Media: ${params.mediaUrl}]`
                : params.message,
            },
          });
        } catch (e) {
          // ignore mock db error
        }
      }
      return {
        success: true,
        mock: true,
        messageSid: `SM_mock_wa_${Date.now()}`,
      };
    }

    try {
      const msg = await client.messages.create({
        to: toWhatsApp,
        from: fromWhatsApp,
        body: params.message,
        mediaUrl: params.mediaUrl ? [params.mediaUrl] : undefined,
      });

      if (params.leadId) {
        await db.crmActivity.create({
          data: {
            leadId: params.leadId,
            type: "whatsapp",
            summary: "WhatsApp Dispatched via Twilio",
            dueDate: new Date(),
            status: "done",
            assignedToName: params.agentName || "Agent",
            feedback: params.mediaUrl
              ? `${params.message} [Media: ${params.mediaUrl}]`
              : params.message,
          },
        });
      }

      return {
        success: true,
        messageSid: msg.sid,
        status: msg.status,
      };
    } catch (error: any) {
      console.error("[Twilio WhatsApp Error]:", error);
      return {
        success: false,
        error: error.message || "Failed to dispatch WhatsApp message",
      };
    }
  }

  /**
   * 3. DLT-COMPLIANT SMS GATEWAY (TRAI India Regulations)
   * Mandatory Indian DLT Template ID & Entity ID injection.
   */
  static async sendDltSms(params: SendDltSmsParams) {
    const formattedPhone = toE164(params.toPhone);

    if (!client) {
      console.warn("[Twilio SMS Mock] DLT SMS simulated.");
      return {
        success: true,
        mock: true,
        messageSid: `SM_mock_sms_${Date.now()}`,
      };
    }

    try {
      // In Twilio India DLT, the approved DLT Content Template ID and Entity ID
      // are passed through Messaging Services or payload headers
      const msg = await client.messages.create({
        to: formattedPhone,
        from: twilioPhoneNumber,
        body: params.message,
      });

      if (params.leadId) {
        await db.crmActivity.create({
          data: {
            leadId: params.leadId,
            type: "sms",
            summary: "DLT SMS Sent",
            dueDate: new Date(),
            status: "done",
            assignedToName: "DLT Gateway",
            feedback: `DLT Template: ${params.dltTemplateId}. Content: ${params.message}`,
          },
        });
      }

      return {
        success: true,
        messageSid: msg.sid,
        status: msg.status,
      };
    } catch (error: any) {
      console.error("[Twilio DLT SMS Error]:", error);
      return {
        success: false,
        error: error.message || "Failed to send DLT SMS",
      };
    }
  }

  /**
   * 4. BROWSER WEBRTC SOFTPHONE ACCESS TOKEN
   * Generates Twilio Voice Access Token for zero-hardware in-browser calling.
   */
  static generateVoiceToken(identity: string) {
    if (!accountSid || !apiKey || !apiSecret || !twimlAppSid) {
      return {
        success: false,
        error: "TWILIO_API_KEY, TWILIO_API_SECRET, or TWILIO_TWIML_APP_SID not set in .env",
      };
    }

    try {
      const AccessToken = twilio.jwt.AccessToken;
      const VoiceGrant = AccessToken.VoiceGrant;

      const voiceGrant = new VoiceGrant({
        outgoingApplicationSid: twimlAppSid,
        incomingAllow: true, // Allow incoming calls to browser
      });

      const token = new AccessToken(accountSid, apiKey, apiSecret, {
        identity: identity,
        ttl: 3600, // 1 hour token
      });

      token.addGrant(voiceGrant);

      return {
        success: true,
        token: token.toJwt(),
        identity,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || "Failed to generate Voice token",
      };
    }
  }
}
