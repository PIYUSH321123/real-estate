import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  formatInrCompact,
  formatLeadBudget,
  parseBudgetToPaise,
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

runCheck("Bug 6: formatInrCompact formats 50 lakh, 1.25 crore, 0, and null cleanly", () => {
  assert.equal(formatInrCompact(5_000_000), "₹50.00 L");
  assert.equal(formatInrCompact(500_000_000, { isPaise: true }), "₹50.00 L");
  assert.equal(formatInrCompact(12_500_000), "₹1.25 Cr");
  assert.equal(formatInrCompact(1_250_000_000, { isPaise: true }), "₹1.25 Cr");
  assert.equal(formatInrCompact(0), "₹0.00");
  assert.equal(formatInrCompact(0, { isPaise: true }), "₹0.00");
  assert.equal(formatInrCompact(null), "—");
  assert.equal(formatInrCompact(undefined), "—");
});

runCheck("Bug 6: formatLeadBudget and parseBudgetToPaise never expose paise", () => {
  assert.equal(parseBudgetToPaise("₹50 lakh"), 500_000_000);
  assert.equal(parseBudgetToPaise("1.25 Cr"), 1_250_000_000);
  assert.equal(formatLeadBudget({ budgetPaise: 500_000_000, budgetDisplay: "50 lakh" }), "₹50.00 L");
  assert.equal(formatLeadBudget({ budgetPaise: 1_250_000_000 }), "₹1.25 Cr");
  assert.equal(formatLeadBudget({ budgetPaise: 0 }), "₹0.00");
  assert.equal(formatLeadBudget({ budgetPaise: null, budgetDisplay: null }), "—");

  const leadDetail = fs.readFileSync(
    path.resolve("src/app/(crm)/leads/[id]/page.tsx"),
    "utf8"
  );
  assert.equal(leadDetail.toLowerCase().includes("paise)"), false);

  const controls = fs.readFileSync(
    path.resolve("src/components/ai-voice/ControlsPanel.tsx"),
    "utf8"
  );
  assert.equal(controls.includes("Paise"), false);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
