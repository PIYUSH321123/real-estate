/**
 * Float-free fixed-point Decimal math (integer paise = 10^-2 INR, integer basis points = 10^-2 %)
 * for commission, GST (CGST + SGST), TDS, net payable, and agent/agency splits.
 *
 * Tax Formulas Assumed (confirm with your CA):
 * 1. Gross Brokerage = roundHalfUp(Sale Consideration * BrokerageRate% / 100)
 * 2. GST = roundHalfUp(Gross Brokerage * GstRate% / 100) [split evenly into CGST + SGST]
 * 3. TDS = roundHalfUp(Gross Brokerage * TdsRate% / 100) [computed on base brokerage excl. GST]
 * 4. Net Payable = Gross Brokerage + GST - TDS
 * 5. Agent Split = roundHalfUp(Gross Brokerage * AgentSplit% / 100); Agency Share = Gross - Agent Split
 */

const BIGINT_ZERO = BigInt(0);
const BIGINT_ONE = BigInt(1);
const BIGINT_TWO = BigInt(2);
const BIGINT_TEN = BigInt(10);
const BIGINT_HUNDRED = BigInt(100);
const BIGINT_5000 = BigInt(5000);
const BIGINT_10000 = BigInt(10000);
const BIGINT_2800 = BigInt(2800);
const BIGINT_2000 = BigInt(2000);

export interface CommissionMathInput {
  dealValueRupees: string | number;
  brokerageRatePct: string | number;
  agentSplitPct: string | number;
  gstRatePct: string | number | null;
  tdsRatePct: string | number | null;
}

export interface CommissionMathResult {
  dealValuePaise: bigint;
  brokeragePaise: bigint;
  agentSplitPctStr: string;
  agencySplitPctStr: string;
  agentSplitPaise: bigint;
  agencySharePaise: bigint;
  agentSplitDecimal: string;
  agencyShareDecimal: string;
  gstRatePctStr: string | null;
  gstPaise: bigint | null;
  cgstPaise: bigint | null;
  sgstPaise: bigint | null;
  gstDecimal: string | null;
  cgstDecimal: string | null;
  sgstDecimal: string | null;
  tdsRatePctStr: string | null;
  tdsPaise: bigint | null;
  tdsDecimal: string | null;
  netPayablePaise: bigint;
  netPayableDecimal: string;
  brokerageDecimal: string;
}

/**
 * Parses a decimal string/number strictly into a scaled BigInt (`10^scale`),
 * rejecting invalid strings and never using floating-point multiplication.
 */
export function parseDecimalToScaledBigInt(input: string | number, scale: number): bigint {
  const raw = typeof input === "number" ? input.toString() : input.trim();
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid numeric value: "${raw}"`);
  }
  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPart, fracPart = ""] = unsigned.split(".");

  if (fracPart.length > scale) {
    const kept = fracPart.slice(0, scale);
    const nextDigit = Number(fracPart[scale]);
    let combined = BigInt(intPart + kept.padEnd(scale, "0"));
    if (nextDigit >= 5) combined += BIGINT_ONE;
    return negative ? -combined : combined;
  }

  const paddedFrac = fracPart.padEnd(scale, "0");
  const scaled = BigInt(intPart + paddedFrac);
  return negative ? -scaled : scaled;
}

/**
 * Applies basis points (`pct * 100`, scale = 2, divisor = 10000) to paise using round-half-up.
 */
export function applyBasisPointsHalfUp(basePaise: bigint, bps: bigint): bigint {
  const product = basePaise * bps;
  const abs = product < BIGINT_ZERO ? -product : product;
  const rounded = (abs + BIGINT_5000) / BIGINT_10000;
  return product < BIGINT_ZERO ? -rounded : rounded;
}

export function paiseToDecimalString(paise: bigint): string {
  const negative = paise < BIGINT_ZERO;
  const abs = negative ? -paise : paise;
  const whole = abs / BIGINT_HUNDRED;
  const cents = String(abs % BIGINT_HUNDRED).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${cents}`;
}

