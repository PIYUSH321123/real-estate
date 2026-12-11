import db from "@/lib/db";
import { encryptSecret } from "@/lib/crypto";
import { IntegrationProvider } from "@/generated/prisma/index";

const PROVIDER_MAP: Record<string, IntegrationProvider> = {
  meta: IntegrationProvider.META,
  google: IntegrationProvider.GOOGLE_ADS,
  youtube: IntegrationProvider.YOUTUBE,
};

const DB_PROVIDER_MAP: Record<IntegrationProvider, string> = {
  [IntegrationProvider.META]: "meta",
  [IntegrationProvider.GOOGLE_ADS]: "google",
  [IntegrationProvider.YOUTUBE]: "youtube",
  [IntegrationProvider.GOOGLE_ANALYTICS]: "google_analytics",
  [IntegrationProvider.WHATSAPP]: "whatsapp",
  [IntegrationProvider.LINKEDIN]: "linkedin",
};

/**
 * Fetches all integrations strictly scoped to `companyId`.
 * Never returns stored access tokens or secrets.
 */
export async function getIntegrationsByCompanyId(companyId: string) {
  const dbIntegrations = await db.integration.findMany({
    where: { companyId },
    select: {
      id: true,
      provider: true,
      isEnabled: true,
      config: true,
    },
  });

  return dbIntegrations.map((integration) => {
    const config = (integration.config as Record<string, unknown>) || {};
    const providerId = DB_PROVIDER_MAP[integration.provider] || integration.provider.toLowerCase();

    return {
      id: providerId,
      accountId: typeof config.accountId === "string" ? config.accountId : "",
      accountName: typeof config.accountName === "string" ? config.accountName : "",
      connectedAt:
        typeof config.connectedAt === "string"
          ? config.connectedAt
          : new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
      syncEnabled: integration.isEnabled,
      leadsSyncedCount: typeof config.leadsSyncedCount === "number" ? config.leadsSyncedCount : 0,
      spendTracked: typeof config.spendTracked === "string" ? config.spendTracked : "₹0",
    };
  });
}

/**
 * Disconnects an integration strictly scoped to `companyId`.
 */
export async function disconnectIntegrationByCompanyId(companyId: string, providerId: string) {
  const provider = PROVIDER_MAP[providerId];

  if (!provider) {
    throw new Error(`Invalid integration provider: ${providerId}`);
  }

  await db.integration.deleteMany({
    where: {
      companyId,
      provider,
    },
  });
}

/**
 * Toggles sync status for an integration strictly scoped to `companyId`.
 */
export async function toggleIntegrationSyncByCompanyId(
  companyId: string,
  providerId: string,
  isEnabled: boolean
) {
  const provider = PROVIDER_MAP[providerId];

  if (!provider) {
    throw new Error(`Invalid integration provider: ${providerId}`);
  }

  const updated = await db.integration.updateMany({
    where: {
      companyId,
      provider,
    },
    data: { isEnabled },
  });

  if (updated.count === 0) {
    throw new Error("Integration not found to toggle sync.");
  }
}

/**
 * Saves mock Google / YouTube integration config in non-production environments only.
 */
export async function saveMockIntegrationByCompanyId(
  companyId: string,
  providerId: string,
  accountName: string,
  accountId: string
) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Mock integrations are disabled in production.");
  }

  const provider = PROVIDER_MAP[providerId];

  if (!provider) {
    throw new Error(`Invalid integration provider: ${providerId}`);
  }

  const connectedAt = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const spendTracked = providerId === "google" ? "₹24,800" : "₹4,200";

  const config = {
    accountId,
    accountName,
    connectedAt,
    spendTracked,
    leadsSyncedCount: 0,
    accessToken: `mock_token_${providerId}_${Math.random().toString(36).substring(2, 9)}`,
  };

  const name = providerId === "google" ? "Google Ads" : "YouTube Ads";

  const existing = await db.integration.findFirst({
    where: {
      companyId,
      provider,
    },
    select: { id: true },
  });

  if (existing) {
    await db.integration.updateMany({
      where: { id: existing.id, companyId },
      data: {
        name,
        isEnabled: true,
        config,
      },
    });
  } else {
    await db.integration.create({
      data: {
        companyId,
        provider,
        name,
        isEnabled: true,
        config,
      },
    });
  }

  return {
    id: providerId,
    accountId: config.accountId,
    accountName: config.accountName,
    connectedAt: config.connectedAt,
    syncEnabled: true,
    leadsSyncedCount: 0,
    spendTracked: config.spendTracked,
  };
}

/**
 * Handles Meta Ads OAuth callback token exchange and saving into database.
 * Strictly scopes by verified `companyId` from HMAC-signed state.
 * Rejects mock codes/fallbacks in production.
 */
export async function handleMetaOAuthCallback(input: {
  companyId: string;
  companySlug: string;
  code: string;
  origin: string;
}) {
  const { companyId, companySlug, code, origin } = input;
  const normalizedSlug = companySlug.toLowerCase().trim();

  const clientId = process.env.META_CLIENT_ID?.trim();
  const clientSecret = process.env.META_CLIENT_SECRET?.trim();
  const redirectUri =
    process.env.META_REDIRECT_URI?.trim() || `${origin}/api/integrations/meta/callback`;

  let accessToken = "";
  let accountName = "Meta Ads Account";
  let accountId = "ACT-000000";

  if (code.startsWith("mock_")) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Simulated OAuth codes are rejected in production.");
    }
    accessToken = `mock_fb_access_token_${Math.random().toString(36).substring(2, 10)}`;
    accountName = `Simulated Meta Ads (${normalizedSlug})`;
    accountId = "ACT-920193481";
  } else {
    if (!clientId || !clientSecret) {
      throw new Error("Meta OAuth credentials are not configured.");
    }

    const tokenParams = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      client_secret: clientSecret,
      code,
    });
    const tokenResponse = await fetch(
      `https://graph.facebook.com/v18.0/oauth/access_token?${tokenParams.toString()}`
    );
    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.access_token) {
      throw new Error("Meta OAuth token exchange failed");
    }

    accessToken = String(tokenData.access_token);

    try {
      const meResponse = await fetch(
        `https://graph.facebook.com/v18.0/me?fields=name,id&access_token=${encodeURIComponent(
          accessToken
        )}`
      );
      const meData = await meResponse.json();
      if (meResponse.ok && meData.name) {
        accountName = `${meData.name} Page (FB-ID: ${meData.id})`;
        accountId = `ACT-${meData.id}`;
      }
    } catch {
      console.warn("Failed to fetch custom Meta profile details, using defaults.");
    }
  }

  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { id: true },
  });
  if (!company) {
    throw new Error("Company not found.");
  }

  const encryptedAccessToken = encryptSecret(accessToken);

  const config = {
    encryptedAccessToken,
    accountName,
    accountId,
    connectedAt: new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    spendTracked: "₹0",
    leadsSyncedCount: 0,
  };

  const existingIntegration = await db.integration.findFirst({
    where: {
      companyId: company.id,
      provider: IntegrationProvider.META,
    },
    select: { id: true },
  });

  if (existingIntegration) {
    await db.integration.updateMany({
      where: { id: existingIntegration.id, companyId: company.id },
      data: {
        isEnabled: true,
        name: "Meta Ads Lead Sync",
        config,
      },
    });
  } else {
    await db.integration.create({
      data: {
        companyId: company.id,
        provider: IntegrationProvider.META,
        name: "Meta Ads Lead Sync",
        isEnabled: true,
        config,
      },
    });
  }

  return { success: true, companySlug: normalizedSlug };
}
