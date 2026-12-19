import assert from "node:assert/strict";
import {
  calculateEligibleLoanPrincipal,
  calculateFoirEligibility,
  calculateLoanBreakdown,
  calculateMonthlyEmi,
  validateLoanInputs,
} from "../src/lib/utils/loan-math";

function run() {
  console.log("Running Loan & FOIR unit tests...");

  // Case 1: ₹50,00,000 @ 8.5% p.a. for 20 years -> ₹43,391/mo
  const emi1 = calculateMonthlyEmi(5_000_000, 8.5, 20);
  assert.equal(emi1, 43_391, `Expected 43391, got ${emi1}`);

  // Case 2: ₹1,00,00,000 @ 9.0% p.a. for 15 years -> ₹1,01,427/mo
  const emi2 = calculateMonthlyEmi(10_000_000, 9.0, 15);
  assert.equal(emi2, 101_427, `Expected 101427, got ${emi2}`);

  // Case 3: ₹25,00,000 @ 10.5% p.a. for 10 years -> ₹33,734/mo
  const emi3 = calculateMonthlyEmi(2_500_000, 10.5, 10);
  assert.equal(emi3, 33_734, `Expected 33734, got ${emi3}`);

  // Case 4: Zero interest rate edge case (rate = 0%)
  const zeroRateEmi = calculateMonthlyEmi(1_200_000, 0, 10);
  assert.equal(zeroRateEmi, 10_000, `Expected 10000 for 0% interest, got ${zeroRateEmi}`);

  // Non-positive guards
  assert.equal(calculateMonthlyEmi(0, 8.5, 20), 0);
  assert.equal(calculateMonthlyEmi(-500_000, 8.5, 20), 0);
  assert.equal(calculateMonthlyEmi(500_000, 8.5, 0), 0);

  // Breakdown split sanity
  const breakdown = calculateLoanBreakdown(10_000_000, 20, 20, 8.5);
  assert.equal(breakdown.downPaymentAmount, 2_000_000);
  assert.equal(breakdown.loanPrincipal, 8_000_000);
  assert.equal(breakdown.monthlyEmi, calculateMonthlyEmi(8_000_000, 8.5, 20));
  assert.equal(breakdown.principalRatioPct + breakdown.interestRatioPct, 100);

  // Case 5: FOIR & Inverse EMI formula round-trip
  // ₹2,00,000 gross income @ 50% FOIR = ₹1,00,000; minus ₹20,000 existing EMIs = ₹80,000 max EMI
  const foir = calculateFoirEligibility({
    monthlyGrossIncome: 200_000,
    existingMonthlyEmis: 20_000,
    foirPercent: 50,
    annualRatePct: 8.5,
    tenureYears: 20,
    downPaymentPercent: 20,
  });
  assert.equal(foir.maxFoirAllowedEmi, 100_000);
  assert.equal(foir.maxNetBorrowingEmi, 80_000);
  const recomputedEmi = calculateMonthlyEmi(foir.eligibleLoanPrincipal, 8.5, 20);
  assert.ok(
    Math.abs(recomputedEmi - foir.maxNetBorrowingEmi) <= 2,
    `Inverse EMI round-trip mismatch: ${recomputedEmi} vs ${foir.maxNetBorrowingEmi}`
  );
  assert.equal(
    foir.maxSupportedPropertyPrice,
    Math.round(foir.eligibleLoanPrincipal / 0.8),
    "Supported property price should match inverse down-payment ratio"
  );

  // Inverse EMI at 0% rate
  const zeroRatePrincipal = calculateEligibleLoanPrincipal(10_000, 0, 10);
  assert.equal(zeroRatePrincipal, 1_200_000);

  // Existing EMIs exceeding FOIR ceiling floors at 0
  const cappedFoir = calculateFoirEligibility({
    monthlyGrossIncome: 100_000,
    existingMonthlyEmis: 75_000,
    foirPercent: 50,
    annualRatePct: 8.5,
    tenureYears: 20,
  });
  assert.equal(cappedFoir.maxNetBorrowingEmi, 0);
  assert.equal(cappedFoir.eligibleLoanPrincipal, 0);

  // Case 6: Input range validation
  const okErrors = validateLoanInputs({
    propertyPrice: 10_000_000,
    downPaymentPercent: 20,
    tenureYears: 20,
    interestRate: 8.5,
    foirPercent: 50,
    monthlyIncome: 200_000,
    existingEmi: 0,
  });
  assert.equal(Object.keys(okErrors).length, 0);

  const badErrors = validateLoanInputs({
    propertyPrice: -100,
    downPaymentPercent: 95,
    tenureYears: 35,
    interestRate: 25,
    foirPercent: 5,
    monthlyIncome: -1,
    existingEmi: -1,
  });
  assert.ok(badErrors.propertyPrice);
  assert.ok(badErrors.downPaymentPercent);
  assert.ok(badErrors.tenureYears);
  assert.ok(badErrors.interestRate);
  assert.ok(badErrors.foirPercent);
  assert.ok(badErrors.monthlyIncome);
  assert.ok(badErrors.existingEmi);

  console.log("All Loan & FOIR unit tests passed!");
}

run();
