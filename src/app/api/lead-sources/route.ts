import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { getServerAppBaseUrl } from "@/lib/env";
import { IntegrationProvider } from "@/generated/prisma/index";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import {
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

export type ChannelStatus =
  | "Not connected"
  | "Configured, waiting for first lead"
  | "Live"
  | "Error";

const CreateLeadSourceSchema = z
  .object({
    name: z.string().trim().min(1, "Channel name is required").max(120),
    sourceChannel: z.string().trim().min(1).max(80).optional(),
    virtualNumber: z.string().trim().max(32).optional(),
    seriesType: z.enum(["140-series", "1600-series"]).default("1600-series"),
    defaultAgent: z.string().trim().max(80).optional(),
  })
  .strict();

function isConfiguredEnv(val: string | undefined): boolean {
  if (!val) return false;
  const t = val.trim();
  if (!t) return false;
  const u = t.toUpperCase();
  return !u.startsWith("YOUR") && !u.includes("XXXX");
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, [
      "campaigns:view",
      "leads:view_all",
      "leads:view_team",
      "leads:view_own",
    ]);

    const { searchParams } = new URL(req.url);
    const daysParam = Number(searchParams.get("days") || "30");
    const windowDays = daysParam === 7 || daysParam === 90 ? daysParam : 30;
    const sinceDate = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

    const leadWhere = scopeByOwnership(ctx, {
      companyId: ctx.companyId,
      createdAt: { gte: sinceDate },
    });

    const [leads, siteVisitsInWindow, campaigns, integrations, routes, referralCount] = await Promise.all([
      db.lead.findMany({
        where: leadWhere,
        select: {
          id: true,
          name: true,
          source: true,
          score: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      db.siteVisit.findMany({
        where: { companyId: ctx.companyId, createdAt: { gte: sinceDate } },
        select: { id: true, leadId: true },
        take: 500,
      }),
      db.campaign.findMany({
        where: { companyId: ctx.companyId },
        select: { id: true, source: true, budget: true },
        take: 100,
      }),
      db.integration.findMany({
        where: { companyId: ctx.companyId },
        select: {
          id: true,
          provider: true,
          name: true,
          isEnabled: true,
          config: true,
          updatedAt: true,
        },
      }),
      db.numberRoute.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.referral.count({ where: { companyId: ctx.companyId } }),
    ]);

    const dealsInWindow = await db.deal.findMany({
      where: {
        companyId: ctx.companyId,
        createdAt: { gte: sinceDate },
      },
      select: { id: true, leadId: true },
      take: 300,
    });

    const visitsCountByLeadId = new Map<string, number>();
    for (const v of siteVisitsInWindow) {
      visitsCountByLeadId.set(v.leadId, (visitsCountByLeadId.get(v.leadId) || 0) + 1);
    }

    const { baseUrl: appBaseUrl, isLocalhost: isLocalhostBaseUrl } = getServerAppBaseUrl();
    const publicInquiryUrl = appBaseUrl
      ? `${appBaseUrl}/api/public/inquiry`
      : "/api/public/inquiry";

    const metaIntegration = integrations.find((i) => i.provider === IntegrationProvider.META);
    const googleIntegration = integrations.find((i) => i.provider === IntegrationProvider.GOOGLE_ADS);
    const whatsappIntegration = integrations.find((i) => i.provider === IntegrationProvider.WHATSAPP);

    const metaOAuthEnvConfigured =
      isConfiguredEnv(process.env.META_CLIENT_ID) &&
      isConfiguredEnv(process.env.META_CLIENT_SECRET) &&
      isConfiguredEnv(process.env.META_REDIRECT_URI);
    const metaWebhookVerifyConfigured = isConfiguredEnv(process.env.META_WEBHOOK_VERIFY_TOKEN);
    const twilioWhatsappConfigured =
      isConfiguredEnv(process.env.TWILIO_ACCOUNT_SID) &&
      isConfiguredEnv(process.env.TWILIO_AUTH_TOKEN) &&
      (isConfiguredEnv(process.env.TWILIO_WHATSAPP_NUMBER) ||
        isConfiguredEnv(process.env.TWILIO_PHONE_NUMBER));

    const metaCfg = (metaIntegration?.config as Record<string, unknown>) || {};

    const channelDefs: Array<{
      id: string;
      name: string;
      category:
        | "Digital Ads"
        | "Property Portals"
        | "Social & Direct"
        | "Offline & QR"
        | "Referral Network";
      sources: string[];
      utmSource: string;
      utmMedium: string;
      webhookUrl: string;
      verifyTokenEnvKey: string | null;
      setupSteps: string[];
      resolveStatus: (leadsInWindowCount: number) => {
        status: ChannelStatus;
        statusDetail: string;
      };
    }> = [
      {
        id: "src-meta",
        name: "Meta Ads (Facebook & Instagram)",
        category: "Digital Ads",
        sources: ["Facebook Ad", "Instagram", "Meta Ads"],
        utmSource: "meta_ads",
        utmMedium: "paid_social",
        webhookUrl: `${appBaseUrl}/api/integrations/meta/callback`,
        verifyTokenEnvKey: "META_WEBHOOK_VERIFY_TOKEN",
        setupSteps: [
          "Configure META_CLIENT_ID, META_CLIENT_SECRET, META_REDIRECT_URI, and INTEGRATION_ENCRYPTION_KEY in server environment variables.",
          "Connect your workspace Meta Page using the Meta Ads OAuth flow (Admin role required).",
          "Subscribe your Lead Ads app to your Meta Page webhook using META_WEBHOOK_VERIFY_TOKEN.",
        ],
        resolveStatus: (count) => {
          if (metaIntegration?.isEnabled && metaCfg.lastPingOk === false) {
            return {
              status: "Error",
              statusDetail:
                typeof metaCfg.lastPingError === "string"
                  ? metaCfg.lastPingError
                  : "Meta token ping failed",
            };
          }
          if (metaIntegration?.isEnabled) {
            return count > 0
              ? { status: "Live", statusDetail: `Received ${count} lead(s) in last ${windowDays}d` }
              : {
                  status: "Configured, waiting for first lead",
                  statusDetail: "Meta OAuth connected; no leads received in selected window",
                };
          }
          return count > 0
            ? { status: "Live", statusDetail: `Manual/legacy leads recorded (${count} in ${windowDays}d)` }
            : { status: "Not connected", statusDetail: "Connect Meta OAuth in Integrations" };
        },
      },
      {
        id: "src-google",
        name: "Google Search Ads & PPC",
        category: "Digital Ads",
        sources: ["Google Ads", "Google"],
        utmSource: "google_ads",
        utmMedium: "cpc",
        webhookUrl: publicInquiryUrl,
        verifyTokenEnvKey: null,
        setupSteps: [
          "Tag Google Ads landing URLs with utm_source=google_ads and utm_medium=cpc pointing to your public inquiry page.",
          "Automated Google Ads API lead-form sync is planned; website form submissions are captured via /api/public/inquiry.",
        ],
        resolveStatus: (count) => {
          if (googleIntegration?.isEnabled) {
            return count > 0
              ? { status: "Live", statusDetail: `${count} lead(s) in last ${windowDays}d` }
              : { status: "Configured, waiting for first lead", statusDetail: "Connected; awaiting first lead" };
          }
          return count > 0
            ? { status: "Live", statusDetail: `${count} tagged lead(s) in last ${windowDays}d` }
            : { status: "Not connected", statusDetail: "Google Ads connector not enabled" };
        },
      },
      {
        id: "src-99acres",
        name: "99acres Developer Listing",
        category: "Property Portals",
        sources: ["99acres"],
        utmSource: "99acres",
        utmMedium: "portal",
        webhookUrl: publicInquiryUrl,
        verifyTokenEnvKey: null,
        setupSteps: [
          "Native 99acres API webhook sync is marked as Planned.",
          "Export portal leads as CSV from 99acres and upload them via Data & Backup -> Import Portal Leads (CSV).",
        ],
        resolveStatus: (count) =>
          count > 0
            ? { status: "Live", statusDetail: `${count} CSV/manual lead(s) in last ${windowDays}d` }
            : { status: "Not connected", statusDetail: "Planned connector (CSV import supported)" },
      },
      {
        id: "src-magicbricks",
        name: "MagicBricks Lead Sync",
        category: "Property Portals",
        sources: ["MagicBricks"],
        utmSource: "magicbricks",
        utmMedium: "portal",
        webhookUrl: publicInquiryUrl,
        verifyTokenEnvKey: null,
        setupSteps: [
          "Native MagicBricks API webhook sync is marked as Planned.",
          "Export leads as CSV from MagicBricks and import them via Data & Backup -> Import Portal Leads (CSV).",
        ],
        resolveStatus: (count) =>
          count > 0
            ? { status: "Live", statusDetail: `${count} CSV/manual lead(s) in last ${windowDays}d` }
            : { status: "Not connected", statusDetail: "Planned connector (CSV import supported)" },
      },
      {
        id: "src-whatsapp",
        name: "WhatsApp Click-to-Chat",
        category: "Social & Direct",
        sources: ["WhatsApp"],
        utmSource: "whatsapp",
        utmMedium: "messaging",
        webhookUrl: `${appBaseUrl}/api/telephony/whatsapp`,
        verifyTokenEnvKey: null,
        setupSteps: [
          "Configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_WHATSAPP_NUMBER in server environment variables.",
          "Share Click-to-Chat links or public inquiry URLs tagged with utm_source=whatsapp.",
        ],
        resolveStatus: (count) => {
          const configured = Boolean(whatsappIntegration?.isEnabled || twilioWhatsappConfigured);
          if (configured) {
            return count > 0
              ? { status: "Live", statusDetail: `${count} lead(s) in last ${windowDays}d` }
              : { status: "Configured, waiting for first lead", statusDetail: "Twilio WhatsApp configured; waiting for leads" };
          }
          return count > 0
            ? { status: "Live", statusDetail: `${count} lead(s) in last ${windowDays}d` }
            : { status: "Not connected", statusDetail: "Configure TWILIO_WHATSAPP_NUMBER in server env" };
        },
      },
      {
        id: "src-website",
        name: "Direct Website & Inquiry Forms",
        category: "Offline & QR",
        sources: ["Website", "Walk-in"],
        utmSource: "website_qr",
        utmMedium: "qr",
        webhookUrl: publicInquiryUrl,
        verifyTokenEnvKey: null,
        setupSteps: [
          "Ensure APP_BASE_URL (or NEXT_PUBLIC_ROOT_DOMAIN) points to your production domain.",
          "Website and hoarding QR forms POST directly to /api/public/inquiry with tenant Host verification and rate limiting.",
        ],
        resolveStatus: (count) =>
          count > 0
            ? { status: "Live", statusDetail: `${count} lead(s) in last ${windowDays}d` }
            : {
                status: "Configured, waiting for first lead",
                statusDetail: "Public inquiry endpoint ready; waiting for first submission",
              },
      },
      {
        id: "src-referrals",
        name: "Buyer & Partner Referrals",
        category: "Referral Network",
        sources: ["Referral"],
        utmSource: "referral",
        utmMedium: "referral",
        webhookUrl: publicInquiryUrl,
        verifyTokenEnvKey: null,
        setupSteps: [
          "Enroll referrers under Finance & Docs -> Referrals.",
          "Tag referred buyer leads with source 'Referral' to attribute visits and deal closures.",
        ],
        resolveStatus: (count) => {
          if (count > 0) {
            return { status: "Live", statusDetail: `${count} lead(s) in last ${windowDays}d` };
          }
          if (referralCount > 0) {
            return {
              status: "Configured, waiting for first lead",
              statusDetail: `${referralCount} referrer(s) enrolled; waiting for referred lead`,
            };
          }
          return { status: "Not connected", statusDetail: "No referral partners enrolled yet" };
        },
      },
    ];

    const dealLeadIds = new Set(dealsInWindow.map((d) => d.leadId).filter(Boolean));

    const channels = channelDefs.map((def) => {
      const sourceSet = new Set(def.sources.map((s) => s.toLowerCase()));
      const chLeads = leads.filter((l) => sourceSet.has((l.source || "").toLowerCase()));
      const avgScore =
        chLeads.length > 0
          ? Math.round(chLeads.reduce((s, l) => s + l.score, 0) / chLeads.length)
          : null;
      const hotLeads = chLeads.filter((l) => l.score > 80).length;
      const visits = chLeads.reduce((s, l) => s + (visitsCountByLeadId.get(l.id) || 0), 0);
      const closed = chLeads.filter((l) => dealLeadIds.has(l.id)).length;
      const matchingCampaigns = campaigns.filter((c) =>
        sourceSet.has((c.source || "").toLowerCase())
      );
      const spend = matchingCampaigns.reduce((s, c) => s + (c.budget || 0), 0);
      const cplRupees = chLeads.length > 0 && spend > 0 ? Math.round(spend / chLeads.length) : null;
      const convPct =
        chLeads.length > 0 ? Number(((closed / chLeads.length) * 100).toFixed(1)) : null;
      const lastLeadAt = chLeads[0]?.createdAt ? chLeads[0].createdAt.toISOString() : null;
      const { status, statusDetail } = def.resolveStatus(chLeads.length);

      return {
        id: def.id,
        name: def.name,
        category: def.category,
        status,
        statusDetail,
        leadsCount: chLeads.length,
        avgScore,
        hotLeads,
        siteVisits: visits,
        closedDeals: closed,
        spendRupees: spend > 0 ? spend : null,
        cplRupees,
        conversionRatePct: convPct,
        utmSource: def.utmSource,
        utmMedium: def.utmMedium,
        webhookUrl: def.webhookUrl,
        verifyTokenEnvKey: def.verifyTokenEnvKey,
        setupSteps: def.setupSteps,
        lastLeadAt,
      };
    });

    for (const nr of routes) {
      const nrLeads = leads.filter(
        (l) => (l.source || "").toLowerCase() === nr.sourceChannel.toLowerCase()
      );
      const status: ChannelStatus = !nr.isActive
        ? "Not connected"
        : nrLeads.length > 0
        ? "Live"
        : "Configured, waiting for first lead";
      channels.push({
        id: nr.id,
        name: nr.campaignLabel || nr.sourceChannel,
        category: "Offline & QR",
        status,
        statusDetail: nr.isActive
          ? `Route ${nr.virtualNumber}`
          : "Number route disabled",
        leadsCount: nrLeads.length,
        avgScore:
          nrLeads.length > 0
            ? Math.round(nrLeads.reduce((s, l) => s + l.score, 0) / nrLeads.length)
            : null,
        hotLeads: nrLeads.filter((l) => l.score > 80).length,
        siteVisits: nrLeads.reduce((s, l) => s + (visitsCountByLeadId.get(l.id) || 0), 0),
        closedDeals: 0,
        spendRupees: null,
        cplRupees: null,
        conversionRatePct: null,
        utmSource: nr.sourceChannel.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
        utmMedium: "offline_route",
        webhookUrl: publicInquiryUrl,
        verifyTokenEnvKey: null,
        setupSteps: [
          `Route ${nr.virtualNumber} attributed to ${nr.sourceChannel}.`,
          "Leads submitted with matching source or UTM parameters map here.",
        ],
        lastLeadAt: nrLeads[0]?.createdAt ? nrLeads[0].createdAt.toISOString() : null,
      });
    }

    const totalLeads = leads.length;
    const totalHotLeads = leads.filter((l) => l.score > 80).length;
    const totalSiteVisits = leads.reduce((s, l) => s + (visitsCountByLeadId.get(l.id) || 0), 0);
    const totalSpend = channels.reduce((s, c) => s + (c.spendRupees || 0), 0);
    const blendedCpl =
      totalLeads > 0 && totalSpend > 0 ? Math.round(totalSpend / totalLeads) : null;
    const visitConversionPct =
      totalLeads > 0 ? Number(((totalSiteVisits / totalLeads) * 100).toFixed(1)) : null;

    const metaConnection = {
      connected: Boolean(metaIntegration?.isEnabled),
      oauthEnvConfigured: metaOAuthEnvConfigured,
      webhookVerifyConfigured: metaWebhookVerifyConfigured,
      accountName: typeof metaCfg.accountName === "string" ? metaCfg.accountName : null,
      accountId: typeof metaCfg.accountId === "string" ? metaCfg.accountId : null,
      connectedAt: typeof metaCfg.connectedAt === "string" ? metaCfg.connectedAt : null,
      formsCount: typeof metaCfg.formsCount === "number" ? metaCfg.formsCount : null,
      lastPingAt: typeof metaCfg.lastPingAt === "string" ? metaCfg.lastPingAt : null,
      lastPingOk: typeof metaCfg.lastPingOk === "boolean" ? metaCfg.lastPingOk : null,
      lastPingError: typeof metaCfg.lastPingError === "string" ? metaCfg.lastPingError : null,
    };

    const connectors = [
      {
        id: "website-form",
        name: "Public Website & QR Inquiry Form",
        category: "Offline & QR",
        availability: "Available" as const,
        description:
          "Tenant-scoped public form endpoint (/api/public/inquiry) with Turnstile and rate limiting.",
        actionHref: null,
      },
      {
        id: "meta-oauth",
        name: "Meta Lead Ads (Facebook & Instagram)",
        category: "Digital Ads",
        availability: metaOAuthEnvConfigured ? ("Available" as const) : ("Coming soon" as const),
        description: metaOAuthEnvConfigured
          ? "Connect your Meta Business account via OAuth."
          : "Requires META_CLIENT_ID, META_CLIENT_SECRET, and META_REDIRECT_URI in server env.",
        actionHref: metaOAuthEnvConfigured ? "/api/integrations/meta/auth" : null,
      },
      {
        id: "csv-portal-import",
        name: "Portal CSV Import (99acres / MagicBricks / Housing.com)",
        category: "Property Portals",
        availability: "Available" as const,
        description: "Upload exported portal CSV spreadsheets in Data & Backup.",
        actionHref: "/data-backup",
      },
      {
        id: "portal-api-sync",
        name: "Live Portal API Webhooks (99acres / MagicBricks)",
        category: "Property Portals",
        availability: "Coming soon" as const,
        description: "Direct real-time portal API polling & webhook connectors are planned.",
        actionHref: null,
      },
      {
        id: "google-ads-api",
        name: "Google Ads Lead Form Extensions",
        category: "Digital Ads",
        availability: "Coming soon" as const,
        description: "Direct Google Ads webhook ingestion is planned; use UTM tags on landing URLs today.",
        actionHref: null,
      },
    ];

    return NextResponse.json({
      success: true,
      windowDays,
      appBaseUrl,
      isLocalhostBaseUrl,
      channels,
      summary: {
        totalLeads,
        totalHotLeads,
        totalSiteVisits,
        totalSpend: totalSpend > 0 ? totalSpend : null,
        blendedCpl,
        visitConversionPct,
        activeChannels: channels.filter((c) => c.status === "Live").length,
        configuredChannels: channels.filter(
          (c) => c.status === "Live" || c.status === "Configured, waiting for first lead"
        ).length,
      },
      metaConnection,
      connectors,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to load lead sources:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load lead sources" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "campaigns:manage");

    const rate = await checkScopedRateLimit({
      scope: "lead_sources_create",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateLeadSourceSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const route = await db.numberRoute.create({
      data: {
        companyId: ctx.companyId,
        virtualNumber: data.virtualNumber || "N/A",
        sourceChannel: data.sourceChannel || data.name,
        campaignLabel: data.name,
        seriesType: data.seriesType,
        assignedAgent: data.defaultAgent || ctx.userName,
        isActive: true,
      },
    });

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "number_route",
        entityId: route.id,
        action: "CREATE",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: { campaignLabel: route.campaignLabel, sourceChannel: route.sourceChannel },
      },
    });

    return NextResponse.json({ success: true, source: route }, { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create lead source channel:", error);
    return NextResponse.json(
      { success: false, error: "Failed to add lead source" },
      { status: 500 }
    );
  }
}
