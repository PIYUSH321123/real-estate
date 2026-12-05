import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/index";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { generateUuid } from "../src/lib/utils/slugify";

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

/**
 * Production-safe baseline seed: creates standard enum/lookup rows (LostReason) only.
 * Demo agencies, team members, properties, and leads belong in `prisma/seed-demo.ts`.
 */
async function main() {
  console.log("Running baseline lookup seed...");

  const lostReasons = [
    { code: "BUDGET", label: "Price too high / Out of budget", displayOrder: 10 },
    { code: "LOCATION", label: "Location / Connectivity issue", displayOrder: 20 },
    { code: "TIMELINE", label: "Possession timeline delayed", displayOrder: 30 },
    { code: "COMPETITOR", label: "Bought from competitor", displayOrder: 40 },
    { code: "FINANCE", label: "Loan eligibility / Financial issue", displayOrder: 50 },
    { code: "DROPPED", label: "Dropped property purchase plan", displayOrder: 60 },
  ];

  for (const r of lostReasons) {
    await prisma.lostReason.upsert({
      where: { code: r.code },
      update: { label: r.label, displayOrder: r.displayOrder },
      create: {
        id: generateUuid(),
        code: r.code,
        label: r.label,
        displayOrder: r.displayOrder,
        isActive: true,
      },
    });
  }

  console.log("Baseline lookup seed completed.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
