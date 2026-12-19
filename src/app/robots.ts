import type { MetadataRoute } from "next";
import { getPublicBaseUrl } from "@/config/site-config";

function getSiteUrl(): string {
  return getPublicBaseUrl() || "https://example.com";
}

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/home", "/home/privacy", "/home/terms", "/properties/", "/agents/"],
        disallow: [
          "/admin",
          "/api",
          "/v1",
          "/login",
          "/dashboard",
          "/leads",
          "/follow-ups",
          "/site-visits",
          "/calls",
          "/ai-voice",
          "/whatsapp",
          "/smart-matches",
          "/co-broking",
          "/website",
          "/loan-emi",
          "/commissions",
          "/documents",
          "/referrals",
          "/lead-sources",
          "/team-reports",
          "/activity-management",
          "/compliance",
          "/data-backup",
          "/notifications",
          "/settings",
          "/marketing",
          "/mobile-agent",
          "/erp",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
