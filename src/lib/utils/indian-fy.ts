/**
 * Computes the Indian Financial Year (April–March) quarter and label
 * evaluated deterministically in `Asia/Kolkata` (IST).
 *
 * Quarters:
 * - Q1: April – June (months 4–6)
 * - Q2: July – September (months 7–9)
 * - Q3: October – December (months 10–12)
 * - Q4: January – March (months 1–3)
 *
 * Examples:
 * - 2026-12-18 IST -> "Q3 FY 2026-27"
 * - 2027-01-01 IST -> "Q4 FY 2026-27"
 * - 2027-03-31 IST -> "Q4 FY 2026-27"
 * - 2027-04-01 IST -> "Q1 FY 2027-28"
 */
export interface IndianFinancialQuarterInfo {
  quarter: 1 | 2 | 3 | 4;
  fyStartYear: number;
  fyEndShort: string;
  label: string;
}

export function getIndianFinancialQuarter(date: Date = new Date()): IndianFinancialQuarterInfo {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === "year")?.value || date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value || date.getUTCMonth() + 1);

  const quarter: 1 | 2 | 3 | 4 =
    month >= 4 && month <= 6
      ? 1
      : month >= 7 && month <= 9
        ? 2
        : month >= 10 && month <= 12
          ? 3
          : 4;

  const fyStartYear = month >= 4 ? year : year - 1;
  const fyEndShort = String((fyStartYear + 1) % 100).padStart(2, "0");

  return {
    quarter,
    fyStartYear,
    fyEndShort,
    label: `Q${quarter} FY ${fyStartYear}-${fyEndShort}`,
  };
}

export function getIndianFinancialQuarterLabel(date: Date = new Date()): string {
  return getIndianFinancialQuarter(date).label;
}
