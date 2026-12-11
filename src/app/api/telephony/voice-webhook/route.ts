import { NextRequest } from "next/server";
import twilio from "twilio";
import db from "@/lib/db";
import { checkCompanyDailyCallCap } from "@/lib/rate-limit";
import { isAllowedTelephonyPhone } from "@/lib/services/telephony-service";
import { readTwilioRequest } from "@/lib/telephony/verify-twilio";

async function handleVoiceWebhook(req: NextRequest) {
  const { valid, params } = await readTwilioRequest(req);
  if (!valid) {
    console.warn("[Twilio Voice Webhook] Rejected request: invalid Twilio signature");
    return new Response("Invalid Twilio signature", { status: 403 });
  }

  const from = (params.From || "").trim();
  const to = (params.To || "").trim();

  if (!from.startsWith("client:")) {
    console.warn("[Twilio Voice Webhook] Rejected request: From must start with client:");
    return new Response("Forbidden: invalid caller identity", { status: 403 });
  }

  const identity = from.slice("client:".length).trim();
  const companyId = identity.split("_")[0]?.trim();
  if (!companyId) {
    console.warn("[Twilio Voice Webhook] Rejected request: missing companyId in client identity");
    return new Response("Forbidden: invalid company identity", { status: 403 });
  }

  if (!isAllowedTelephonyPhone(to)) {
    console.warn("[Twilio Voice Webhook] Rejected request: target number not allowed");
    return new Response("Forbidden: invalid destination number", { status: 403 });
  }

  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { id: true, status: true },
  });
  if (!company || company.status !== "Active") {
    console.warn(`[Twilio Voice Webhook] Rejected request: inactive company ${companyId}`);
    return new Response("Forbidden: inactive company", { status: 403 });
  }

  const dailyCap = await checkCompanyDailyCallCap(company.id);
  if (!dailyCap.allowed) {
    console.warn(`[Twilio Voice Webhook] Rejected request: daily cap reached for ${company.id}`);
    return new Response("Forbidden: daily call cap reached", { status: 403 });
  }

  const callerId = process.env.TWILIO_PHONE_NUMBER?.trim();
  if (!callerId) {
    console.warn("[Twilio Voice Webhook] Rejected request: TWILIO_PHONE_NUMBER missing");
    return new Response("Forbidden: callerId not configured", { status: 403 });
  }

  const response = new twilio.twiml.VoiceResponse();
  response.say(
    { voice: "Polly.Aditi", language: "en-IN" },
    "Connecting you to the prospective buyer. Please stay on the line."
  );

  const dial = response.dial({
    callerId,
    record: "record-from-answer-dual",
    timeLimit: 3600,
  });
  dial.number(to);

  return new Response(response.toString(), {
    headers: { "Content-Type": "text/xml" },
  });
}

export async function POST(req: NextRequest) {
  return handleVoiceWebhook(req);
}
