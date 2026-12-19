export const LOAN_LIMITS = {
  DOWN_PAYMENT_PCT: { min: 0, max: 90 },
  TENURE_YEARS: { min: 1, max: 30 },
  INTEREST_RATE_PCT: { min: 1, max: 20 },
  FOIR_PCT: { min: 10, max: 80, default: 50 },
  PROPERTY_PRICE_MAX_INR: 1_00_00_00_00_000, // ₹10,000 Cr
  LOAN_AMOUNT_MAX_INR: 1_00_00_00_00_000,
} as const;

export const ALLOWED_LOAN_STAGES = [
  "Docs Collected",
  "Underwriting",
  "Sanction Letter Issued",
  "Disbursed",
  "Rejected",
] as const;

export type LoanApplicationStage = (typeof ALLOWED_LOAN_STAGES)[number];

export const FOIR_FORMULA_TOOLTIP =
  "Max Net Borrowing EMI = (Monthly Gross Income × FOIR%) − Existing Active EMIs. Eligible Loan Principal = Max EMI × ((1 + r)^n − 1) / (r × (1 + r)^n), where r = annualRate / 12 / 100 and n = tenureYears × 12.";

export const EMI_DISCLAIMER =
  "Indicative figures only. Final sanction and rates depend on the bank.";

export interface LoanBreakdownResult {
  loanPrincipal: number;
  downPaymentAmount: number;
  monthlyEmi: number;
  totalMonths: number;
  totalPayment: number;
  totalInterest: number;
  principalRatioPct: number;
  interestRatioPct: number;
}

export interface FoirEligibilityResult {
  foirPercent: number;
  maxFoirAllowedEmi: number;
  maxNetBorrowingEmi: number;
  eligibleLoanPrincipal: number;
  maxSupportedPropertyPrice: number;
}

export interface LoanValidationErrors {
  propertyPrice?: string;
  downPaymentPercent?: string;
  tenureYears?: string;
  interestRate?: string;
  foirPercent?: string;
  monthlyIncome?: string;
  existingEmi?: string;
}

/**
 * Standard reducing-balance monthly EMI formula:
 *   EMI = P * r * (1 + r)^n / ((1 + r)^n - 1), where r = annualRatePct / 12 / 100
 * When annualRatePct === 0, returns Math.round(P / n).
 * Returns 0 for non-positive or non-finite principal or tenure.
 */
export function calculateMonthlyEmi(
  principalInr: number,
  annualRatePct: number,
  tenureYears: number
): number {
  if (
    !Number.isFinite(principalInr) ||
    principalInr <= 0 ||
    !Number.isFinite(annualRatePct) ||
    annualRatePct < 0 ||
    !Number.isFinite(tenureYears) ||
    tenureYears <= 0
  ) {
    return 0;
  }

  const totalMonths = Math.round(tenureYears * 12);
  if (totalMonths <= 0) return 0;

  if (annualRatePct === 0) {
    return Math.round(principalInr / totalMonths);
  }

  const monthlyRate = annualRatePct / 12 / 100;
  const factor = Math.pow(1 + monthlyRate, totalMonths);
  if (!Number.isFinite(factor) || factor <= 1) {
    return Math.round(principalInr / totalMonths);
  }

  const emi = (principalInr * monthlyRate * factor) / (factor - 1);
  return Number.isFinite(emi) ? Math.round(emi) : 0;
}

/**
 * Computes full principal, down payment, monthly EMI, total interest, and principal/interest split.
 */
