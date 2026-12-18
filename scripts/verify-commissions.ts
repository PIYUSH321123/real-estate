import assert from "node:assert/strict";
import { getIndianFinancialQuarterLabel } from "../src/lib/utils/indian-fy";
import { formatInrCompact, formatInrExact } from "../src/lib/utils/money-format";
import { computeCommissionServerSide } from "../src/lib/services/commission-math";
import { evaluateInvoiceOverdue } from "../src/lib/validation/tax-config";

// 1. Indian FY boundary date tests (evaluated in Asia/Kolkata)
const fyCases: Array<[string, string]> = [
  ["2026-04-01T00:00:00+05:30", "Q1 FY 2026-27"],
  ["2026-06-30T23:59:59+05:30", "Q1 FY 2026-27"],
  ["2026-07-01T00:00:00+05:30", "Q2 FY 2026-27"],
  ["2026-09-30T23:59:59+05:30", "Q2 FY 2026-27"],
  ["2026-10-01T00:00:00+05:30", "Q3 FY 2026-27"],
  ["2026-12-18T11:30:00+05:30", "Q3 FY 2026-27"],
  ["2026-12-31T23:59:59+05:30", "Q3 FY 2026-27"],
  ["2027-01-01T00:00:00+05:30", "Q4 FY 2026-27"],
  ["2027-03-31T23:59:59+05:30", "Q4 FY 2026-27"],
  ["2027-04-01T00:00:00+05:30", "Q1 FY 2027-28"],
];

for (const [iso, expected] of fyCases) {
  const actual = getIndianFinancialQuarterLabel(new Date(iso));
  assert.equal(actual, expected, `FY mismatch for ${iso}: expected ${expected}, got ${actual}`);
}
console.log("PASS: All 10 Indian FY boundary date tests passed.");

// 2. Consistent Money Formatter tests
assert.equal(formatInrCompact(null), "—");
assert.equal(formatInrExact(undefined), "—");
assert.equal(formatInrCompact(50000), "₹50,000.00");
assert.equal(formatInrCompact(240000), "₹2.40 L");
assert.equal(formatInrCompact(15000000), "₹1.50 Cr");
assert.equal(formatInrExact("123456.7"), "₹1,23,456.70");
console.log("PASS: Money formatter tests passed.");

// 3. Decimal-safe Commission, GST, TDS, Net Payable & Split math tests
const std = computeCommissionServerSide({
  dealValueRupees: "15000000", // 1.50 Cr
  brokerageRatePct: "2.0",
  agentSplitPct: "50",
  gstRatePct: "18",
  tdsRatePct: "5",
});
assert.equal(std.brokerageDecimal, "300000.00");
assert.equal(std.gstDecimal, "54000.00");
assert.equal(std.cgstDecimal, "27000.00");
assert.equal(std.sgstDecimal, "27000.00");
assert.equal(std.tdsDecimal, "15000.00");
assert.equal(std.netPayableDecimal, "339000.00"); // 300k + 54k - 15k
assert.equal(std.agentSplitDecimal, "150000.00");
assert.equal(std.agencyShareDecimal, "150000.00");

// Test floating-point-hostile fraction rounding half-up (0.1 + 0.2 style exactness + odd paise CGST/SGST)
const odd = computeCommissionServerSide({
  dealValueRupees: "1000001.55",
  brokerageRatePct: "1.5",
  agentSplitPct: "33.33",
  gstRatePct: "18",
  tdsRatePct: null,
});
assert.equal(odd.brokeragePaise, odd.agentSplitPaise + odd.agencySharePaise);
assert.equal(odd.gstPaise, (odd.cgstPaise ?? BigInt(0)) + (odd.sgstPaise ?? BigInt(0)));
assert.equal(odd.tdsPaise, null);
assert.equal(odd.tdsDecimal, null);
assert.equal(odd.netPayablePaise, odd.brokeragePaise + (odd.gstPaise ?? BigInt(0)));
console.log("PASS: Decimal-safe Commission, GST, TDS & Split calculations passed.");

// 4. 45-day SLA overdue calculation (never guesses when invoicedAt is null)
const now = new Date("2026-12-18T12:00:00Z");
const legacyNull = evaluateInvoiceOverdue({ status: "Invoice sent", invoicedAt: null, now });
assert.equal(legacyNull.effectiveStatus, "Invoice sent");
assert.equal(legacyNull.daysSinceInvoice, null);

const freshInv = evaluateInvoiceOverdue({
  status: "Invoice sent",
  invoicedAt: new Date("2026-12-01T12:00:00Z"),
  now,
});
assert.equal(freshInv.effectiveStatus, "Invoice sent");
assert.equal(freshInv.isOverdueBySla, false);

const oldInv = evaluateInvoiceOverdue({
  status: "Invoice sent",
  invoicedAt: new Date("2026-10-01T12:00:00Z"),
  now,
});
assert.equal(oldInv.effectiveStatus, "Overdue");
assert.equal(oldInv.isOverdueBySla, true);
assert.ok((oldInv.daysSinceInvoice ?? 0) > 45);
console.log("PASS: 45-day SLA overdue evaluation passed.");

// 5. Tax config validation & deal entry gating when unconfigured
import {
  assertTaxConfigReadyForDeal,
  parseStoredTaxConfig,
  TaxConfigSchema,
  UNCONFIGURED_TAX_CONFIG,
} from "../src/lib/validation/tax-config";

const unconfiguredCheck = assertTaxConfigReadyForDeal(UNCONFIGURED_TAX_CONFIG);
assert.equal(unconfiguredCheck.ok, false);
if (!unconfiguredCheck.ok) {
  assert.equal(unconfiguredCheck.code, "TAX_CONFIG_REQUIRED");
}

const parsedValidTax = parseStoredTaxConfig({
  sacCode: "997222",
  gstRatePct: 18,
  tdsApplicable: true,
  tdsRatePct: 5,
  agencyPan: "abcde1234f",
});
assert.equal(parsedValidTax.isConfigured, true);
assert.equal(parsedValidTax.agencyPan, "ABCDE1234F");
assert.equal(assertTaxConfigReadyForDeal(parsedValidTax).ok, true);

const badPan = TaxConfigSchema.safeParse({
  sacCode: "997222",
  gstRatePct: 18,
  tdsApplicable: false,
  tdsRatePct: 0,
  agencyPan: "INVALIDPAN",
});
assert.equal(badPan.success, false);
console.log("PASS: Tax config gating and PAN/SAC/GST/TDS Zod validation passed.");
