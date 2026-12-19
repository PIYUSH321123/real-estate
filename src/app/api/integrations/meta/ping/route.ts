import { NextResponse } from "next/server";
import db from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { IntegrationProvider } from "@/generated/prisma/index";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { checkScopedRateLimit } from "@/lib/rate-limit";

interface GraphAccountsResponse {
  data?: Array<{
    id?: string;
    name?: string;
    leadgen_forms?: {
      summary?: {
        total_count?: number;
      };
    };
  }>;
  error?: { code?: number };
}

interface GraphMeResponse {
  id?: string;
  name?: string;
  error?: { code?: number };
}

/**
 * POST /api/integrations/meta/ping
 * Admin-only server check that decrypts the stored Meta access token for the
 * authenticated workspace and validates it against the Meta Graph API.
 * Never returns raw provider error bodies or tokens to the browser.
 */
export async function POST() {
  try {
    const session = await requireRole("ADMIN");

    const rate = await checkScopedRateLimit({
      scope: "meta_connection_ping",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: 10,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many connection test attempts. Please wait a moment." },
        { status: 429 }
      );
    }

    const integration = await db.integration.findFirst({
      where: {
        companyId: session.companyId,
        provider: IntegrationProvider.META,
      },
      select: {
        id: true,
        isEnabled: true,
        config: true,
      },
    });

    if (!integration || !integration.isEnabled) {
      return NextResponse.json(
        { ok: false, connected: false, error: "Meta integration is not connected for this workspace." },
        { status: 404 }
      );
    }

    const config = (integration.config as Record<string, unknown>) || {};
    const encryptedToken =
      typeof config.encryptedAccessToken === "string" ? config.encryptedAccessToken : "";

    if (!encryptedToken) {
      const checkedAt = new Date().toISOString();
      await db.integration.updateMany({
        where: { id: integration.id, companyId: session.companyId },
        data: {
          config: {
            ...config,
            lastPingAt: checkedAt,
            lastPingOk: false,
            lastPingError: "Stored access token is missing. Reconnect Meta OAuth.",
          },
        },
      });
      return NextResponse.json(
        { ok: false, error: "Stored Meta access token is missing. Please reconnect Meta Ads." },
        { status: 400 }
      );
    }

    let accessToken = "";
    try {
      accessToken = decryptSecret(encryptedToken);
    } catch {
      const checkedAt = new Date().toISOString();
      await db.integration.updateMany({
        where: { id: integration.id, companyId: session.companyId },
        data: {
          config: {
            ...config,
            lastPingAt: checkedAt,
            lastPingOk: false,
            lastPingError: "Could not decrypt stored Meta token.",
          },
        },
      });
      return NextResponse.json(
        { ok: false, error: "Stored Meta token could not be decrypted. Please reconnect Meta Ads." },
        { status: 500 }
      );
    }

    const checkedAt = new Date().toISOString();

    if (accessToken.startsWith("mock_")) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { ok: false, error: "Simulated Meta tokens are disabled in production." },
          { status: 403 }
        );
      }

      const updatedConfig = {
        ...config,
        lastPingAt: checkedAt,
        lastPingOk: true,
        lastPingError: null,
      };
      await db.integration.updateMany({
        where: { id: integration.id, companyId: session.companyId },
        data: { config: updatedConfig },
      });

      return NextResponse.json({
        ok: true,
        valid: true,
        mode: "development_mock",
        accountName: typeof config.accountName === "string" ? config.accountName : "Dev Mock Meta",
        formsCount: typeof config.formsCount === "number" ? config.formsCount : null,
        checkedAt,
        message: "Development mock Meta integration detected (live Graph API not called).",
      });
    }

    // Live Meta Graph API verification (token passed strictly in Authorization header)
    const meRes = await fetch("https://graph.facebook.com/v18.0/me?fields=id,name", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    const meJson = (await meRes.json().catch(() => ({}))) as GraphMeResponse;

    if (!meRes.ok || !meJson.id) {
      const safeError =
        meRes.status === 401 || meJson.error?.code === 190
          ? "Meta access token expired or revoked. Please reconnect Meta Ads."
          : `Meta Graph API verification failed (HTTP ${meRes.status}).`;

      await db.integration.updateMany({
        where: { id: integration.id, companyId: session.companyId },
        data: {
          config: {
            ...config,
            lastPingAt: checkedAt,
            lastPingOk: false,
            lastPingError: safeError,
          },
        },
      });

      await db.auditLog.create({
        data: {
          companyId: session.companyId,
          entityType: "integration",
          entityId: integration.id,
          action: "META_PING_FAILED",
          actorId: session.userId,
          actorName: session.userId,
          actorRole: session.role,
          changes: { httpStatus: meRes.status },
        },
      });

      return NextResponse.json({ ok: false, error: safeError }, { status: 502 });
    }

    let pageName = meJson.name || (typeof config.accountName === "string" ? config.accountName : "Meta Account");
    let formsCount: number | null = null;

    try {
      const accountsRes = await fetch(
        "https://graph.facebook.com/v18.0/me/accounts?fields=id,name,leadgen_forms.limit(1).summary(true)",
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(8000),
          cache: "no-store",
        }
      );
      if (accountsRes.ok) {
        const accountsJson = (await accountsRes.json().catch(() => ({}))) as GraphAccountsResponse;
        if (Array.isArray(accountsJson.data)) {
          if (accountsJson.data[0]?.name) {
            pageName = accountsJson.data[0].name;
          }
          formsCount = accountsJson.data.reduce(
            (sum, acc) => sum + (acc.leadgen_forms?.summary?.total_count ?? 0),
            0
          );
        }
      }
    } catch {
      // Non-fatal if accounts/forms permission was omitted
    }

    await db.integration.updateMany({
      where: { id: integration.id, companyId: session.companyId },
      data: {
        config: {
          ...config,
          accountName: pageName,
          formsCount,
          lastPingAt: checkedAt,
          lastPingOk: true,
          lastPingError: null,
        },
      },
    });

    await db.auditLog.create({
      data: {
        companyId: session.companyId,
        entityType: "integration",
        entityId: integration.id,
        action: "META_PING_OK",
        actorId: session.userId,
        actorName: session.userId,
        actorRole: session.role,
        changes: { formsCount: formsCount ?? "unknown" },
      },
    });

    return NextResponse.json({
      ok: true,
      valid: true,
      mode: "live",
      accountName: pageName,
      formsCount,
      checkedAt,
      message: "Meta Graph API connection verified.",
    });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("POST /api/integrations/meta/ping failed:", error);
    return NextResponse.json(
      { ok: false, error: "Could not verify Meta connection. Please try again." },
      { status: 502 }
    );
  }
}
