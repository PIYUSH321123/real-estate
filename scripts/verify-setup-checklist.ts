import assert from "node:assert/strict";
import { getSetupChecklist, validateEnv } from "../src/lib/env";
import { GET as setupChecklistGet } from "../src/app/api/settings/setup-checklist/route";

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
  await runCheck("Bug 11: getSetupChecklist reports missing env var names and never leaks secret values", () => {
    const prevSecret = process.env.META_CLIENT_SECRET;
    const prevBase = process.env.APP_BASE_URL;
    const sentinelSecret = "SUPER_SECRET_SENTINEL_DO_NOT_LEAK_999";

    process.env.META_CLIENT_SECRET = sentinelSecret;
    delete process.env.APP_BASE_URL;
    try {
      const report = getSetupChecklist();
      assert.ok(report.items.length >= 9);
      const serialized = JSON.stringify(report);
      assert.equal(serialized.includes(sentinelSecret), false, "Secret value must never leak");

      const baseItem = report.items.find((i) => i.key === "app_base_url");
      assert.ok(baseItem);
      assert.notEqual(baseItem.status, "Configured");
      assert.ok(baseItem.unlocks.length > 10);
    } finally {
      if (prevSecret === undefined) delete process.env.META_CLIENT_SECRET;
      else process.env.META_CLIENT_SECRET = prevSecret;
      if (prevBase === undefined) delete process.env.APP_BASE_URL;
      else process.env.APP_BASE_URL = prevBase;
    }
  });

  await runCheck("Bug 11: validateEnv logs variable names only without leaking values", () => {
    const prevWarn = console.warn;
    const warnings: string[] = [];
    const sentinelJwt = "my-super-sensitive-jwt-value-xyz-1234567890";
    const prevJwt = process.env.JWT_SECRET;
    process.env.JWT_SECRET = sentinelJwt;
    console.warn = (msg?: unknown) => {
      warnings.push(String(msg || ""));
    };
    try {
      validateEnv({ strict: false });
      assert.equal(warnings.join("\n").includes(sentinelJwt), false);
    } finally {
      console.warn = prevWarn;
      if (prevJwt === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevJwt;
    }
  });

  await runCheck("Bug 11: GET /api/settings/setup-checklist rejects unauthenticated requests (401)", async () => {
    const res = await setupChecklistGet();
    assert.equal(res.status, 401);
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
