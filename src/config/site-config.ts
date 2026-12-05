/**
 * Centralized site & brand configuration sourced from environment variables.
 * No hard-coded agency brand URLs or demo RERA maps in application source code.
 */

export interface TrustMetric {
  id: string;
  label: string;
  value: string;
  description: string;
  iconName: "ShieldCheck" | "Percent" | "Users" | "Car" | "Clock" | "Building2";
}

export interface SiteConfig {
  appUrl: string;
  brandName: string;
  legalEntityName: string;
  tagline: string;
  city: string;
  primaryPhone: string;
  primaryPhoneDisplay: string;
  whatsappPhone: string;
  whatsappPhoneDisplay: string;
  email: string;
  officeAddress: {
    line1: string;
    line2: string;
    locality: string;
    city: string;
    state: string;
    pincode: string;
    googleMapsUrl: string;
  };
  rera: {
    number: string;
    authority: string;
    verificationUrl: string;
    disclaimer: string;
    propertyIds: Record<string, string>;
  };
  brokerageClaim: {
    badgeText: string;
    fullText: string;
    disclaimer: string;
  };
  trustMetrics: TrustMetric[];
}

const brandName = process.env.NEXT_PUBLIC_APP_NAME || "Real Estate CRM";
const legalEntityName = process.env.NEXT_PUBLIC_LEGAL_ENTITY || brandName;
const supportPhone = process.env.NEXT_PUBLIC_SUPPORT_PHONE || "";
const supportWhatsapp = (process.env.NEXT_PUBLIC_WHATSAPP_PHONE || supportPhone).replace(/\D/g, "");
const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "";
const reraNumber = process.env.NEXT_PUBLIC_RERA_ID || "";
const city = process.env.NEXT_PUBLIC_CITY || "";
const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";

export const SITE_CONFIG: SiteConfig = {
  appUrl,
  brandName,
  legalEntityName,
  tagline: process.env.NEXT_PUBLIC_TAGLINE || "Real Estate Sales & Advisory Platform",
  city,
  primaryPhone: supportPhone,
  primaryPhoneDisplay: process.env.NEXT_PUBLIC_SUPPORT_PHONE_DISPLAY || supportPhone,
  whatsappPhone: supportWhatsapp,
  whatsappPhoneDisplay: process.env.NEXT_PUBLIC_SUPPORT_PHONE_DISPLAY || supportPhone,
  email: supportEmail,
  officeAddress: {
    line1: process.env.NEXT_PUBLIC_OFFICE_LINE1 || "",
    line2: process.env.NEXT_PUBLIC_OFFICE_LINE2 || "",
    locality: process.env.NEXT_PUBLIC_OFFICE_LOCALITY || "",
    city,
    state: process.env.NEXT_PUBLIC_OFFICE_STATE || "",
    pincode: process.env.NEXT_PUBLIC_OFFICE_PINCODE || "",
    googleMapsUrl: process.env.NEXT_PUBLIC_OFFICE_MAPS_URL || "",
  },
  rera: {
    number: reraNumber,
    authority: process.env.NEXT_PUBLIC_RERA_AUTHORITY || "RERA",
    verificationUrl: process.env.NEXT_PUBLIC_RERA_URL || "",
    disclaimer:
      "Project specifications, availability, and pricing displayed are for reference and subject to developer updates.",
    propertyIds: {},
  },
  brokerageClaim: {
    badgeText: process.env.NEXT_PUBLIC_BROKERAGE_BADGE || "Direct Inventory",
    fullText: process.env.NEXT_PUBLIC_BROKERAGE_CLAIM || "Verified Developer Inventory",
    disclaimer: "Terms and conditions apply based on project developer agreements.",
  },
  trustMetrics: [],
};
