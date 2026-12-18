import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { resolveTenant } from "@/lib/tenant";
import { checkScopedRateLimit, extractTrustedClientIp } from "@/lib/rate-limit";
import {
  ingestPortalLead,
  parsePortalLeadPayload,
  verifyPortalWebhookAuth,
} from "@/lib/services/portal-ingest";

const TENANT_SLUG_RE = /^[a-z0-9-]{2,63}$/;

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const isAuthed = verifyPortalWebhookAuth({
      rawBody,
      signatureHeader: req.headers.get("x-portal-signature"),
      authorizationHeader: req.headers.get("authorization"),
    });

    if (!isAuthed) {
      return NextResponse.json({ error: "Invalid portal webhook signature." }, { status: 401 });
    }

    // Resolve tenant either via subdomain Host header or explicitly authenticated x-tenant-slug
    let companyId: string | null = null;
    const hostTenant = await resolveTenant(req);
    if (hostTenant) {
      companyId = hostTenant.id;
    } else {
      const explicitSlug = (
        req.headers.get("x-tenant-slug") ||
        req.nextUrl.searchParams.get("tenant") ||
        ""
      )
        .trim()
        .toLowerCase();
      if (TENANT_SLUG_RE.test(explicitSlug)) {
        const company = await db.company.findUnique({
          where: { slug: explicitSlug },
          select: { id: true, status: true },
        });
        if (company && company.status === "Active") {
          companyId = company.id;
        }
      }
    }

    if (!companyId) {
      return NextResponse.json({ error: "Active workspace tenant not found." }, { status: 404 });
    }

    let rawJson: unknown = null;
    try {
      rawJson = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = parsePortalLeadPayload(rawJson);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const ipAddress = extractTrustedClientIp((name) => req.headers.get(name));
    const rate = await checkScopedRateLimit({
      scope: "portal_webhook_ingest",
      key: `${companyId}:${ipAddress}`,
      ipAddress,
      maxAttempts: 120,
      windowMinutes: 1,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Portal ingestion rate limit exceeded." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds || 60) } }
      );
    }

    const result = await ingestPortalLead({
      companyId,
      lead: parsed.data,
    });

    return NextResponse.json(
      { ok: true, leadId: result.leadId, deduplicated: result.deduplicated },
      { status: result.deduplicated ? 200 : 201 }
    );
  } catch (err) {
    console.error("[Portal Webhook] Ingestion failed:", err);
    return NextResponse.json({ error: "Failed to ingest portal lead." }, { status: 500 });
  }
}
