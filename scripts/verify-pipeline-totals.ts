import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  formatColumnBudgetTotal,
  sumColumnBudgetRupees,
} from "../src/lib/utils/money-format";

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

runCheck("Bug 7: Column with single ₹50 lakh lead sums to ₹50.00 L (never ₹85 L)", () => {
  const leads = [{ budgetPaise: 500_000_000, budgetDisplay: "₹50 L" }];
  assert.equal(sumColumnBudgetRupees(leads), 5_000_000);
  assert.equal(formatColumnBudgetTotal(leads), "₹50.00 L");
});

runCheck("Bug 7: Multi-lead column sums budgets accurately and missing budget contributes 0", () => {
  const leads = [
    { budgetPaise: 500_000_000, budgetDisplay: "₹50 L" },
    { budgetDisplay: "1.25 Cr" },
    { budgetPaise: null, budgetDisplay: null },
  ];
  assert.equal(sumColumnBudgetRupees(leads), 17_500_000);
  assert.equal(formatColumnBudgetTotal(leads), "₹1.75 Cr");
  assert.equal(formatColumnBudgetTotal([]), "₹0.00");

  const kanbanSrc = fs.readFileSync(
    path.resolve("src/components/dashboard/kanban/kanban-column.tsx"),
    "utf8"
  );
  assert.equal(kanbanSrc.includes("8500000"), false);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
