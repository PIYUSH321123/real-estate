import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import type { UserRole } from "../src/types/real-estate";
import {
  filterPropertiesByRole,
  hasPermission,
  maskPhoneNumber,
  shouldMaskPhone,
} from "../src/lib/auth/rbac";
import {
  ForbiddenError,
  requirePermission,
  scopeByOwnership,
} from "../src/lib/tenant-guard";
import { toPublicPropertyDTO } from "../src/lib/public-property-dto";
import { GET as propertiesGet } from "../src/app/api/properties/route";
import { GET as propertyBySlugGet } from "../src/app/api/properties/[slug]/route";
import { GET as publicPropertiesGet } from "../src/app/api/public/properties/route";
import { GET as crmBootstrapGet } from "../src/app/api/crm/bootstrap/route";
import { POST as siteVisitsPost } from "../src/app/api/site-visits/route";
import { POST as v1SiteVisitsPost } from "../src/app/v1/site-visits/route";
import { POST as v1DealsPost } from "../src/app/v1/deals/route";
import { POST as tasksPost } from "../src/app/api/tasks/route";
import { GET as dataBackupGet } from "../src/app/api/data-backup/route";
import { GET as teamReportsGet } from "../src/app/api/team-reports/route";
import { PATCH as commissionsPatch } from "../src/app/api/commissions/route";
import { GET as notificationsGet } from "../src/app/api/notifications/route";
import { POST as aiCallsPost } from "../src/app/v1/ai-calls/route";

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

function makeCtx(role: UserRole, userId = "user-1", companyId = "company-a") {
  return {
    companyId,
    companySlug: "company-a",
    userId,
    userName: "Agent One",
    userEmail: "agent@example.test",
    userRole: role,
  };
}

