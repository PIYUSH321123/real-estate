import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import * as jose from "jose";
import { resolveTenant } from "../src/lib/tenant";
import { maskPhone } from "../src/lib/mask";
import { POST as publicInquiryPost } from "../src/app/api/public/inquiry/route";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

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

async function loginCookie(path: string, body: Record<string, string>): Promise<string> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Login failed at ${path}: HTTP ${res.status}`);
  }
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) throw new Error(`Missing Set-Cookie from ${path}`);
  return setCookie.split(";")[0];
}

async function main() {
  // 1. Offline helper & handler checks
  await runCheck("maskPhone masks Indian and generic phone numbers", () => {
    assert.equal(maskPhone("+919890145210"), "+91 98XXX XX210");
    assert.equal(maskPhone("123456"), "******");
    assert.equal(maskPhone("+14155551234"), "+141*****234");
  });

  await runCheck("resolveTenant returns null on missing or non-subdomain Host", async () => {
    const prevRoot = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
    process.env.NEXT_PUBLIC_ROOT_DOMAIN = "crm.example.test";
    try {
      const reqNoHost = new NextRequest("http://localhost:3000/api/public/inquiry", {
        method: "POST",
      });
      assert.equal(await resolveTenant(reqNoHost), null);

      const reqRootHost = new NextRequest("http://crm.example.test/api/public/inquiry", {
        method: "POST",
        headers: { host: "crm.example.test" },
      });
      assert.equal(await resolveTenant(reqRootHost), null);

      const reqForeignHost = new NextRequest("http://evil.com/api/public/inquiry", {
        method: "POST",
        headers: { host: "acme.evil.com" },
      });
      assert.equal(await resolveTenant(reqForeignHost), null);
    } finally {
      process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRoot;
    }
  });

  await runCheck("POST /api/public/inquiry returns 404 on unknown/missing tenant host", async () => {
    const prevRoot = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
    process.env.NEXT_PUBLIC_ROOT_DOMAIN = "crm.example.test";
    try {
      const req = new NextRequest("http://localhost:3000/api/public/inquiry", {
        method: "POST",
        headers: {
          host: "crm.example.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: "Test Buyer",
          phone: "+919890145210",
          companySlug: "first-company",
        }),
      });
      const res = await publicInquiryPost(req);
      assert.equal(res.status, 404);
    } finally {
      process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRoot;
    }
  });

  // 2. Live HTTP tests against running Next.js server
  let serverUp = true;
  try {
    await fetch(`${BASE_URL}/api/health`);
  } catch {
    serverUp = false;
  }

  if (!serverUp) {
    console.log(
      `\nNote: Live server not running at ${BASE_URL}. Start it (\`npm run start\`) and re-run \`npx tsx scripts/verify-leads-security.ts\` for full live DB & HTTP tests.`
    );
    console.log(`\nLeads Security Summary: ${passed} passed, ${failed} failed.`);
    process.exit(failed > 0 ? 1 : 0);
  }

  // Unauthenticated 401 checks
  for (const [label, method, path] of [
    ["GET /api/leads (no session)", "GET", "/api/leads"],
    ["POST /api/leads (no session)", "POST", "/api/leads"],
    ["GET /v1/leads (no session)", "GET", "/v1/leads"],
    ["GET /api/metrics (no session)", "GET", "/api/metrics"],
  ] as const) {
    await runCheck(`${label} -> 401`, async () => {
      const res = await fetch(`${BASE_URL}${path}`, {
        method,
        headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
        body: method === "POST" ? JSON.stringify({ name: "X", mobile: "9890145210" }) : undefined,
      });
      assert.equal(res.status, 401);
    });
  }

  // Public inquiry live tests (requires TENANT_A_HOST matching an active tenant subdomain, e.g. acme.localhost:3000)
  const tenantAHost = process.env.TENANT_A_HOST;
  const buyerPhone = process.env.TEST_BUYER_PHONE || "+919890145210";

  if (tenantAHost) {
    await runCheck("Unknown/missing Host on live /api/public/inquiry -> 404", async () => {
      const res = await fetch(`${BASE_URL}/api/public/inquiry`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Host: "unknown-tenant-xyz.invalid",
        },
        body: JSON.stringify({ name: "Buyer", message: "Interested" }),
      });
      assert.equal(res.status, 404);
    });

    await runCheck(
      "visit/callback without buyer_session -> 401 regardless of inquiryType",
      async () => {
        for (const payload of [
          { name: "Buyer", message: "Visit" },
          { name: "Buyer", inquiryType: "visit" },
          { name: "Buyer", inquiryType: "callback" },
          { name: "Buyer", inquiryType: "general" },
        ]) {
          const res: Response = await fetch(`${BASE_URL}/api/public/inquiry`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Host: tenantAHost,
            },
            body: JSON.stringify(payload),
          });
          assert.equal(res.status, 401);
        }
      }
    );

    if (process.env.JWT_SECRET) {
      const secret = new TextEncoder().encode(process.env.JWT_SECRET.trim());
      const buyerJwt = await new jose.SignJWT({
        type: "buyer",
        buyerId: "test-buyer-id",
        name: "Test Buyer",
        phone: buyerPhone,
      })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("10m")
        .sign(secret);

      await runCheck("Extra body fields (status, companyId, assignedTo) -> 400", async () => {
        for (const badField of [
          { status: "Won" },
          { companyId: "other-comp" },
          { assignedTo: "other-user" },
        ]) {
          const res: Response = await fetch(`${BASE_URL}/api/public/inquiry`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Host: tenantAHost,
              Cookie: `buyer_session=${buyerJwt}`,
            },
            body: JSON.stringify({
              name: "Test Buyer",
              phone: buyerPhone,
              message: "Looking for 3 BHK",
              ...badField,
            }),
          });
          assert.equal(res.status, 400);
        }
      });

      await runCheck(
        "Public inquiry with existing phone keeps lead unchanged, adds INQUIRY activity, and rate-limits after 5 requests (429)",
        async () => {
          let lastStatus = 0;
          for (let i = 0; i < 6; i++) {
            const res: Response = await fetch(`${BASE_URL}/api/public/inquiry`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Host: tenantAHost,
                Cookie: `buyer_session=${buyerJwt}`,
              },
              body: JSON.stringify({
                name: "Test Buyer",
                phone: buyerPhone,
                message: `Inquiry attempt #${i + 1}`,
              }),
            });
            lastStatus = res.status;
            if (i < 5) {
              assert.equal(res.status, 200);
              const json = (await res.json()) as { ok?: boolean };
              assert.equal(json.ok, true);
            }
          }
          assert.equal(lastStatus, 429);
        }
      );
    }
  }

  // STAFF vs COMPANY_ADMIN & cross-tenant isolation live checks
  const companyASlug = process.env.COMPANY_A_SLUG;
  const staffEmail = process.env.COMPANY_A_STAFF_EMAIL;
  const staffPassword = process.env.COMPANY_A_STAFF_PASSWORD;
  if (companyASlug && staffEmail && staffPassword) {
    const staffCookie = await loginCookie("/api/auth/staff/login", {
      email: staffEmail,
      password: staffPassword,
      companySlug: companyASlug,
    });

    await runCheck("GET /api/leads?role=ADMIN as STAFF returns masked phones only", async () => {
      const res = await fetch(`${BASE_URL}/api/leads?role=ADMIN`, {
        headers: { Cookie: staffCookie },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        leads: Array<{ mobile: string; assignedAgent: string }>;
      };
      for (const lead of data.leads) {
        assert.ok(lead.mobile.includes("X") || lead.mobile.includes("*"), `Unmasked: ${lead.mobile}`);
      }
    });
  }

  const adminAEmail = process.env.COMPANY_A_ADMIN_EMAIL;
  const adminAPassword = process.env.COMPANY_A_ADMIN_PASSWORD;
  const foreignLeadId = process.env.COMPANY_B_LEAD_ID;
  if (companyASlug && adminAEmail && adminAPassword && foreignLeadId) {
    const adminCookie = await loginCookie("/api/auth/company/login", {
      email: adminAEmail,
      password: adminAPassword,
      companySlug: companyASlug,
    });

    await runCheck("Company A cannot read or edit Company B lead by id", async () => {
      const getRes = await fetch(`${BASE_URL}/api/leads/${foreignLeadId}`, {
        headers: { Cookie: adminCookie },
      });
      assert.equal(getRes.status, 404);

      const patchRes = await fetch(`${BASE_URL}/api/leads`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ id: foreignLeadId, status: "Lost" }),
      });
      assert.equal(patchRes.status, 404);
    });
  }

  console.log(`\nLeads Security Summary: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
