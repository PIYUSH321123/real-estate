/**
 * Single consistent Indian currency formatter (`en-IN` grouping, Lakh/Crore compact,
 * and exact ₹ with 2 decimals). Treats null/undefined as `"—"`.
 */

function toFiniteRupees(input: number | string | bigint | null | undefined, isPaise = false): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "bigint") {
    const val = isPaise ? Number(input) / 100 : Number(input);
    return Number.isFinite(val) ? val : null;
  }
  const num = typeof input === "string" ? Number.parseFloat(input.trim()) : input;
  if (!Number.isFinite(num)) return null;
  return isPaise ? num / 100 : num;
}

/**
 * Formats INR in compact Indian units (`Cr`, `L`, or exact Indian-grouped `₹` below 1 Lakh),
 * always using 2 decimal places on `Cr`/`L` and Indian grouping on exact amounts.
 */
export function formatInrCompact(
  amount: number | string | bigint | null | undefined,
  options?: { isPaise?: boolean; showZero?: boolean }
): string {
  const rupees = toFiniteRupees(amount, options?.isPaise ?? false);
  if (rupees === null) return "—";
  if (rupees === 0 && !options?.showZero) return "₹0.00";

  const sign = rupees < 0 ? "-" : "";
  const abs = Math.abs(rupees);

  if (abs >= 10_000_000) {
    return `${sign}₹${(abs / 10_000_000).toFixed(2)} Cr`;
  }
  if (abs >= 100_000) {
    return `${sign}₹${(abs / 100_000).toFixed(2)} L`;
  }
  return `${sign}₹${abs.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Formats INR with full `en-IN` comma grouping and exactly 2 decimal places (`₹1,23,456.00`).
 */
export function formatInrExact(
  amount: number | string | bigint | null | undefined,
  options?: { isPaise?: boolean }
): string {
  const rupees = toFiniteRupees(amount, options?.isPaise ?? false);
  if (rupees === null) return "—";
  const sign = rupees < 0 ? "-" : "";
  const abs = Math.abs(rupees);
  return `${sign}₹${abs.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Parses a human-entered Indian budget string (e.g. "₹50 L", "1.25 Cr", "7500000")
 * into integer paise for internal storage and summation.
 */
export function parseBudgetToPaise(display?: string | null): number {
  if (!display) return 0;
  const trimmed = display.trim();
  if (!trimmed) return 0;
  const lower = trimmed.toLowerCase();
  const num = Number.parseFloat(trimmed.replace(/[^0-9.]/g, "") || "0");
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (lower.includes("cr")) return Math.round(num * 10_000_000 * 100);
  if (lower.includes("l")) return Math.round(num * 100_000 * 100);
  if (lower.includes("k")) return Math.round(num * 1_000 * 100);
  return Math.round(num * 100);
}

/**
 * Resolves a lead's budget (in paise or display text) to integer rupees.
 * Returns 0 if no budget is specified (or `null` when callers want empty distinction).
 */
export function resolveBudgetRupees(params: {
  budgetPaise?: number | string | bigint | null;
  budgetDisplay?: string | null;
  budgetMax?: number | null;
  budgetMin?: number | null;
}): number | null {
  if (params.budgetPaise !== null && params.budgetPaise !== undefined) {
    const num = Number(params.budgetPaise);
    if (Number.isFinite(num) && num >= 0) return num / 100;
  }
  if (typeof params.budgetMax === "number" && Number.isFinite(params.budgetMax) && params.budgetMax >= 0) {
    return params.budgetMax;
  }
  if (typeof params.budgetMin === "number" && Number.isFinite(params.budgetMin) && params.budgetMin >= 0) {
    return params.budgetMin;
  }
  if (params.budgetDisplay && params.budgetDisplay.trim()) {
    const parsedPaise = parseBudgetToPaise(params.budgetDisplay);
    if (parsedPaise > 0) return parsedPaise / 100;
    if (params.budgetDisplay.trim() === "0" || params.budgetDisplay.trim() === "₹0") return 0;
  }
  return null;
}

/**
 * Formats a lead budget cleanly in ₹ L / Cr (never exposing raw paise).
 */
export function formatLeadBudget(params: {
  budgetPaise?: number | string | bigint | null;
  budgetDisplay?: string | null;
  budgetMax?: number | null;
  budgetMin?: number | null;
}): string {
  const rupees = resolveBudgetRupees(params);
  return formatInrCompact(rupees);
}

/**
 * Sums the visible leads' real budgets in rupees (0 when unset, never a hardcoded default).
 */
export function sumColumnBudgetRupees(
  leads: Array<{
    budgetPaise?: number | string | bigint | null;
    budgetDisplay?: string | null;
    budgetMax?: number | null;
    budgetMin?: number | null;
  }>
): number {
  return leads.reduce((sum, lead) => {
    const r = resolveBudgetRupees(lead);
    return sum + (r && r > 0 ? r : 0);
  }, 0);
}

export function formatColumnBudgetTotal(
  leads: Array<{
    budgetPaise?: number | string | bigint | null;
    budgetDisplay?: string | null;
    budgetMax?: number | null;
    budgetMin?: number | null;
  }>
): string {
  const totalRupees = sumColumnBudgetRupees(leads);
  return formatInrCompact(totalRupees);
}