async function main() {
  // (b) Low-privilege RBAC guard checks -> 403 ForbiddenError
  await runCheck("requirePermission throws 403 for SALES_AGENT / CHANNEL_PARTNER on privileged actions", () => {
    const agentCtx = makeCtx("SALES_AGENT");
    assert.throws(() => requirePermission(agentCtx, "data_backup:export"), ForbiddenError);
    assert.throws(() => requirePermission(agentCtx, "commissions:manage"), ForbiddenError);
    assert.throws(() => requirePermission(agentCtx, "team_reports:manage"), ForbiddenError);
    assert.throws(() => requirePermission(agentCtx, "leads:reassign"), ForbiddenError);

    const partnerCtx = makeCtx("CHANNEL_PARTNER");
    assert.throws(() => requirePermission(partnerCtx, "properties:create"), ForbiddenError);
    assert.throws(() => requirePermission(partnerCtx, "ai_calls:evaluate"), ForbiddenError);

    const adminCtx = makeCtx("ADMIN");
    assert.doesNotThrow(() => requirePermission(adminCtx, "data_backup:export"));
    assert.doesNotThrow(() => requirePermission(adminCtx, "commissions:manage"));
    assert.doesNotThrow(() => requirePermission(adminCtx, "leads:reassign"));
  });

  // (b2) Ownership scoping helper checks
  await runCheck("scopeByOwnership restricts SALES_AGENT to own records and lets ADMIN see all", () => {
    const staffWhere = scopeByOwnership(
      makeCtx("SALES_AGENT", "staff-42"),
      { companyId: "company-a" },
      { viewAllPermissions: ["leads:view_all"], ownerIdField: "agentId", ownerNameField: "agentName" }
    ) as { AND?: Array<{ OR?: Array<Record<string, unknown>> }> };
    assert.ok(Array.isArray(staffWhere.AND), "SALES_AGENT query must include ownership AND filter");
    assert.ok(Array.isArray(staffWhere.AND?.[0]?.OR), "SALES_AGENT query AND clause must include OR ownership");

    const dealWhere = scopeByOwnership(
      makeCtx("SALES_AGENT", "staff-42"),
      { companyId: "company-a" },
      { viewAllPermissions: ["deals:view_all"], ownerIdField: undefined, ownerNameField: "agentName" }
    ) as { AND?: Array<{ OR?: Array<Record<string, unknown>> }> };
    const orClauses = dealWhere.AND?.[0]?.OR || [];
    assert.equal(orClauses.length, 1);
    assert.equal("assignedTherapistId" in orClauses[0], false);

    const adminWhere = scopeByOwnership(
      makeCtx("ADMIN", "admin-1"),
      { companyId: "company-a" },
      { viewAllPermissions: ["leads:view_all"], ownerIdField: "agentId", ownerNameField: "agentName" }
    ) as { AND?: unknown };
    assert.equal(adminWhere.AND, undefined);
  });

  // (c) Phone masking for restricted roles
  await runCheck("maskPhoneNumber + shouldMaskPhone mask numbers for CHANNEL_PARTNER / restricted SALES_AGENT", () => {
    assert.equal(hasPermission("SALES_AGENT", "phone:view_full"), false);
    assert.equal(hasPermission("ADMIN", "phone:view_full"), true);
    assert.equal(shouldMaskPhone("CHANNEL_PARTNER", true), true);
    assert.equal(shouldMaskPhone("SALES_AGENT", false), true);
    assert.equal(shouldMaskPhone("ADMIN", false), false);
    assert.equal(maskPhoneNumber("+919876543210"), "+91 98XXX XX210");
  });

  // (d) Unauthenticated GET /api/properties & whitelist public DTO checks
  await runCheck("Unauthenticated GET /api/properties and /api/properties/[slug] return 401", async () => {
    const resList = await propertiesGet();
    assert.equal(resList.status, 401);
    const listBody = await resList.json();
    assert.equal(listBody.properties, undefined);

    const resSlug = await propertyBySlugGet(
      new NextRequest("http://localhost:3000/api/properties/test-prop"),
      { params: Promise.resolve({ slug: "test-prop" }) }
    );
    assert.equal(resSlug.status, 401);
  });

  await runCheck("GET /api/public/properties returns 404 when companySlug / tenant host is missing", async () => {
    const res = await publicPropertiesGet(
      new NextRequest("http://localhost:3000/api/public/properties")
    );
    assert.equal(res.status, 404);
  });

  await runCheck("toPublicPropertyDTO strips unitNumber, floor, coBrokeSplit, isShared, tower", () => {
    const dto = toPublicPropertyDTO({
      id: "prop-1",
      slug: "skyline-res",
      title: "Skyline Residences",
      locality: "Bandra West",
      city: "Mumbai",
      bhk: "3 BHK",
      carpetAreaSqft: 1450,
      pricePaise: BigInt(450000000),
      priceDisplay: "₹4.5 Cr",
      status: "Ready",
      type: "Apartment",
      builder: "Apex Builders",
      possessionDate: "2026-12",
      imageUrl: null,
      reraId: "P51800001234",
      amenities: ["Pool"],
      description: "Public summary",
      facing: "East",
      furnishing: "Semi-Furnished",
      company: { name: "Apex Realty", reraId: "P51800001234" },
    }) as Record<string, unknown>;

    assert.equal("unitNumber" in dto, false);
    assert.equal("floor" in dto, false);
    assert.equal("tower" in dto, false);
    assert.equal("coBrokeSplit" in dto, false);
    assert.equal("isShared" in dto, false);
    assert.equal("pricePaise" in dto, false);
    assert.equal(dto.title, "Skyline Residences");
  });

  await runCheck("filterPropertiesByRole hides private listings from CHANNEL_PARTNER", () => {
    const sample = [
      { isShared: true },
      { isShared: false },
    ];
    assert.equal(filterPropertiesByRole(sample, "CHANNEL_PARTNER").length, 1);
    assert.equal(filterPropertiesByRole(sample, "ADMIN").length, 2);
  });

  // Unauthenticated route handler coverage across all hardened endpoints
  await runCheck("Hardened routes return 401 when unauthenticated", async () => {
    assert.equal(
      (await crmBootstrapGet(new NextRequest("http://localhost:3000/api/crm/bootstrap"))).status,
      401
    );
    assert.equal(
      (await siteVisitsPost(new NextRequest("http://localhost:3000/api/site-visits", { method: "POST", body: "{}" }))).status,
      401
    );
    assert.equal(
      (await v1SiteVisitsPost(new NextRequest("http://localhost:3000/v1/site-visits", { method: "POST", body: "{}" }))).status,
      401
    );
    assert.equal(
      (await v1DealsPost(new NextRequest("http://localhost:3000/v1/deals", { method: "POST", body: "{}" }))).status,
      401
    );
    assert.equal(
      (await tasksPost(new NextRequest("http://localhost:3000/api/tasks", { method: "POST", body: "{}" }))).status,
      401
    );
    assert.equal(
      (await dataBackupGet(new Request("http://localhost:3000/api/data-backup"))).status,
      401
    );
    assert.equal((await teamReportsGet()).status, 401);
    assert.equal(
      (await commissionsPatch(new NextRequest("http://localhost:3000/api/commissions", { method: "PATCH", body: "{}" }))).status,
      401
    );
    assert.equal(
      (await notificationsGet(new NextRequest("http://localhost:3000/api/notifications"))).status,
      401
    );
    assert.equal(
      (await aiCallsPost(new NextRequest("http://localhost:3000/v1/ai-calls", { method: "POST", body: "{}" }))).status,
      401
    );
  });

  // Optional live HTTP suite when TENANT_A_COOKIE + TENANT_B_LEAD_ID + STAFF_COOKIE are supplied
  const tenantACookie = process.env.TENANT_A_COOKIE;
  const tenantBLeadId = process.env.TENANT_B_LEAD_ID;
  const tenantBPropertyId = process.env.TENANT_B_PROPERTY_ID;
  const staffCookie = process.env.STAFF_COOKIE;

  if (tenantACookie && tenantBLeadId && tenantBPropertyId) {
    // (a) Tenant A using Tenant B IDs -> 404
    await runCheck("Live (a): Tenant A using Tenant B leadId/propertyId gets 404 on site-visits, deals, tasks", async () => {
      const r1 = await fetch(`${BASE_URL}/api/site-visits`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: tenantACookie },
        body: JSON.stringify({ leadId: tenantBLeadId, propertyId: tenantBPropertyId }),
      });
      assert.equal(r1.status, 404);

      const r2 = await fetch(`${BASE_URL}/v1/deals`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: tenantACookie },
        body: JSON.stringify({
          leadId: tenantBLeadId,
          propertyTitle: "Cross Tenant Tower",
          dealValueRupees: 1000000,
        }),
      });
      assert.equal(r2.status, 404);

      const r3 = await fetch(`${BASE_URL}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: tenantACookie },
        body: JSON.stringify({ leadId: tenantBLeadId, task: "Follow up" }),
      });
      assert.equal(r3.status, 404);
    });

    // (e) overrideIstHour rejected by strict schema in POST /v1/ai-calls
    await runCheck("Live (e): overrideIstHour in POST /v1/ai-calls body is rejected (400)", async () => {
      const r = await fetch(`${BASE_URL}/v1/ai-calls`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: tenantACookie },
        body: JSON.stringify({
          phone: "+919876543210",
          overrideIstHour: 14,
        }),
      });
      assert.equal(r.status, 400);
    });
  } else {
    console.log("INFO | Skipping live cross-tenant HTTP checks (set TENANT_A_COOKIE, TENANT_B_LEAD_ID, TENANT_B_PROPERTY_ID to run)");
  }

  if (staffCookie) {
    await runCheck("Live (b/c): STAFF gets 403 on data-backup & masked phones on /api/crm/bootstrap", async () => {
      const backupRes = await fetch(`${BASE_URL}/api/data-backup`, {
        headers: { Cookie: staffCookie },
      });
      assert.equal(backupRes.status, 403);

      const bootRes = await fetch(`${BASE_URL}/api/crm/bootstrap`, {
        headers: { Cookie: staffCookie },
      });
      assert.equal(bootRes.status, 200);
      const bootJson = await bootRes.json();
      assert.deepEqual(bootJson.auditLogs, []);
      if (Array.isArray(bootJson.leads) && bootJson.leads.length > 0) {
        assert.match(String(bootJson.leads[0].mobile), /XXX|\*/);
      }
    });
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
