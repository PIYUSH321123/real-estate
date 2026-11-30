import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/index";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Seeding Supabase database for Gharsetu Real Estate...");

  // 1. Create or update the Company
  const company = await prisma.company.upsert({
    where: { slug: "gharsetu" },
    update: {
      name: "Gharsetu Real Estate",
      email: "contact@gharsetu.com",
      phone: "+91 98200 11001",
      reraId: "MAHARERA/P52100012345",
      status: "Active",
    },
    create: {
      name: "Gharsetu Real Estate",
      slug: "gharsetu",
      email: "contact@gharsetu.com",
      phone: "+91 98200 11001",
      reraId: "MAHARERA/P52100012345",
      status: "Active",
    },
  });
  console.log(`Company ready: ${company.name} (${company.id})`);

  // 2. Default password hash for initial users
  const hashedPassword = await bcrypt.hash("realestate@123", 10);

  // 3. Team members
  const team = [
    {
      name: "Vikram Malhotra",
      email: "vikram.malhotra@gharsetu.com",
      role: "ADMIN" as const,
      address: "HQ - Baner, Pune",
    },
    {
      name: "Rajesh Varma",
      email: "rajesh.varma@gharsetu.com",
      role: "SALES_MANAGER" as const,
      address: "Baner branch, Pune",
    },
    {
      name: "Sameer Khan",
      email: "sameer.khan@gharsetu.com",
      role: "SALES_AGENT" as const,
      address: "Wakad branch, Pune",
    },
    {
      name: "Anita Rao",
      email: "anita.rao@gharsetu.com",
      role: "TELECALLER" as const,
      address: "Pune Central Hub",
    },
    {
      name: "Pooja Iyer",
      email: "pooja.iyer@gharsetu.com",
      role: "MARKETING" as const,
      address: "HQ - Baner, Pune",
    },
    {
      name: "Amit Deshmukh",
      email: "amit.deshmukh@gharsetu.com",
      role: "CHANNEL_PARTNER" as const,
      address: "Kharadi Partner Desk",
    },
  ];

  for (const member of team) {
    const user = await prisma.user.upsert({
      where: { email: member.email },
      update: {
        name: member.name,
        role: member.role,
        address: member.address,
        companyId: company.id,
      },
      create: {
        name: member.name,
        email: member.email,
        password: hashedPassword,
        role: member.role,
        address: member.address,
        companyId: company.id,
      },
    });
    console.log(`User ready: ${user.name} (${user.role})`);
  }

  // 4. Initial Properties
  const properties = [
    {
      title: "Skyline Heights",
      locality: "Baner",
      bhk: "3 BHK",
      pricePaise: BigInt(1450000000), // 1.45 Cr in paise
      priceDisplay: "₹1.45 Cr",
      carpetAreaSqft: 1280,
      reraId: "P52100024890",
      furnishing: "Semi-furnished",
      isShared: true,
      coBrokeSplit: "50-50",
    },
    {
      title: "Green Acres",
      locality: "Wakad",
      bhk: "2 BHK",
      pricePaise: BigInt(820000000), // 82 L in paise
      priceDisplay: "₹82 L",
      carpetAreaSqft: 950,
      reraId: "P52100031245",
      furnishing: "Unfurnished",
      isShared: false,
    },
    {
      title: "Orchid Villas",
      locality: "Kharadi",
      bhk: "4 BHK Villa",
      pricePaise: BigInt(3200000000), // 3.2 Cr in paise
      priceDisplay: "₹3.2 Cr",
      carpetAreaSqft: 2400,
      reraId: "P52100019876",
      furnishing: "Fully-furnished",
      isShared: true,
      coBrokeSplit: "60-40",
    },
    {
      title: "Lake View Plots",
      locality: "Lonavala",
      bhk: "Plot",
      pricePaise: BigInt(600000000), // 60 L in paise
      priceDisplay: "₹60 L",
      carpetAreaSqft: 1500,
      reraId: "P52100041289",
      isShared: false,
    },
    {
      title: "Metro Square",
      locality: "Hinjewadi",
      bhk: "Commercial Shop",
      pricePaise: BigInt(950000000), // 95 L in paise
      priceDisplay: "₹95 L",
      carpetAreaSqft: 420,
      reraId: "P52100038910",
      isShared: true,
      coBrokeSplit: "50-50",
    },
    {
      title: "Riverside 1BHK",
      locality: "Hadapsar",
      bhk: "1 BHK",
      pricePaise: BigInt(480000000), // 48 L in paise
      priceDisplay: "₹48 L",
      carpetAreaSqft: 560,
      reraId: "P52100027533",
      furnishing: "Unfurnished",
      isShared: false,
    },
  ];

  for (const prop of properties) {
    const existing = await prisma.property.findFirst({
      where: { companyId: company.id, title: prop.title },
    });
    if (!existing) {
      await prisma.property.create({
        data: {
          ...prop,
          companyId: company.id,
        },
      });
      console.log(`Property created: ${prop.title} (${prop.locality})`);
    } else {
      console.log(`Property already exists: ${prop.title}`);
    }
  }

  // 5. Initial Lost Reasons
  const lostReasons = [
    { code: "BUDGET", label: "Price too high / Out of budget", displayOrder: 10 },
    { code: "LOCATION", label: "Location / Connectivity issue", displayOrder: 20 },
    { code: "TIMELINE", label: "Possession timeline delayed", displayOrder: 30 },
    { code: "COMPETITOR", label: "Bought from competitor", displayOrder: 40 },
    { code: "FINANCE", label: "Loan eligibility / Financial issue", displayOrder: 50 },
    { code: "DROPPED", label: "Dropped property purchase plan", displayOrder: 60 },
  ];

  for (const r of lostReasons) {
    const existing = await prisma.lostReason.findFirst({
      where: { code: r.code },
    });
    if (!existing) {
      await prisma.lostReason.create({
        data: {
          code: r.code,
          label: r.label,
          displayOrder: r.displayOrder,
          isActive: true,
        },
      });
      console.log(`Lost reason created: ${r.label}`);
    }
  }

  console.log("Supabase database seeding completed successfully!");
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
