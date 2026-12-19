import { NumberRouteItem } from "@/types/compliance";

function isRealConfiguredNumber(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  const upper = trimmed.toUpperCase();
  if (upper.includes("XXXX") || upper.includes("YOUR-") || upper.includes("YOUR_")) {
    return false;
  }
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 7;
}

/**
 * Builds NumberRouteItem entries for non-secret telephony sender numbers
 * configured in server environment variables (TWILIO_PHONE_NUMBER, TWILIO_WHATSAPP_NUMBER).
 * Never exposes credentials or tokens.
 */
export function getConfiguredTwilioEnvRoutes(): NumberRouteItem[] {
  const routes: NumberRouteItem[] = [];

  const voiceRaw = process.env.TWILIO_PHONE_NUMBER;
  if (isRealConfiguredNumber(voiceRaw)) {
    const clean = voiceRaw.trim();
    routes.push({
      id: "env-twilio-voice",
      number: clean,
      displayNumber: clean,
      series: "Virtual (CPaaS)",
      use: "Outbound Voice & SMS",
      status: "Configured",
      purpose: "virtual",
      source: "Twilio Config",
      description: "Configured via TWILIO_PHONE_NUMBER",
      dndRule: "Consent + Calling Window enforced",
    });
  }

  const waRaw = process.env.TWILIO_WHATSAPP_NUMBER;
  if (isRealConfiguredNumber(waRaw)) {
    const clean = waRaw.trim().replace(/^whatsapp:/i, "");
    routes.push({
      id: "env-twilio-whatsapp",
      number: clean,
      displayNumber: clean,
      series: "Virtual (CPaaS)",
      use: "WhatsApp Cloud / Twilio Sender",
      status: "Configured",
      purpose: "service",
      source: "Twilio Config",
      description: "Configured via TWILIO_WHATSAPP_NUMBER",
      dndRule: "Opt-in template messages only",
    });
  }

  return routes;
}

/**
 * Merges tenant NumberRoute database rows with configured server Twilio numbers,
 * avoiding duplicate phone numbers.
 */
export function mergeConfiguredNumberRoutes(
  dbRoutes: NumberRouteItem[],
  envRoutes: NumberRouteItem[] = getConfiguredTwilioEnvRoutes()
): NumberRouteItem[] {
  const seen = new Set(dbRoutes.map((r) => r.number.replace(/\s+/g, "")));
  const merged = [...dbRoutes];
  for (const er of envRoutes) {
    if (!seen.has(er.number.replace(/\s+/g, ""))) {
      merged.push(er);
      seen.add(er.number.replace(/\s+/g, ""));
    }
  }
  return merged;
}
