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

export interface AreaHighlight {
  name: string;
  note: string;
}

export interface FaqEntry {
  question: string;
  answer: string;
  defaultOpen?: boolean;
  includeReraVerificationLink?: boolean;
}

export interface SiteConfig {
  appUrl: string;
  brandName: string;
  legalEntityName: string;
  tagline: string;
  city: string;
  stats: {
    familiesGuided: number;
  };
  perks: {
    freeCabVisits: boolean;
  };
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
  areas: AreaHighlight[];
  faq: {
    eyebrow: string;
    heading: string;
    subheading: string;
    deskHours: string;
    items: FaqEntry[];
  };
  footer: {
    navigationLinks: Array<{ label: string; href: string }>;
  };
  trustMetrics: TrustMetric[];
}

function readPublicStr(value: string | undefined, fallback = ""): string {
  const trimmed = value?.trim();
  return trimmed && trimmed !== "undefined" ? trimmed : fallback;
}

export const BRAND = "Real Estate CRM";

const brandName = readPublicStr(process.env.NEXT_PUBLIC_APP_NAME, BRAND);
const legalEntityName = readPublicStr(process.env.NEXT_PUBLIC_LEGAL_ENTITY, brandName);
const supportPhone = readPublicStr(process.env.NEXT_PUBLIC_SUPPORT_PHONE, "");
const supportWhatsapp = readPublicStr(process.env.NEXT_PUBLIC_WHATSAPP_PHONE, supportPhone).replace(/\D/g, "");
const supportEmail = readPublicStr(process.env.NEXT_PUBLIC_SUPPORT_EMAIL, "");
const reraNumber = readPublicStr(process.env.NEXT_PUBLIC_RERA_ID, "");
const city = readPublicStr(process.env.NEXT_PUBLIC_CITY ?? "Pune", "Pune");
const appUrl = readPublicStr(process.env.NEXT_PUBLIC_APP_URL, "");
const rawFamilies = Number(process.env.NEXT_PUBLIC_FAMILIES_GUIDED ?? 0);
const familiesGuided = Number.isFinite(rawFamilies) && rawFamilies > 0 ? Math.floor(rawFamilies) : 0;
const freeCabVisits = process.env.NEXT_PUBLIC_FREE_CAB === "true";

const areaList: AreaHighlight[] = [
  { name: "Baner", note: "High Street dining & metro corridor" },
  { name: "Wakad", note: "Expressway & IT park proximity" },
  { name: "Kharadi", note: "EON IT Hub & luxury gated villas" },
  { name: "Hinjewadi", note: `${city}'s premier tech & retail hub` },
  { name: "Hadapsar", note: "Magarpatta & SP Infocity belt" },
  { name: "Lonavala", note: "Sahyadri hills & Pavna lake escapes" },
];

export function getPublicBaseUrl(): string {
  const prodUrl = readPublicStr(process.env.NEXT_PUBLIC_PRODUCTION_URL, "").replace(/\/+$/, "");
  if (prodUrl) return prodUrl;

  const configuredAppUrl = readPublicStr(process.env.NEXT_PUBLIC_APP_URL, "").replace(/\/+$/, "");
  if (
    configuredAppUrl &&
    !configuredAppUrl.includes("localhost") &&
    !configuredAppUrl.includes("127.0.0.1")
  ) {
    return configuredAppUrl;
  }

  const rootDomain = readPublicStr(process.env.NEXT_PUBLIC_ROOT_DOMAIN, "").replace(/\/+$/, "");
  if (rootDomain) {
    return rootDomain.startsWith("http") ? rootDomain : `https://${rootDomain}`;
  }

  return "";
}

export function getBrandExportSlug(): string {
  const slug = brandName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return slug || "real-estate-crm";
}

