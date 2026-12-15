import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/config/site-config";

function getSiteUrl(): string {
  const raw = (SITE_CONFIG.appUrl || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").trim();
  return raw.replace(/\/+$/, "");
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
