import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  normalizeLeadStage,
  validateStageTransition,
} from "../src/lib/services/lead-stage-rules";
import { crmStore } from "../src/lib/store/crm-store";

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
  await runCheck("Bug 5: Same-stage transitions (including aliases) are rejected as noOp", () => {
    const same = validateStageTransition({ fromStage: "Contacted", toStage: "Contacted" });
    assert.equal(same.allowed, false);
    assert.equal(same.noOp, true);

    const aliasSame = validateStageTransition({
      fromStage: "Site visit scheduled",
      toStage: "Site Visit Scheduled",
    });
    assert.equal(aliasSame.allowed, false);
    assert.equal(aliasSame.noOp, true);
  });

  await runCheck("Bug 5: Unknown stage, terminal Booked/Won exit, and Lost without reason are rejected", () => {
    const badStage = validateStageTransition({ fromStage: "New", toStage: "FakeStage" });
    assert.equal(badStage.allowed, false);
    assert.equal(badStage.noOp, false);

    const wonRollback = validateStageTransition({ fromStage: "Booked / Won", toStage: "Contacted" });
    assert.equal(wonRollback.allowed, false);
    assert.equal(wonRollback.noOp, false);

    const lostNoReason = validateStageTransition({ fromStage: "Qualified", toStage: "Lost" });
    assert.equal(lostNoReason.allowed, false);
    assert.match(lostNoReason.error || "", /lost reason/i);

    const valid = validateStageTransition({ fromStage: "New", toStage: "Contacted" });
    assert.equal(valid.allowed, true);
    assert.equal(valid.canonicalTo, "Contacted");
    assert.equal(normalizeLeadStage("Visited"), "Site Visit Done");
  });

  await runCheck("Bug 5: crmStore.moveLeadStage makes 0 API calls and 0 AuditLog entries on no-op", async () => {
    crmStore.resetToCleanSlate();
    crmStore.leads = [
      {
        id: "lead-noop-1",
        name: "Neha",
        mobile: "+919800000001",
        bhk: "2 BHK",
        locality: "Baner",
        city: "Pune",
        budgetDisplay: "₹50 L",
        source: "Website",
        assignedAgent: "Agent",
        status: "Contacted",
        score: 50,
        heat: "Warm",
        tags: [],
        activities: [],
        createdAt: new Date().toISOString(),
      },
    ];
    let fetchCalls = 0;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      fetchCalls++;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    try {
      const res = await crmStore.moveLeadStage("lead-noop-1", "Contacted", "Agent", "ADMIN");
      assert.equal(res.success, false);
      assert.equal(res.noOp, true);
      assert.equal(fetchCalls, 0);
      assert.equal(crmStore.auditLogs.length, 0);
      assert.equal(crmStore.activities.length, 0);
    } finally {
      globalThis.fetch = prevFetch;
    }

    const cardCode = fs.readFileSync(
      path.resolve("src/components/dashboard/kanban/lead-kanban-card.tsx"),
      "utf8"
    );
    const matches = cardCode.match(/onAdvanceStage\(/g) || [];
    assert.equal(matches.length, 1, "DropdownMenuItem must invoke onAdvanceStage once, not twice");
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
