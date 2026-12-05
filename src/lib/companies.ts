import { SITE_CONFIG } from "@/config/site-config";

export interface CompanyColors {
  primary: string;
  primaryHover: string;
  bgLight: string;
  bgLightHover: string;
  gradientStart: string;
  gradientEnd: string;
  textAccent: string;
}

export interface CompanyConfig {
  id: string;
  primaryColor: string;
  slug: string;
  name: string;
  logoText: string;
  tagline: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  colors: CompanyColors;
}

const DEFAULT_COLORS: CompanyColors = {
  primary: "#0F766E",
  primaryHover: "#0D655E",
  bgLight: "#F0FDFA",
  bgLightHover: "#CCFBF1",
  gradientStart: "#0F766E",
  gradientEnd: "#115E59",
  textAccent: "#0F766E",
};

// Dynamic companies load from PostgreSQL; no hardcoded demo companies in source code.
export const COMPANIES: Record<string, CompanyConfig> = {};

const defaultSlug = process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG || "workspace";

export const DEFAULT_COMPANY: CompanyConfig = {
  id: defaultSlug,
  primaryColor: DEFAULT_COLORS.primary,
  slug: defaultSlug,
  name: SITE_CONFIG.brandName,
  logoText: SITE_CONFIG.brandName,
  tagline: SITE_CONFIG.tagline,
  description: "",
  phone: SITE_CONFIG.primaryPhoneDisplay,
  email: SITE_CONFIG.email,
  address: SITE_CONFIG.officeAddress.line1,
  colors: DEFAULT_COLORS,
};

export function getCompanyConfig(slug?: string | null): CompanyConfig {
  if (!slug) return DEFAULT_COMPANY;

  const normalizedSlug = slug.toLowerCase().trim();
  if (COMPANIES[normalizedSlug]) {
    return COMPANIES[normalizedSlug];
  }

  return {
    ...DEFAULT_COMPANY,
    slug: normalizedSlug,
  };
}
