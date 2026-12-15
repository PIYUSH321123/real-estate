import db from "@/lib/db";
import { toJsonSafe } from "@/lib/serialize";
import {
  formatPlanPriceDisplay,
  getPlanConfigByName,
  PLANS_CONFIG,
  type PlanLimitsConfig,
} from "@/config/plans";

export interface AdminCompanySummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  staff: number;
  leadsCount: number;
  propertiesCount: number;
  siteVisitsCount: number;
  planName: string | null;
  planPrice: number;
  createdAt: string;
  accessConfig: {
    leadManagement: boolean;
    activityManagement: boolean;
    marketing: boolean;
    appointments: boolean;
    billing: boolean;
  };
}

/**
 * Aggregates platform-wide real estate agency metrics and module access configs for the Super Admin panel.
 */
export async function getSuperAdminDashboardData() {
  try {
    const companies = await db.company.findMany({
      include: {
        accessConfig: true,
        subscriptionPlan: true,
        _count: {
          select: {
            users: true,
            leads: true,
            properties: true,
            siteVisits: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return {
      success: true,
      companies: companies.map<AdminCompanySummary>((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        status: c.status,
        staff: c._count.users,
        leadsCount: c._count.leads,
        propertiesCount: c._count.properties,
        siteVisitsCount: c._count.siteVisits,
        planName: c.subscriptionPlan?.name ?? null,
        planPrice: c.subscriptionPlan?.price ?? 0,
        createdAt: c.createdAt.toISOString(),
        accessConfig: {
          leadManagement: c.accessConfig?.leadManagement ?? false,
          activityManagement: c.accessConfig?.activityManagement ?? false,
          marketing: c.accessConfig?.marketing ?? false,
          appointments: c.accessConfig?.appointments ?? false,
          billing: c.accessConfig?.billing ?? false,
        },
      })),
    };
  } catch (error) {
    console.warn("Database error for Super Admin Panel:", (error as Error)?.message || error);
    return {
      success: false,
      companies: [] as AdminCompanySummary[],
    };
  }
}

/**
 * Fetches live subscription plans and tenant subscription assignments from PostgreSQL.
 */
export async function getAdminSubscriptionsData() {
  try {
    const [plans, companies] = await Promise.all([
      db.subscriptionPlan.findMany({
        include: {
          _count: { select: { companies: true } },
        },
        orderBy: { price: "asc" },
      }),
      db.company.findMany({
        include: {
          subscriptionPlan: true,
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const tierOrder = new Map<string, number>(
      PLANS_CONFIG.map((cfg, idx) => [cfg.name.toLowerCase(), idx])
    );

    const sortedPlans = [...plans].sort((a, b) => {
      const aRank = tierOrder.get(a.name.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
      const bRank = tierOrder.get(b.name.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
      if (aRank !== bRank) return aRank - bRank;
      return a.price - b.price;
    });

    const mappedPlans = sortedPlans.map((p) => {
      const config = getPlanConfigByName(p.name);
      const isContactSales = config?.isContactSales ?? false;
      const pricePaise: bigint | null = isContactSales
        ? null
        : p.price > 0
        ? BigInt(Math.round(p.price * 100))
        : config?.monthlyPricePaise ?? BigInt(0);

      const defaultLimits: PlanLimitsConfig = {
        maxUsers: null,
        maxLeads: null,
        maxProperties: null,
        maxBranches: null,
      };

      return {
        id: p.id,
        key: config?.key ?? p.name.toLowerCase(),
        name: p.name,
        price: p.price,
        monthlyPricePaise: pricePaise,
        isContactSales,
        priceDisplay: config
          ? formatPlanPriceDisplay(config, p.price)
          : p.price > 0
          ? `${p.price}/mo`
          : "Pricing TBD",
        description: p.description ?? config?.description ?? null,
        limits: config?.limits ?? defaultLimits,
        features: config?.features ?? [],
        tenantCount: p._count.companies,
      };
    });

    const mappedSubscriptions = companies.map((c) => {
      const config = getPlanConfigByName(c.subscriptionPlan?.name);
      const dbPrice = c.subscriptionPlan?.price ?? 0;
      return {
        id: c.id,
        companyName: c.name,
        companySlug: c.slug,
        status: c.status,
        planName: c.subscriptionPlan?.name ?? "Unassigned",
        monthlyPrice: dbPrice,
        monthlyPriceDisplay: config
          ? formatPlanPriceDisplay(config, dbPrice)
          : dbPrice > 0
          ? `INR ${dbPrice}/mo`
          : "—",
        activeSince: c.createdAt.toISOString(),
        renewalDate: c.subscriptionRenewalDate ? c.subscriptionRenewalDate.toISOString() : null,
      };
    });

    return toJsonSafe({
      plans: mappedPlans,
      subscriptions: mappedSubscriptions,
    });
  } catch (error) {
    console.warn("Database error loading subscriptions:", (error as Error)?.message || error);
    return { plans: [], subscriptions: [] };
  }
}

/**
 * Toggles a specific module access flag for a company.
 */
export async function toggleClinicModule(companyId: string, moduleKey: string, enabled: boolean) {
  await db.companyAccessConfig.upsert({
    where: { companyId },
    update: { [moduleKey]: enabled },
    create: { companyId, [moduleKey]: enabled },
  });
}

/**
 * Updates an organization's active/suspended status.
 */
export async function updateClinicStatus(companyId: string, status: string) {
  await db.company.update({
    where: { id: companyId },
    data: { status },
  });
}