export function scaledToDecimalString(val: bigint, scale = 2): string {
  const negative = val < BIGINT_ZERO;
  const abs = negative ? -val : val;
  const factor = BIGINT_TEN ** BigInt(scale);
  const whole = abs / factor;
  const frac = String(abs % factor).padStart(scale, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

export function computeCommissionServerSide(input: CommissionMathInput): CommissionMathResult {
  const dealValuePaise = parseDecimalToScaledBigInt(input.dealValueRupees, 2);
  if (dealValuePaise <= BIGINT_ZERO) {
    throw new Error("Deal sale consideration must be greater than zero.");
  }

  const brokerageBps = parseDecimalToScaledBigInt(input.brokerageRatePct, 2);
  if (brokerageBps <= BIGINT_ZERO || brokerageBps > BIGINT_10000) {
    throw new Error("Brokerage rate must be between 0.01% and 100%.");
  }

  const agentSplitBps = parseDecimalToScaledBigInt(input.agentSplitPct, 2);
  if (agentSplitBps < BIGINT_ZERO || agentSplitBps > BIGINT_10000) {
    throw new Error("Agent split % must be between 0% and 100%.");
  }
  const agencySplitBps = BIGINT_10000 - agentSplitBps;
  if (agentSplitBps + agencySplitBps !== BIGINT_10000) {
    throw new Error("Agent split and agency split must total 100%.");
  }

  const brokeragePaise = applyBasisPointsHalfUp(dealValuePaise, brokerageBps);
  const agentSplitPaise = applyBasisPointsHalfUp(brokeragePaise, agentSplitBps);
  const agencySharePaise = brokeragePaise - agentSplitPaise;

  let gstRatePctStr: string | null = null;
  let gstPaise: bigint | null = null;
  let cgstPaise: bigint | null = null;
  let sgstPaise: bigint | null = null;
  if (
    input.gstRatePct !== null &&
    input.gstRatePct !== undefined &&
    String(input.gstRatePct).trim() !== ""
  ) {
    const gstBps = parseDecimalToScaledBigInt(input.gstRatePct, 2);
    if (gstBps < BIGINT_ZERO || gstBps > BIGINT_2800) {
      throw new Error("GST rate % must be between 0% and 28%.");
    }
    gstRatePctStr = scaledToDecimalString(gstBps, 2);
    gstPaise = applyBasisPointsHalfUp(brokeragePaise, gstBps);
    cgstPaise = gstPaise / BIGINT_TWO;
    sgstPaise = gstPaise - cgstPaise;
  }

  let tdsRatePctStr: string | null = null;
  let tdsPaise: bigint | null = null;
  if (
    input.tdsRatePct !== null &&
    input.tdsRatePct !== undefined &&
    String(input.tdsRatePct).trim() !== ""
  ) {
    const tdsBps = parseDecimalToScaledBigInt(input.tdsRatePct, 2);
    if (tdsBps < BIGINT_ZERO || tdsBps > BIGINT_2000) {
      throw new Error("TDS rate % must be between 0% and 20%.");
    }
    tdsRatePctStr = scaledToDecimalString(tdsBps, 2);
    tdsPaise = applyBasisPointsHalfUp(brokeragePaise, tdsBps);
  }

  const netPayablePaise =
    brokeragePaise + (gstPaise ?? BIGINT_ZERO) - (tdsPaise ?? BIGINT_ZERO);

  return {
    dealValuePaise,
    brokeragePaise,
    agentSplitPctStr: scaledToDecimalString(agentSplitBps, 2),
    agencySplitPctStr: scaledToDecimalString(agencySplitBps, 2),
    agentSplitPaise,
    agencySharePaise,
    agentSplitDecimal: paiseToDecimalString(agentSplitPaise),
    agencyShareDecimal: paiseToDecimalString(agencySharePaise),
    gstRatePctStr,
    gstPaise,
    cgstPaise,
    sgstPaise,
    gstDecimal: gstPaise !== null ? paiseToDecimalString(gstPaise) : null,
    cgstDecimal: cgstPaise !== null ? paiseToDecimalString(cgstPaise) : null,
    sgstDecimal: sgstPaise !== null ? paiseToDecimalString(sgstPaise) : null,
    tdsRatePctStr,
    tdsPaise,
    tdsDecimal: tdsPaise !== null ? paiseToDecimalString(tdsPaise) : null,
    netPayablePaise,
    netPayableDecimal: paiseToDecimalString(netPayablePaise),
    brokerageDecimal: paiseToDecimalString(brokeragePaise),
  };
}
