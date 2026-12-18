/**
 * Direct Meta WhatsApp Cloud API delivery adapter.
 * Complements Twilio WhatsApp so tenants can switch providers via WHATSAPP_PROVIDER="meta_cloud"
 * without modifying route handlers or compliance gates.
 */

export interface WhatsAppCloudSendInput {
  toPhoneE164: string;
  bodyText: string;
  metaTemplateName?: string;
  languageCode?: string;
  templateBodyParams?: string[];
}

export interface WhatsAppCloudSendResult {
  ok: boolean;
  messageId?: string;
  statusCode: number;
  error?: string;
}

function getWhatsAppCloudConfig() {
  const accessToken = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim();
  const apiVersion = (process.env.WHATSAPP_CLOUD_API_VERSION || "v20.0").trim();
  return { accessToken, phoneNumberId, apiVersion };
}

export function isWhatsAppCloudConfigured(): boolean {
  const { accessToken, phoneNumberId } = getWhatsAppCloudConfig();
  return Boolean(
    accessToken &&
      !accessToken.startsWith("your-") &&
      phoneNumberId &&
      /^\d{6,30}$/.test(phoneNumberId)
  );
}

export async function sendWhatsAppCloudMessage(
  input: WhatsAppCloudSendInput
): Promise<WhatsAppCloudSendResult> {
  const cfg = getWhatsAppCloudConfig();
  if (!isWhatsAppCloudConfigured() || !cfg.accessToken || !cfg.phoneNumberId) {
    return {
      ok: false,
      statusCode: 503,
      error: "Meta WhatsApp Cloud API is not configured (set WHATSAPP_CLOUD_ACCESS_TOKEN and WHATSAPP_CLOUD_PHONE_NUMBER_ID).",
    };
  }

  const toDigits = input.toPhoneE164.replace(/\D/g, "");
  const payload = input.metaTemplateName
    ? {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits,
        type: "template",
        template: {
          name: input.metaTemplateName,
          language: { code: input.languageCode || "en" },
          ...(input.templateBodyParams && input.templateBodyParams.length > 0
            ? {
                components: [
                  {
                    type: "body",
                    parameters: input.templateBodyParams.map((text) => ({ type: "text", text })),
                  },
                ],
              }
            : {}),
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits,
        type: "text",
        text: { preview_url: false, body: input.bodyText },
      };

  const res = await fetch(
    `https://graph.facebook.com/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  const data = (await res.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    return {
      ok: false,
      statusCode: res.status || 502,
      error: data.error?.message || `Meta WhatsApp Cloud error (${res.status})`,
    };
  }

  return {
    ok: true,
    statusCode: 200,
    messageId: data.messages?.[0]?.id || `wa_cloud_${Date.now()}`,
  };
}
