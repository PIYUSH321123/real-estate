import { toE164 } from "@/lib/utils/phone-normalize";
import { toast } from "sonner";

export function isMobileUserAgent(ua?: string): boolean {
  const agent = ua ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(agent);
}

export function isMaskedPhoneValue(phone?: string | null): boolean {
  if (!phone) return true;
  return /[•*xX]/.test(phone);
}

export type CallIntent =
  | { mode: "unavailable"; reason: string; dialerPath?: string }
  | { mode: "tel"; href: string; phoneE164: string }
  | { mode: "in_app_dialer"; phoneE164: string; dialerPath: string };

export function buildCallIntent(params: {
  phone?: string | null;
  leadId?: string;
  isMobile?: boolean;
}): CallIntent {
  const { phone, leadId, isMobile = isMobileUserAgent() } = params;
  if (!phone || !phone.trim()) {
    return {
      mode: "unavailable",
      reason: "No phone number available on this record.",
    };
  }
  if (isMaskedPhoneValue(phone)) {
    return {
      mode: "in_app_dialer",
      phoneE164: "",
      dialerPath: leadId ? `/calls?leadId=${encodeURIComponent(leadId)}` : "/calls",
    };
  }
  const phoneE164 = toE164(phone);
  if (isMobile) {
    return {
      mode: "tel",
      href: `tel:${phoneE164}`,
      phoneE164,
    };
  }
  const query = new URLSearchParams();
  query.set("phone", phoneE164);
  if (leadId) query.set("leadId", leadId);
  return {
    mode: "in_app_dialer",
    phoneE164,
    dialerPath: `/calls?${query.toString()}`,
  };
}

export type WhatsAppIntent =
  | { mode: "unavailable"; reason: string }
  | { mode: "in_app_hub"; hubPath: string }
  | { mode: "wa_me"; url: string };

export function buildWhatsAppIntent(params: {
  phone?: string | null;
  leadId?: string;
  text?: string;
  useInAppHub?: boolean;
}): WhatsAppIntent {
  const { phone, leadId, text, useInAppHub } = params;
  if (useInAppHub && leadId) {
    return {
      mode: "in_app_hub",
      hubPath: `/whatsapp?leadId=${encodeURIComponent(leadId)}`,
    };
  }
  if (!phone || isMaskedPhoneValue(phone)) {
    if (leadId) {
      return {
        mode: "in_app_hub",
        hubPath: `/whatsapp?leadId=${encodeURIComponent(leadId)}`,
      };
    }
    return {
      mode: "unavailable",
      reason: "Full phone number unavailable.",
    };
  }
  const digits = toE164(phone).replace(/\D/g, "");
  if (!digits) {
    return { mode: "unavailable", reason: "Invalid phone number." };
  }
  const suffix = text ? `?text=${encodeURIComponent(text)}` : "";
  return {
    mode: "wa_me",
    url: `https://wa.me/${digits}${suffix}`,
  };
}

export function handleSmartCall(params: {
  phone?: string | null;
  leadId?: string;
  navigate?: (path: string) => void;
}): void {
  const intent = buildCallIntent({
    phone: params.phone,
    leadId: params.leadId,
  });

  if (intent.mode === "unavailable") {
    toast.error(intent.reason);
    return;
  }

  if (intent.mode === "tel") {
    window.open(intent.href, "_self");
    return;
  }

  if (intent.phoneE164 && typeof navigator !== "undefined" && navigator.clipboard) {
    void navigator.clipboard.writeText(intent.phoneE164).catch(() => {});
  }
  toast.info(
    intent.phoneE164
      ? `Number copied (${intent.phoneE164}) — opening in-app dialer`
      : "Opening in-app dialer"
  );
  if (params.navigate) {
    params.navigate(intent.dialerPath);
  } else {
    window.location.assign(intent.dialerPath);
  }
}

export function handleSmartWhatsApp(params: {
  phone?: string | null;
  leadId?: string;
  text?: string;
  useInAppHub?: boolean;
  navigate?: (path: string) => void;
}): void {
  const intent = buildWhatsAppIntent({
    phone: params.phone,
    leadId: params.leadId,
    text: params.text,
    useInAppHub: params.useInAppHub,
  });

  if (intent.mode === "unavailable") {
    toast.error(intent.reason);
    return;
  }

  if (intent.mode === "in_app_hub") {
    if (params.navigate) {
      params.navigate(intent.hubPath);
    } else {
      window.location.assign(intent.hubPath);
    }
    return;
  }

  window.open(intent.url, "_blank", "noopener,noreferrer");
}
