import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { pathToFileURL } from "node:url";
import { BASELINE_LOST_REASONS } from "./baseline-data";
import { PLANS_CONFIG, paiseToInrNumber } from "../src/config/plans";

export interface BaselineSeedReport {
  lostReasons: { created: number; updated: number; unchanged: number };
  subscriptionPlans: {
    created: number;
    updated: number;
    unchanged: number;
    preservedSubscribed: string[];
  };
}

/**
 * Production-safe idempotent baseline seed.
 * - Upserts standard lookup rows (`LostReason`) and SaaS plan catalog (`SubscriptionPlan`)
 *   from `src/config/plans.ts`.
 * - Never deletes rows, never seeds demo tenants/users, and protects existing subscribers:
 *   if a `SubscriptionPlan` already has `Company` subscribers, its `price` is never overwritten.
 */
export async function runBaselineSeed(prisma: PrismaClient): Promise<BaselineSeedReport> {
  const report: BaselineSeedReport = {
    lostReasons: { created: 0, updated: 0, unchanged: 0 },
    subscriptionPlans: { created: 0, updated: 0, unchanged: 0, preservedSubscribed: [] },
  };

  for (const r of BASELINE_LOST_REASONS) {
    const existing = await prisma.lostReason.findUnique({
      where: { code: r.code },
      select: { id: true, label: true, displayOrder: true, isActive: true },
    });

    if (!existing) {
      await prisma.lostReason.create({
        data: {
          code: r.code,
          label: r.label,
          displayOrder: r.displayOrder,
          isActive: r.isActive,
        },
      });
      report.lostReasons.created += 1;
      continue;
    }

    if (
      existing.label !== r.label ||
      existing.displayOrder !== r.displayOrder ||
      existing.isActive !== r.isActive
    ) {
      await prisma.lostReason.update({
        where: { code: r.code },
        data: {
          label: r.label,
          displayOrder: r.displayOrder,
          isActive: r.isActive,
        },
      });
      report.lostReasons.updated += 1;
    } else {
      report.lostReasons.unchanged += 1;
    }
  }

  for (const plan of PLANS_CONFIG) {
    const targetPrice = paiseToInrNumber(plan.monthlyPricePaise);
    const existing = await prisma.subscriptionPlan.findUnique({
      where: { name: plan.name },
      select: {
        id: true,
        name: true,
        price: true,
        description: true,
        _count: { select: { companies: true } },
      },
    });

    if (!existing) {
      await prisma.subscriptionPlan.create({
        data: {
          name: plan.name,
          price: targetPrice,
          description: plan.description,
        },
      });
      report.subscriptionPlans.created += 1;
      continue;
    }

    const subscriberCount = existing._count.companies;
    if (subscriberCount > 0) {
      // Protect existing tenant subscriptions: never mutate grandfathered plan price in-place.
      const priceDiffers = existing.price !== targetPrice;
      if (priceDiffers) {
        report.subscriptionPlans.preservedSubscribed.push(
          `${plan.name} (${subscriberCount} tenant(s), kept price=${existing.price}, config=${targetPrice})`
        );
      }

      if (!existing.description && plan.description) {
        await prisma.subscriptionPlan.update({
          where: { id: existing.id },
          data: { description: plan.description },
        });
        report.subscriptionPlans.updated += 1;
      } else {
        report.subscriptionPlans.unchanged += 1;
      }
      continue;
    }

    if (existing.price !== targetPrice || existing.description !== plan.description) {
      await prisma.subscriptionPlan.update({
        where: { id: existing.id },
        data: {
          price: targetPrice,
          description: plan.description,
        },
      });
      report.subscriptionPlans.updated += 1;
    } else {
      report.subscriptionPlans.unchanged += 1;
    }
  }

  return report;
}

async function main() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL or DIRECT_URL is required to run baseline seed.");
  }

  const pool = new pg.Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    console.log("[seed] Running production-safe baseline lookup & plan seed...");
    const report = await runBaselineSeed(prisma);
    console.log("[seed] LostReason:", report.lostReasons);
    console.log("[seed] SubscriptionPlan:", report.subscriptionPlans);
    if (report.subscriptionPlans.preservedSubscribed.length > 0) {
      console.warn(
        "[seed] Preserved pricing on subscribed plans (create a new versioned plan tier if changing active subscriber prices):",
        report.subscriptionPlans.preservedSubscribed
      );
    }
    console.log("[seed] Baseline seed completed safely.");
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

const isEntrypoint =
  typeof process !== "undefined" &&
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  main().catch((err) => {
    console.error("[seed] Failed:", err);
    process.exit(1);
  });
}