export function calculateLoanBreakdown(
  propertyPriceInr: number,
  downPaymentPercent: number,
  tenureYears: number,
  annualRatePct: number
): LoanBreakdownResult {
  const safePrice = Number.isFinite(propertyPriceInr) && propertyPriceInr > 0 ? propertyPriceInr : 0;
  const clampedDp = Math.min(
    LOAN_LIMITS.DOWN_PAYMENT_PCT.max,
    Math.max(LOAN_LIMITS.DOWN_PAYMENT_PCT.min, Number.isFinite(downPaymentPercent) ? downPaymentPercent : 0)
  );
  const clampedTenure = Math.min(
    LOAN_LIMITS.TENURE_YEARS.max,
    Math.max(LOAN_LIMITS.TENURE_YEARS.min, Number.isFinite(tenureYears) ? tenureYears : 20)
  );
  const safeRate = Number.isFinite(annualRatePct) && annualRatePct >= 0 ? annualRatePct : 0;

  const downPaymentAmount = Math.round((safePrice * clampedDp) / 100);
  const loanPrincipal = Math.max(0, Math.round(safePrice - downPaymentAmount));
  const totalMonths = Math.round(clampedTenure * 12);
  const monthlyEmi = calculateMonthlyEmi(loanPrincipal, safeRate, clampedTenure);
  const totalPayment = monthlyEmi * totalMonths;
  const totalInterest = safePrice > 0 ? Math.max(0, totalPayment - loanPrincipal) : 0;
  const principalRatioPct =
    totalPayment > 0 && loanPrincipal > 0 ? Math.round((loanPrincipal / totalPayment) * 100) : 0;
  const interestRatioPct =
    totalPayment > 0 && loanPrincipal > 0 ? Math.max(0, 100 - principalRatioPct) : 0;

  return {
    loanPrincipal,
    downPaymentAmount,
    monthlyEmi,
    totalMonths,
    totalPayment,
    totalInterest,
    principalRatioPct,
    interestRatioPct,
  };
}

/**
 * Inverse EMI formula: given maximum monthly EMI capacity, annual interest rate %, and tenure years,
 * returns the maximum eligible loan principal:
 *   P = maxEmi * ((1 + r)^n - 1) / (r * (1 + r)^n)
 * When annualRatePct === 0, returns Math.round(maxEmi * n).
 */
export function calculateEligibleLoanPrincipal(
  maxMonthlyEmi: number,
  annualRatePct: number,
  tenureYears: number
): number {
  if (
    !Number.isFinite(maxMonthlyEmi) ||
    maxMonthlyEmi <= 0 ||
    !Number.isFinite(annualRatePct) ||
    annualRatePct < 0 ||
    !Number.isFinite(tenureYears) ||
    tenureYears <= 0
  ) {
    return 0;
  }

  const totalMonths = Math.round(tenureYears * 12);
  if (totalMonths <= 0) return 0;

  if (annualRatePct === 0) {
    return Math.round(maxMonthlyEmi * totalMonths);
  }

  const monthlyRate = annualRatePct / 12 / 100;
  const factor = Math.pow(1 + monthlyRate, totalMonths);
  if (!Number.isFinite(factor) || factor <= 1) {
    return Math.round(maxMonthlyEmi * totalMonths);
  }

  const principal = (maxMonthlyEmi * (factor - 1)) / (monthlyRate * factor);
  return Number.isFinite(principal) ? Math.max(0, Math.round(principal)) : 0;
}

/**
 * Computes FOIR borrowing power and inverse-EMI eligible loan principal.
 */
