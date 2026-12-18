import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEMO_MARKER,
  buildDemoCallLogs,
  buildDemoLeads,
  buildDemoSiteVisits,
} from "../src/lib/demo/demo-dataset";
import { CANONICAL_STAGES } from "../src/lib/services/lead-stage-rules";

let passed = 0;
let failed = 0;

function runCheck(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL | ${name} ->`, err instanceof Error ? err.message : err);
    failed++;
  }
}

runCheck("Bug 12: buildDemoLeads generates 30 unique leads across all 9 canonical stages tagged [DEMO]", () => {
  const leads = buildDemoLeads(30);
  assert.equal(leads.length, 30);

  const phones = new Set(leads.map((l) => l.phoneE164));
  assert.equal(phones.size, 30);

  const stages = new Set(leads.map((l) => l.status));
  for (const stg of CANONICAL_STAGES) {
    assert.equal(stages.has(stg), true, `Expected stage "${stg}" to be represented in demo leads`);
  }

  for (const l of leads) {
    assert.ok(l.notes.includes(DEMO_MARKER));
    assert.ok(!l.budgetDisplay.toLowerCase().includes("paise"));
  }
});

runCheck("Bug 12: buildDemoSiteVisits and buildDemoCallLogs generate tagged visit and call data", () => {
  const leads = buildDemoLeads(30);
  const visits = buildDemoSiteVisits(leads);
  const calls = buildDemoCallLogs(leads);

  assert.equal(visits.length, 8);
  assert.equal(calls.length, 10);
  for (const v of visits) assert.ok(v.clientFeedback.includes(DEMO_MARKER));
  for (const c of calls) {
    assert.ok(c.summary.includes(DEMO_MARKER));
    assert.ok(c.callSid.startsWith("CA_demo_"));
  }
});

runCheck("Bug 12: seed-demo blocks production and cleanup:demo script handles gharsetu-demo", () => {
  const seedCode = fs.readFileSync(path.resolve("prisma/seed-demo.ts"), "utf8");
  assert.ok(seedCode.includes('process.env.NODE_ENV === "production"'));
  assert.ok(seedCode.includes("buildDemoLeads(30)"));
  assert.ok(seedCode.includes("buildDemoSiteVisits"));
  assert.ok(seedCode.includes("buildDemoCallLogs"));

  const cleanupCode = fs.readFileSync(path.resolve("scripts/cleanup-demo-data.ts"), "utf8");
  assert.ok(cleanupCode.includes('DEMO_COMPANY_SLUG = "gharsetu-demo"'));
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
