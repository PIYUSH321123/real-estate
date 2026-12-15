import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { BASELINE_LOST_REASONS } from "../prisma/baseline-data";
import { PLANS_CONFIG } from "../src/config/plans";

export interface LookupVerificationResult {
  ok: boolean;
  missingLostReasons: string[];
  inactiveLostReasons: string[];
  missingPlans: string[];
}

/**
 * Read-only startup/CLI verification check reporting missing or inactive baseline lookup rows.
 */
export async function verifyBaselineLookups(
  prisma: PrismaClient
): Promise<LookupVerificationResult> {
  const [lostReasons, plans] = await Promise.all([
    prisma.lostReason.findMany({
      select: { code: true, isActive: true },
    }),
    prisma.subscriptionPlan.findMany({
      select: { name: true },
    }),
  ]);

  const reasonByCode = new Map(lostReasons.map((r) => [r.code, r]));
  const missingLostReasons: string[] = [];
  const inactiveLostReasons: string[] = [];

  for (const expected of BASELINE_LOST_REASONS) {
    const found = reasonByCode.get(expected.code);
    if (!found) {
      missingLostReasons.push(expected.code);
    } else if (!found.isActive) {
      inactiveLostReasons.push(expected.code);
    }
  }

  const planNames = new Set(plans.map((p) => p.name));
  const missingPlans = PLANS_CONFIG.map((p) => p.name).filter((name) => !planNames.has(name));

  return {
    ok: missingLostReasons.length === 0 && missingPlans.length === 0,
    missingLostReasons,
    inactiveLostReasons,
    missingPlans,
  };
}

async function main() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("[verify:lookups] DATABASE_URL or DIRECT_URL is missing.");
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const result = await verifyBaselineLookups(prisma);
    if (result.missingLostReasons.length > 0) {
      console.error("[verify:lookups] Missing LostReason codes:", result.missingLostReasons);
    }
    if (result.inactiveLostReasons.length > 0) {
      console.warn("[verify:lookups] Inactive LostReason codes:", result.inactiveLostReasons);
    }
    if (result.missingPlans.length > 0) {
      console.error("[verify:lookups] Missing SubscriptionPlan tiers:", result.missingPlans);
    }

    if (!result.ok) {
      console.error("[verify:lookups] Lookup verification FAILED. Run `npm run seed` to populate missing baseline rows.");
      process.exit(1);
    }

    console.log(
      `[verify:lookups] OK — all ${BASELINE_LOST_REASONS.length} LostReason codes and ${PLANS_CONFIG.length} SubscriptionPlan tiers are present.`
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

if (
  typeof process !== "undefined" &&
  typeof process.argv[1] === "string" &&
  process.argv[1].endsWith("verify-baseline-lookups.ts")
) {
  main().catch((err) => {
    console.error("[verify:lookups] Error:", err);
    process.exit(1);
  });
}