export function calculateFoirEligibility(params: {
  monthlyGrossIncome: number;
  existingMonthlyEmis: number;
  foirPercent?: number;
  annualRatePct: number;
  tenureYears: number;
  downPaymentPercent?: number;
}): FoirEligibilityResult {
  const safeIncome =
    Number.isFinite(params.monthlyGrossIncome) && params.monthlyGrossIncome > 0
      ? params.monthlyGrossIncome
      : 0;
  const safeExisting =
    Number.isFinite(params.existingMonthlyEmis) && params.existingMonthlyEmis > 0
      ? params.existingMonthlyEmis
      : 0;
  const foirPercent = Math.min(
    LOAN_LIMITS.FOIR_PCT.max,
    Math.max(
      LOAN_LIMITS.FOIR_PCT.min,
      Number.isFinite(params.foirPercent) ? Number(params.foirPercent) : LOAN_LIMITS.FOIR_PCT.default
    )
  );
  const dp = Math.min(
    LOAN_LIMITS.DOWN_PAYMENT_PCT.max,
    Math.max(
      LOAN_LIMITS.DOWN_PAYMENT_PCT.min,
      Number.isFinite(params.downPaymentPercent) ? Number(params.downPaymentPercent) : 20
    )
  );

  const maxFoirAllowedEmi = Math.max(0, Math.round(safeIncome * (foirPercent / 100)));
  const maxNetBorrowingEmi = Math.max(0, Math.round(safeIncome * (foirPercent / 100) - safeExisting));
  const eligibleLoanPrincipal = calculateEligibleLoanPrincipal(
    maxNetBorrowingEmi,
    params.annualRatePct,
    params.tenureYears
  );

  const loanShare = 1 - dp / 100;
  const maxSupportedPropertyPrice =
    loanShare > 0 && eligibleLoanPrincipal > 0
      ? Math.round(eligibleLoanPrincipal / loanShare)
      : 0;

  return {
    foirPercent,
    maxFoirAllowedEmi,
    maxNetBorrowingEmi,
    eligibleLoanPrincipal,
    maxSupportedPropertyPrice,
  };
}

/**
 * Validates calculator and FOIR input bounds cleanly.
 */
export function validateLoanInputs(params: {
  propertyPrice: number;
  downPaymentPercent: number;
  tenureYears: number;
  interestRate: number;
  foirPercent: number;
  monthlyIncome: number;
  existingEmi: number;
}): LoanValidationErrors {
  const errors: LoanValidationErrors = {};

  if (!Number.isFinite(params.propertyPrice) || params.propertyPrice < 0 || params.propertyPrice > LOAN_LIMITS.PROPERTY_PRICE_MAX_INR) {
    errors.propertyPrice = "Enter a property price between ₹0 and ₹10,000 Cr.";
  }
  if (
    !Number.isFinite(params.downPaymentPercent) ||
    params.downPaymentPercent < LOAN_LIMITS.DOWN_PAYMENT_PCT.min ||
    params.downPaymentPercent > LOAN_LIMITS.DOWN_PAYMENT_PCT.max
  ) {
    errors.downPaymentPercent = `Down payment must be ${LOAN_LIMITS.DOWN_PAYMENT_PCT.min}%–${LOAN_LIMITS.DOWN_PAYMENT_PCT.max}%.`;
  }
  if (
    !Number.isFinite(params.tenureYears) ||
    params.tenureYears < LOAN_LIMITS.TENURE_YEARS.min ||
    params.tenureYears > LOAN_LIMITS.TENURE_YEARS.max
  ) {
    errors.tenureYears = `Tenure must be ${LOAN_LIMITS.TENURE_YEARS.min}–${LOAN_LIMITS.TENURE_YEARS.max} years.`;
  }
  if (
    !Number.isFinite(params.interestRate) ||
    params.interestRate < LOAN_LIMITS.INTEREST_RATE_PCT.min ||
    params.interestRate > LOAN_LIMITS.INTEREST_RATE_PCT.max
  ) {
    errors.interestRate = `Interest rate must be ${LOAN_LIMITS.INTEREST_RATE_PCT.min}%–${LOAN_LIMITS.INTEREST_RATE_PCT.max}%.`;
  }
  if (
    !Number.isFinite(params.foirPercent) ||
    params.foirPercent < LOAN_LIMITS.FOIR_PCT.min ||
    params.foirPercent > LOAN_LIMITS.FOIR_PCT.max
  ) {
    errors.foirPercent = `FOIR must be ${LOAN_LIMITS.FOIR_PCT.min}%–${LOAN_LIMITS.FOIR_PCT.max}%.`;
  }
  if (!Number.isFinite(params.monthlyIncome) || params.monthlyIncome < 0) {
    errors.monthlyIncome = "Monthly gross income cannot be negative.";
  }
  if (!Number.isFinite(params.existingEmi) || params.existingEmi < 0) {
    errors.existingEmi = "Existing active EMIs cannot be negative.";
  }

  return errors;
}
