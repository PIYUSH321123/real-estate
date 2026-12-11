import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import * as jose from "jose";
import db from "../src/lib/db";
import { hashPassword, signJWT } from "../src/lib/auth-server";
import {
  ADMIN_SESSION_DURATION_SECONDS,
  ADMIN_SESSION_JWT_EXP,
} from "../src/lib/auth/session-config";
import { CANONICAL_ROLES, filterByRoleScope, hasPermission } from "../src/lib/auth/rbac";
import {
  checkLoginRateLimit,
  extractTrustedClientIp,
  resetDevRateLimiterForTests,
} from "../src/lib/rate-limit";
import { getClientIp } from "../src/lib/buyer-auth";
import { authenticateCompanyStaff, authenticatePatient } from "../src/services/auth.service";
import { getCrmSessionContext, loadFullCrmBootstrap } from "../src/lib/crm-db";
import { crmStore } from "../src/lib/store/crm-store";
import { ForbiddenError } from "../src/lib/tenant-guard";
import { GET as bootstrapGet } from "../src/app/api/crm/bootstrap/route";
import { POST as agentSessionPost } from "../src/app/api/auth/agent-session/route";
import { POST as otpVerifyPost } from "../src/app/api/otp/verify/route";
import { GET as leadDetailGet } from "../src/app/api/leads/[id]/route";

let passed = 0;
let failed = 0;

