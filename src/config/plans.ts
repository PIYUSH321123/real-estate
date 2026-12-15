import { toJsonSafe } from "../lib/serialize";

export type SubscriptionPlanKey = "basic" | "pro" | "growth" | "enterprise";
export type SubscriptionPlanName = "Basic" | "Pro" | "Growth" | "Enterprise";

export interface PlanLimitsConfig {
  /** Maximum active CRM users per tenant (`null` = unlimited or TODO placeholder). */
  maxUsers: number | null;
  /** Maximum stored leads per tenant (`null` = unlimited or TODO placeholder). */
  maxLeads: number | null;
  /** Maximum listed properties per tenant (`null` = unlimited or TODO placeholder). */
  maxProperties: number | null;
  /** Maximum branch offices per tenant (`null` = unlimited or TODO placeholder). */
  maxBranches: number | null;
}

export interface PlanConfig {
  /** Stable plan slug/key used across config & seed scripts. */
  key: SubscriptionPlanKey;
  /** Unique `SubscriptionPlan.name` persisted in PostgreSQL. */
  name: SubscriptionPlanName;
  /**
   * Monthly price in INR paise (`BigInt`), e.g. `199900n` for ₹1,999/mo.
   * `0n` denotes a TODO placeholder; `null` denotes custom / Contact sales pricing.
   */
  monthlyPricePaise: bigint | null;
  /** True when pricing is custom ("Contact sales") instead of a self-serve monthly tariff. */
  isContactSales: boolean;
  /** Human-readable billing summary stored in `SubscriptionPlan.description`. */
  description: string;
  /** Plan usage limits (`null` values are placeholders awaiting commercial sign-off). */
  limits: PlanLimitsConfig;
  /** Plan capabilities/features list shown on billing screens. */
  features: string[];
}

export type SerializedPlanConfig = Omit<PlanConfig, "monthlyPricePaise"> & {
  monthlyPricePaise: number | string | null;
  monthlyPriceInr: number;
  priceDisplay: string;
};

/**
 * Single source of truth for Real Estate CRM SaaS subscription plans.
 *
 * TODO (Before Launch): Fill in commercial pricing (`monthlyPricePaise` as BigInt paise),
 * tenant resource `limits`, and finalized `features` for each tier, then run `npm run seed`.
 * Note: Never invent production pricing; keep `0n` / `null` until commercials are approved.
 */
export const PLANS_CONFIG: readonly PlanConfig[] = [
  {
    key: "basic",
    name: "Basic",
    // TODO: Set actual Basic monthly price in paise (e.g. BigInt(inrAmount) * BigInt(100))
    monthlyPricePaise: BigInt(0),
    isContactSales: false,
    description:
      "TODO: Set Basic tier billing summary (core lead pipeline & single-branch CRM).",
    limits: {
      // TODO: Set Basic tier seat/record limits
      maxUsers: null,
      maxLeads: null,
      maxProperties: null,
      maxBranches: null,
    },
    features: [
      // TODO: Replace with approved Basic tier commercial feature list
      "TODO: Configure Basic tier inclusions",
    ],
  },
  {
    key: "pro",
    name: "Pro",
    // TODO: Set actual Pro monthly price in paise
    monthlyPricePaise: BigInt(0),
    isContactSales: false,
    description:
      "TODO: Set Pro tier billing summary (multi-agent team workflows & telephony/WhatsApp).",
    limits: {
      // TODO: Set Pro tier seat/record limits
      maxUsers: null,
      maxLeads: null,
      maxProperties: null,
      maxBranches: null,
    },
    features: [
      // TODO: Replace with approved Pro tier commercial feature list
      "TODO: Configure Pro tier inclusions",
    ],
  },
  {
    key: "growth",
    name: "Growth",
    // TODO: Set actual Growth monthly price in paise
    monthlyPricePaise: BigInt(0),
    isContactSales: false,
    description:
      "TODO: Set Growth tier billing summary (multi-branch brokerage, AI voice & analytics).",
    limits: {
      // TODO: Set Growth tier seat/record limits
      maxUsers: null,
      maxLeads: null,
      maxProperties: null,
      maxBranches: null,
    },
    features: [
      // TODO: Replace with approved Growth tier commercial feature list
      "TODO: Configure Growth tier inclusions",
    ],
  },
  {
    key: "enterprise",
    name: "Enterprise",
    monthlyPricePaise: null,
    isContactSales: true,
    description:
      "Custom enterprise deployment with dedicated onboarding, SLA, and volume limits (Contact sales).",
    limits: {
      // TODO: Confirm custom/SLA bounds for Enterprise contracts
      maxUsers: null,
      maxLeads: null,
      maxProperties: null,
      maxBranches: null,
    },
    features: [
      // TODO: Replace with approved Enterprise tier commercial feature list
      "Contact sales for custom limits & SLA",
    ],
  },
] as const;

export const PLAN_NAME_BY_KEY: Record<SubscriptionPlanKey, SubscriptionPlanName> = {
  basic: "Basic",
  pro: "Pro",
  growth: "Growth",
  enterprise: "Enterprise",
};

export function getPlanConfigByName(name: string | null | undefined): PlanConfig | undefined {
  if (!name) return undefined;
  const normalized = name.trim().toLowerCase();
  return PLANS_CONFIG.find((p) => p.key === normalized || p.name.toLowerCase() === normalized);
}

/**
 * Converts a paise BigInt amount into decimal INR `number` for the existing `SubscriptionPlan.price` Float column.
 * Returns `0` for `null` ("Contact sales") or unset `0n` placeholders.
 */
export function paiseToInrNumber(paise: bigint | null): number {
  if (paise === null || paise <= BigInt(0)) {
    return 0;
  }
  const hundred = BigInt(100);
  const rupees = paise / hundred;
  const remainderPaise = paise % hundred;
  return Number(rupees) + Number(remainderPaise) / 100;
}

export function formatPlanPriceDisplay(
  plan: Pick<PlanConfig, "isContactSales" | "monthlyPricePaise">,
  dbPriceInr?: number | null
): string {
  if (plan.isContactSales) {
    return "Contact sales";
  }
  const effectiveInr =
    dbPriceInr !== undefined && dbPriceInr !== null && dbPriceInr > 0
      ? dbPriceInr
      : paiseToInrNumber(plan.monthlyPricePaise);

  if (effectiveInr <= 0) {
    return "Pricing TBD (TODO)";
  }

  return `${new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(effectiveInr)}/mo`;
}

export function serializePlanConfig(
  plan: PlanConfig,
  dbPriceInr?: number | null
): SerializedPlanConfig {
  const monthlyPriceInr =
    dbPriceInr !== undefined && dbPriceInr !== null
      ? dbPriceInr
      : paiseToInrNumber(plan.monthlyPricePaise);

  return toJsonSafe({
    ...plan,
    monthlyPriceInr,
    priceDisplay: formatPlanPriceDisplay(plan, dbPriceInr),
  }) as unknown as SerializedPlanConfig;
}