export const SITE_CONFIG: SiteConfig = {
  appUrl,
  brandName,
  legalEntityName,
  tagline: readPublicStr(process.env.NEXT_PUBLIC_TAGLINE, "Real Estate Sales & Advisory Platform"),
  city,
  stats: {
    familiesGuided,
  },
  perks: {
    freeCabVisits,
  },
  primaryPhone: supportPhone,
  primaryPhoneDisplay: readPublicStr(process.env.NEXT_PUBLIC_SUPPORT_PHONE_DISPLAY, supportPhone),
  whatsappPhone: supportWhatsapp,
  whatsappPhoneDisplay: readPublicStr(process.env.NEXT_PUBLIC_SUPPORT_PHONE_DISPLAY, supportPhone),
  email: supportEmail,
  officeAddress: {
    line1: readPublicStr(process.env.NEXT_PUBLIC_OFFICE_LINE1, ""),
    line2: readPublicStr(process.env.NEXT_PUBLIC_OFFICE_LINE2, ""),
    locality: readPublicStr(process.env.NEXT_PUBLIC_OFFICE_LOCALITY, ""),
    city: readPublicStr(process.env.NEXT_PUBLIC_CITY, city),
    state: readPublicStr(process.env.NEXT_PUBLIC_OFFICE_STATE, ""),
    pincode: readPublicStr(process.env.NEXT_PUBLIC_OFFICE_PINCODE, ""),
    googleMapsUrl: readPublicStr(process.env.NEXT_PUBLIC_OFFICE_MAPS_URL, ""),
  },
  rera: {
    number: reraNumber,
    authority: readPublicStr(process.env.NEXT_PUBLIC_RERA_AUTHORITY, "MahaRERA"),
    verificationUrl: readPublicStr(
      process.env.NEXT_PUBLIC_RERA_URL,
      "https://maharerait.maharashtra.gov.in/"
    ),
    disclaimer:
      "Project specifications, availability, and pricing displayed are for reference and subject to developer updates.",
    propertyIds: {},
  },
  brokerageClaim: {
    badgeText: readPublicStr(process.env.NEXT_PUBLIC_BROKERAGE_BADGE, "Direct Inventory"),
    fullText: readPublicStr(process.env.NEXT_PUBLIC_BROKERAGE_CLAIM, "Direct Developer Inventory"),
    disclaimer: "Terms and conditions apply based on project developer agreements.",
  },
  areas: areaList,
  faq: {
    eyebrow: "Questions",
    heading: "Before you book a visit",
    subheading:
      "Clear answers on pricing, RERA verification, scheduled site visits and home loan assistance.",
    deskHours: `Call or message our ${city} desk between 9:30 AM and 8:00 PM for floor plans and builder price sheets.`,
    items: [
      {
        question: "How is buyer pricing structured?",
        answer:
          "Prices shown reflect direct developer inventory terms. Ask our advisory desk for the written cost sheet before you book.",
        defaultOpen: true,
      },
      {
        question: "How do I check that a project is RERA registered?",
        answer:
          "Every eligible listing displays its RERA registration details where provided. You can verify any project directly on",
        includeReraVerificationLink: true,
      },
      {
        question: "What happens after I book a site visit?",
        answer: freeCabVisits
          ? "We confirm your slot on WhatsApp, arrange complimentary doorstep cab pickup, and an advisor accompanies you on-site. There is no obligation to buy."
          : "We confirm your slot on WhatsApp and an advisor meets you on-site for a guided project walkthrough. There is no obligation to buy.",
      },
      {
        question: "Can you help with a home loan?",
        answer:
          "We share EMI estimates and introduce you to lending partners. You choose the bank and the loan terms.",
      },
    ],
  },
  footer: {
    navigationLinks: [
      { label: "Home", href: "#top" },
      { label: "Featured Properties", href: "#homes" },
      { label: `${city} Neighbourhoods`, href: "#areas" },
      { label: "Client Reviews", href: "#reviews" },
      { label: "Questions & FAQs", href: "#faq" },
    ],
  },
  trustMetrics: [],
};