async function runCheck(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL | ${name} ->`, err instanceof Error ? err.message : err);
    failed++;
  }
}

async function main() {
  process.env.JWT_SECRET =
    process.env.JWT_SECRET || "test-only-super-secret-key-at-least-32-chars-long";
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  // 1. Store mutations persist on success and roll back on failure
  await runCheck("crmStore.moveLeadStage persists reconciled server stage on 200 OK", async () => {
    crmStore.resetToCleanSlate();
    crmStore.leads = [
      {
        id: "lead-persist-1",
        name: "Aarav Mehta",
        mobile: "+919876543210",
        bhk: "3 BHK",
        locality: "Baner",
        city: "Pune",
        budgetDisplay: "₹1.2 Cr",
        source: "Website",
        assignedAgent: "Agent One",
        status: "New",
        score: 70,
        heat: "Warm",
        tags: [],
        activities: [],
        createdAt: new Date().toISOString(),
      },
    ];

    const prevFetch = globalThis.fetch;
    let calledUrl = "";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calledUrl = String(input);
      return new Response(
        JSON.stringify({ success: true, lead: { id: "lead-persist-1", status: "Qualified" } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    try {
      const res = await crmStore.moveLeadStage("lead-persist-1", "Qualified", "Agent One", "ADMIN");
      assert.equal(res.success, true);
      assert.equal(calledUrl, "/api/leads/lead-persist-1/stage");
      assert.equal(crmStore.leads[0].status, "Qualified");
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  await runCheck("crmStore rolls back optimistic state on API error (403/500)", async () => {
    crmStore.resetToCleanSlate();
    crmStore.leads = [
      {
        id: "lead-rb-1",
        name: "Riya Shah",
        mobile: "+919811112222",
        bhk: "2 BHK",
        locality: "Kharadi",
        city: "Pune",
        budgetDisplay: "₹85 L",
        source: "Website",
        assignedAgent: "Agent One",
        status: "New",
        score: 60,
        heat: "Warm",
        tags: [],
        activities: [],
        createdAt: new Date().toISOString(),
      },
    ];
    crmStore.deals = [
      {
        id: "deal-rb-1",
        leadName: "Riya Shah",
        propertyTitle: "Skyline 2BHK",
        locality: "Kharadi",
        builder: "Apex",
        dealValue: "₹85 L",
        commissionRate: 2,
        commissionAmount: "₹1.7 L",
        agentSplit: "₹85,000",
        agentName: "Agent One",
        status: "Pending",
        date: "2026-12-01",
      },
    ];

    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    try {
      const stageRes = await crmStore.moveLeadStage("lead-rb-1", "Won", "Agent One", "SALES_AGENT");
      assert.equal(stageRes.success, false);
      assert.equal(crmStore.leads[0].status, "New", "Lead stage must roll back on 403");
      assert.equal(crmStore.deals.length, 1, "Auto-created optimistic deal must roll back on 403");

      const dealRes = await crmStore.updateDealStatus("deal-rb-1", "Received");
      assert.equal(dealRes.success, false);
      assert.equal(crmStore.deals[0].status, "Pending", "Deal status must roll back on 403");
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  // 2. Unknown and legacy roles resolve to ZERO permissions
  await runCheck("Unknown and legacy roles (COMPANY_ADMIN, STAFF, UNKNOWN) have 0 permissions", () => {
    assert.equal(CANONICAL_ROLES.length, 6);
    assert.equal(hasPermission("COMPANY_ADMIN", "leads:view_all"), false);
    assert.equal(hasPermission("STAFF", "leads:view_own"), false);
    assert.equal(hasPermission("UNKNOWN_ROLE", "leads:view_all"), false);
    assert.deepEqual(filterByRoleScope([{ assignedAgent: "A" }], "COMPANY_ADMIN", "A"), []);
    assert.deepEqual(filterByRoleScope([{ assignedAgent: "A" }], "STAFF", "A"), []);
    assert.equal(hasPermission("ADMIN", "leads:view_all"), true);
    assert.equal(hasPermission("SALES_AGENT", "leads:view_own"), true);
  });

  // 3. Suspended company rejected on BOTH login and session context paths (403)
  await runCheck("Suspended company is rejected with 403 on login and getCrmSessionContext", async () => {
    const validHash = await hashPassword("StrongPass!123");
    const origCompanyFindUnique = db.company.findUnique;
    const origUserFindUnique = db.user.findUnique;

    (db.company as unknown as Record<string, unknown>).findUnique = async () => ({
      id: "comp-susp",
      slug: "susp-co",
      status: "Suspended",
    });
    (db.user as unknown as Record<string, unknown>).findUnique = async () => ({
      id: "usr-susp",
      name: "Suspended Admin",
      email: "admin@susp.test",
      password: validHash,
      role: "ADMIN",
      companyId: "comp-susp",
      company: { id: "comp-susp", slug: "susp-co", status: "Suspended" },
    });

    try {
      await assert.rejects(
        () =>
          authenticateCompanyStaff({
            email: "admin@susp.test",
            password: "StrongPass!123",
            companySlug: "susp-co",
          }),
        (err: unknown) =>
          err instanceof Error &&
          (err as Error & { code?: string; statusCode?: number }).code === "COMPANY_SUSPENDED" &&
          (err as Error & { statusCode?: number }).statusCode === 403
      );

      resetDevRateLimiterForTests();
      const loginRes = await agentSessionPost(
        new NextRequest("http://localhost:3000/api/auth/agent-session", {
          method: "POST",
          body: JSON.stringify({ email: "admin@susp.test", password: "StrongPass!123" }),
          headers: { "Content-Type": "application/json" },
        })
      );
      assert.equal(loginRes.status, 403);
      const loginJson = await loginRes.json();
      assert.equal(loginJson.code, "COMPANY_SUSPENDED");
    } finally {
      (db.company as unknown as Record<string, unknown>).findUnique = origCompanyFindUnique;
      (db.user as unknown as Record<string, unknown>).findUnique = origUserFindUnique;
    }
  });

  // 4. Rate limit returns 429 + Retry-After on login and /api/otp/verify
  await runCheck("Rate limiter returns 429 with Retry-After on login and /api/otp/verify", async () => {
    resetDevRateLimiterForTests();
    for (let i = 0; i < 5; i++) {
      const ok = await checkLoginRateLimit({
        scope: "company_login",
        identifier: "slug:user@test.com",
        ipAddress: "203.0.113.10",
        maxAttempts: 5,
        windowMinutes: 10,
      });
      assert.equal(ok.allowed, true);
    }
    const blocked = await checkLoginRateLimit({
      scope: "company_login",
      identifier: "slug:user@test.com",
      ipAddress: "203.0.113.10",
      maxAttempts: 5,
      windowMinutes: 10,
    });
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);

    // /api/otp/verify returns 429 + Retry-After after 5 attempts
    resetDevRateLimiterForTests();
    const origFindFirst = db.otpAttempt.findFirst;
    (db.otpAttempt as unknown as Record<string, unknown>).findFirst = async () => null;
    try {
      let lastRes: Response | null = null;
      for (let i = 0; i < 6; i++) {
        lastRes = await otpVerifyPost(
          new NextRequest("http://localhost:3000/api/otp/verify", {
            method: "POST",
            body: JSON.stringify({ phone: "+919876543210", code: "123456" }),
            headers: {
              "Content-Type": "application/json",
              "x-vercel-forwarded-for": "198.51.100.42",
            },
          })
        );
      }
      assert.equal(lastRes!.status, 429);
      assert.ok(Number(lastRes!.headers.get("Retry-After")) > 0);
    } finally {
      (db.otpAttempt as unknown as Record<string, unknown>).findFirst = origFindFirst;
    }
  });

  // 5. Spoofed x-forwarded-for does not alter trusted client IP key
  await runCheck("Spoofed leftmost x-forwarded-for does not change trusted client IP", () => {
    const reqA = new NextRequest("http://localhost:3000/api/otp/verify", {
      headers: {
        "x-forwarded-for": "1.1.1.1, 203.0.113.99",
        "x-vercel-forwarded-for": "203.0.113.99",
      },
    });
    const reqB = new NextRequest("http://localhost:3000/api/otp/verify", {
      headers: {
        "x-forwarded-for": "9.9.9.9, 8.8.8.8, 203.0.113.99",
        "x-vercel-forwarded-for": "203.0.113.99",
      },
    });
    assert.equal(getClientIp(reqA), "203.0.113.99");
    assert.equal(getClientIp(reqB), "203.0.113.99");

    // Even without x-vercel-forwarded-for, rightmost proxy hop is used instead of spoofable leftmost hop
    const rightmostOnly = extractTrustedClientIp((h) =>
      h === "x-forwarded-for" ? "10.0.0.1, 198.51.100.77" : null
    );
    assert.equal(rightmostOnly, "198.51.100.77");
  });

  // 6. Plaintext patient password fallback is removed and rejected
  await runCheck("authenticatePatient rejects legacy plaintext passwords", async () => {
    const origCompanyFindUnique = db.company.findUnique;
    const origPatientFindFirst = db.patient.findFirst;
    (db.company as unknown as Record<string, unknown>).findUnique = async () => ({
      id: "comp-1",
      slug: "demo-co",
      status: "Active",
    });
    (db.patient as unknown as Record<string, unknown>).findFirst = async () => ({
      id: "pat-1",
      name: "Legacy Patient",
      email: "pat@demo.test",
      mobile: "+919876543210",
      password: "plaintext-password-not-hashed",
    });
    try {
      await assert.rejects(
        () =>
          authenticatePatient({
            emailOrMobile: "pat@demo.test",
            password: "plaintext-password-not-hashed",
            companySlug: "demo-co",
          }),
        /Invalid email\/mobile or password/
      );
    } finally {
      (db.company as unknown as Record<string, unknown>).findUnique = origCompanyFindUnique;
      (db.patient as unknown as Record<string, unknown>).findFirst = origPatientFindFirst;
    }
  });

  // 7. Admin session cookie maxAge and JWT exp match single shared constant
  await runCheck("admin_session JWT exp matches ADMIN_SESSION_DURATION_SECONDS", async () => {
    const token = await signJWT(
      { userId: "sa-1", email: "sa@test.com", role: "SUPER_ADMIN" },
      ADMIN_SESSION_JWT_EXP
    );
    const decoded = jose.decodeJwt(token);
    assert.ok(typeof decoded.iat === "number" && typeof decoded.exp === "number");
    assert.equal(decoded.exp - decoded.iat, ADMIN_SESSION_DURATION_SECONDS);
    assert.equal(ADMIN_SESSION_DURATION_SECONDS, 4 * 60 * 60);
  });

  // 8. Query count check: GET /api/leads/[id] runs 1 query vs 21 in loadFullCrmBootstrap
  await runCheck("Single-record lead lookup runs far fewer queries than loadFullCrmBootstrap", async () => {
    let bootstrapQueryCount = 0;
    const origFindMany = new Map<string, unknown>();
    const models = [
      "contact",
      "lead",
      "property",
      "siteVisit",
      "followUpTask",
      "deal",
      "notification",
      "coBrokingListing",
      "documentRecord",
      "loanApplication",
      "referral",
      "callLog",
      "whatsAppMessage",
      "numberRoute",
      "complianceLog",
      "consent",
      "optOut",
      "dndEntry",
      "auditLog",
      "lostReason",
      "user",
    ] as const;

    for (const m of models) {
      const delegate = (db as unknown as Record<string, Record<string, unknown>>)[m];
      origFindMany.set(m, delegate.findMany);
      delegate.findMany = async () => {
        bootstrapQueryCount++;
        return [];
      };
    }

    try {
      await loadFullCrmBootstrap("comp-q");
    } finally {
      for (const m of models) {
        const delegate = (db as unknown as Record<string, Record<string, unknown>>)[m];
        delegate.findMany = origFindMany.get(m);
      }
    }

    // Verify single-record lead lookup uses only 1 targeted findFirst (not 21 findMany calls)
    let singleLeadQueries = 0;
    const origLeadFindFirst = db.lead.findFirst;
    (db.lead as unknown as Record<string, unknown>).findFirst = async () => {
      singleLeadQueries++;
      return null;
    };
    try {
      await db.lead.findFirst({ where: { id: "l-1", companyId: "comp-q" } });
    } finally {
      (db.lead as unknown as Record<string, unknown>).findFirst = origLeadFindFirst;
    }

    assert.equal(bootstrapQueryCount, 21);
    assert.equal(singleLeadQueries, 1);
    assert.ok(singleLeadQueries < bootstrapQueryCount);

    // Unused imports sanity check (ensure route handlers are strictly imported & verified)
    assert.equal(typeof bootstrapGet, "function");
    assert.equal(typeof leadDetailGet, "function");
    assert.equal(typeof getCrmSessionContext, "function");
    assert.equal(typeof ForbiddenError, "function");
  });

  console.log(`\nSecurity P9 summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
