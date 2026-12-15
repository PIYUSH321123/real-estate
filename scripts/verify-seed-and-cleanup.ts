import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "../src/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { runBaselineSeed } from "../prisma/seed";
import { verifyBaselineLookups } from "./verify-baseline-lookups";
import {
  cleanupDemoData,
  CleanupRefusalError,
  DEMO_COMPANY_SLUG,
  extractDbHost,
} from "./cleanup-demo-data";

/**
 * Integration tests for baseline seed idempotency, subscriber protection,
 * lookup verification, and strict demo cleanup refusal/execution guarantees.
 *
 * SAFETY: Strictly refuses to run against non-local databases!
 */
async function main() {
  const connectionString = process.env.VERIFY_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("VERIFY_DATABASE_URL (pointing to throwaway local Postgres) is required.");
  }

  const host = extractDbHost(connectionString);
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(
      `SAFETY ABORT: verify-seed-and-cleanup.ts only runs against localhost/127.0.0.1 throwaway databases (got "${host}").`
    );
  }

  const pool = new pg.Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    console.log(`[test] Running seed & cleanup verification against local throwaway DB (${host})...`);

    // 1. Verify fresh creation + idempotent re-run on LostReason & SubscriptionPlan
    await prisma.lostReason.deleteMany({ where: { code: "BUDGET" } });
    const seedRun1 = await runBaselineSeed(prisma);
    assert.ok(seedRun1.lostReasons.created >= 1, "Seed must restore missing LostReason rows");
    assert.equal(
      seedRun1.lostReasons.created + seedRun1.lostReasons.unchanged,
      6,
      "All 6 LostReasons must exist after seed"
    );
    assert.equal(
      seedRun1.subscriptionPlans.created + seedRun1.subscriptionPlans.updated + seedRun1.subscriptionPlans.unchanged,
      4,
      "All 4 SubscriptionPlans must exist after seed"
    );

    const beforeSecondSeedReasons = await prisma.lostReason.findMany({
      orderBy: { code: "asc" },
      select: { id: true, code: true, label: true, displayOrder: true, isActive: true },
    });
    const beforeSecondSeedPlans = await prisma.subscriptionPlan.findMany({
      orderBy: { name: "asc" },
      select: { name: true, updatedAt: true },
    });

    // 2. Seed run #2 (strictly idempotent: 0 writes, timestamps unchanged)
    const seedRun2 = await runBaselineSeed(prisma);
    assert.equal(seedRun2.lostReasons.created, 0);
    assert.equal(seedRun2.lostReasons.updated, 0);
    assert.equal(seedRun2.lostReasons.unchanged, 6);
    assert.equal(seedRun2.subscriptionPlans.created, 0);
    assert.equal(seedRun2.subscriptionPlans.updated, 0);
    assert.equal(seedRun2.subscriptionPlans.unchanged, 4);

    const afterSecondSeedReasons = await prisma.lostReason.findMany({
      orderBy: { code: "asc" },
      select: { id: true, code: true, label: true, displayOrder: true, isActive: true },
    });
    const afterSecondSeedPlans = await prisma.subscriptionPlan.findMany({
      orderBy: { name: "asc" },
      select: { name: true, updatedAt: true },
    });
    assert.deepEqual(afterSecondSeedReasons, beforeSecondSeedReasons);
    assert.deepEqual(afterSecondSeedPlans, beforeSecondSeedPlans);
    console.log("[test] PASS: Baseline seed idempotency verified (second run changed 0 rows).");

    // 3. Verify lookups helper
    const lookupOk = await verifyBaselineLookups(prisma);
    assert.equal(lookupOk.ok, true);
    assert.deepEqual(lookupOk.missingLostReasons, []);
    assert.deepEqual(lookupOk.missingPlans, []);
    console.log("[test] PASS: verifyBaselineLookups reports all lookups present.");

    // 4. Protect existing subscribed plan from in-place price mutation
    const basicPlan = await prisma.subscriptionPlan.findUniqueOrThrow({
      where: { name: "Basic" },
    });
    await prisma.subscriptionPlan.update({
      where: { id: basicPlan.id },
      data: { price: 9999 },
    });
    const realCompany = await prisma.company.create({
      data: {
        name: "Real Customer Realty",
        slug: "real-customer-realty",
        email: "ops@realcustomer.example",
        status: "Active",
        subscriptionPlanId: basicPlan.id,
      },
    });
    const realUser = await prisma.user.create({
      data: {
        companyId: realCompany.id,
        name: "Real Admin",
        email: "admin@realcustomer.example",
        password: "$2a$10$dummyhashfortestingonlyxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        role: "ADMIN",
      },
    });

    const seedRunWithSubscriber = await runBaselineSeed(prisma);
    assert.ok(
      seedRunWithSubscriber.subscriptionPlans.preservedSubscribed.some((msg) =>
        msg.startsWith("Basic")
      ),
      "Should report preserving subscribed Basic plan price"
    );
    const basicAfter = await prisma.subscriptionPlan.findUniqueOrThrow({
      where: { id: basicPlan.id },
    });
    assert.equal(basicAfter.price, 9999, "Grandfathered price for subscribed plan must stay 9999");
    console.log("[test] PASS: Subscribed plan price protection verified.");

    // 5. Cleanup refusal when a @demo.local user belongs to another company
    const rogueDemoUser = await prisma.user.create({
      data: {
        companyId: realCompany.id,
        name: "Misplaced Demo User",
        email: "oops@demo.local",
        password: "$2a$10$dummyhashfortestingonlyxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        role: "SALES_AGENT",
      },
    });
    await assert.rejects(
      () => cleanupDemoData(prisma, { execute: false }),
      CleanupRefusalError,
      "Cleanup must refuse when a @demo.local user exists without gharsetu-demo company"
    );

    // Also verify refusal when gharsetu-demo exists alongside a @demo.local user in a DIFFERENT company
    const tempDemoCompany = await prisma.company.create({
      data: {
        name: "Gharsetu Demo Realty",
        slug: DEMO_COMPANY_SLUG,
        status: "Active",
      },
    });
    await assert.rejects(
      () => cleanupDemoData(prisma, { execute: false }),
      CleanupRefusalError,
      "Cleanup must refuse when a @demo.local user belongs to a company other than gharsetu-demo"
    );
    await prisma.user.delete({ where: { id: rogueDemoUser.id } });
    await prisma.company.delete({ where: { id: tempDemoCompany.id } });
    console.log("[test] PASS: Cleanup ambiguous-match refusals verified.");

    // 6. Test host confirmation refusal
    const demoCompanyForHostTest = await prisma.company.create({
      data: {
        name: "Gharsetu Demo Temp",
        slug: DEMO_COMPANY_SLUG,
        status: "Active",
      },
    });
    await assert.rejects(
      () =>
        cleanupDemoData(prisma, {
          execute: true,
          expectedHost: host,
          confirmHost: "wrong-host.example.com",
        }),
      CleanupRefusalError,
      "Cleanup must refuse on host mismatch"
    );
    assert.ok(
      await prisma.company.findUnique({ where: { id: demoCompanyForHostTest.id } }),
      "Host mismatch must not delete demo company"
    );
    await prisma.company.delete({ where: { id: demoCompanyForHostTest.id } });
    console.log("[test] PASS: Cleanup host-confirmation refusal verified.");

    // 7. Verify non-demo real tenant is completely untouched so far, then clean up test fixture
    assert.ok(await prisma.company.findUnique({ where: { id: realCompany.id } }));
    assert.ok(await prisma.user.findUnique({ where: { id: realUser.id } }));
    await prisma.user.delete({ where: { id: realUser.id } });
    await prisma.company.delete({ where: { id: realCompany.id } });
    await runBaselineSeed(prisma);
    console.log("[test] PASS: Real tenant data remained completely untouched.");

    // 8. Verify legacy role SQL check + migration transaction + zero-ADMIN rollback guard
    const checkSql = fs.readFileSync(
      path.join(process.cwd(), "prisma/sql/check_legacy_roles.sql"),
      "utf8"
    );
    const migrateSql = fs.readFileSync(
      path.join(process.cwd(), "prisma/sql/migrate_legacy_roles.sql"),
      "utf8"
    );

    await pool.query(
      `INSERT INTO "Company" (id, name, slug, "updatedAt") VALUES ('c-leg-test', 'Legacy Test Co', 'legacy-test-co', NOW())`
    );
    await pool.query(
      `INSERT INTO "User" (id, "companyId", name, email, password, role, "updatedAt") VALUES
        ('u-leg-admin', 'c-leg-test', 'Legacy Admin', 'la@legacy.test', 'hash', 'COMPANY_ADMIN', NOW()),
        ('u-leg-staff', 'c-leg-test', 'Legacy Staff', 'ls@legacy.test', 'hash', 'STAFF', NOW())`
    );

    const checkBefore = (await pool.query(checkSql)) as unknown as pg.QueryResult[];
    const legacyCountsBefore = checkBefore[1]?.rows?.[0];
    assert.equal(Number(legacyCountsBefore?.company_admin_count), 1);
    assert.equal(Number(legacyCountsBefore?.staff_count), 1);
    assert.equal(Number(legacyCountsBefore?.total_legacy_count), 2);

    await pool.query(migrateSql);
    // Run a second time to verify SQL idempotency
    await pool.query(migrateSql);

    const checkAfter = (await pool.query(checkSql)) as unknown as pg.QueryResult[];
    const legacyCountsAfter = checkAfter[1]?.rows?.[0];
    assert.equal(Number(legacyCountsAfter?.total_legacy_count), 0);

    // Ensure transaction rolls back if a company with users would be left with zero ADMINs
    await pool.query(`UPDATE "User" SET role = 'SALES_AGENT' WHERE id = 'u-leg-admin'`);
    await assert.rejects(() => pool.query(migrateSql), /zero ADMIN/);

    await pool.query(`DELETE FROM "User" WHERE "companyId" = 'c-leg-test'`);
    await pool.query(`DELETE FROM "Company" WHERE id = 'c-leg-test'`);
    console.log("[test] PASS: Legacy role check SQL, migration idempotency, and zero-ADMIN rollback guard verified.");
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[test] FAILED:", err);
  process.exit(1);
});
