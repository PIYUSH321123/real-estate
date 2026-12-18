import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/index";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";
import { generateUuid, generateUniqueSlug } from "../src/lib/utils/slugify";
import {
  buildDemoCallLogs,
  buildDemoLeads,
  buildDemoSiteVisits,
} from "../src/lib/demo/demo-dataset";

// Strict production safeguard — demo data must never be seeded in production.
if (process.env.NODE_ENV === "production") {
  console.error("Blocked: `npm run seed:demo` can only be executed in non-production environments.");
  process.exit(1);
}

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("[seed:demo] Seeding development demo dataset...");

  const demoTenantSlug = process.env.DEMO_COMPANY_SLUG || "gharsetu-demo";
  const demoPassword = process.env.DEMO_USER_PASSWORD || "demo@realestate123";
  const hashedPassword = await bcrypt.hash(demoPassword, 10);

  // 1. Demo Agency
  const company = await prisma.company.upsert({
    where: { slug: demoTenantSlug },
    update: {
      name: "Gharsetu Demo Realty",
      email: "demo@example.com",
      phone: "+91 98200 11001",
      reraId: "MAHARERA/P52100012345",
      status: "Active",
    },
    create: {
      id: generateUuid(),
      name: "Gharsetu Demo Realty",
      slug: demoTenantSlug,
      email: "demo@example.com",
      phone: "+91 98200 11001",
      reraId: "MAHARERA/P52100012345",
      status: "Active",
    },
  });

  // 2. Demo Team Members (with unique editable mini-site slugs)
  const demoTeam = [
    {
      name: "Vikram Malhotra",
      email: "vikram.malhotra@demo.local",
      role: "ADMIN" as const,
      address: "Baner Hub, Pune",
      miniSiteSlug: "vikram-malhotra",
    },
    {
      name: "Rajesh Varma",
      email: "rajesh.varma@demo.local",
      role: "SALES_MANAGER" as const,
      address: "Baner Branch, Pune",
      miniSiteSlug: "rajesh-varma",
    },
    {
      name: "Sameer Khan",
      email: "sameer.khan@demo.local",
      role: "SALES_AGENT" as const,
      address: "Wakad Branch, Pune",
      miniSiteSlug: "sameer-khan",
    },
    {
      name: "Anita Rao",
      email: "anita.rao@demo.local",
      role: "TELECALLER" as const,
      address: "Central Desk, Pune",
      miniSiteSlug: "anita-rao",
    },
    {
      name: "Pooja Iyer",
      email: "pooja.iyer@demo.local",
      role: "MARKETING" as const,
      address: "Growth Studio, Pune",
      miniSiteSlug: "pooja-iyer",
    },
    {
      name: "Amit Deshmukh",
      email: "amit.deshmukh@demo.local",
      role: "CHANNEL_PARTNER" as const,
      address: "Kharadi Partner Desk",
      miniSiteSlug: "amit-deshmukh",
    },
  ];

  const existingUserSlugs = new Set<string>();
  for (const member of demoTeam) {
    const slug = generateUniqueSlug(member.miniSiteSlug, existingUserSlugs, "advisor");
    existingUserSlugs.add(slug);

    await prisma.user.upsert({
      where: { email: member.email },
      update: {
        name: member.name,
        role: member.role,
        address: member.address,
        companyId: company.id,
        miniSiteSlug: slug,
      },
      create: {
        id: generateUuid(),
        name: member.name,
        email: member.email,
        password: hashedPassword,
        role: member.role,
        address: member.address,
        companyId: company.id,
        miniSiteSlug: slug,
        miniSiteTemplate: "Clean",
      },
    });
  }

  // 3. Demo Properties (UUIDs + unique slugs)
  const demoProperties = [
    {
      title: "Skyline Heights",
      locality: "Baner",
      city: "Pune",
      bhk: "3 BHK",
      pricePaise: BigInt(1450000000),
      priceDisplay: "₹1.45 Cr",
      carpetAreaSqft: 1280,
      reraId: "P52100024890",
      status: "Ready",
      type: "Apartment",
      builder: "Skyline Developers",
      possessionDate: "Immediate",
      imageUrl: "/properties/skyline-1.jpg",
      furnishing: "Semi-furnished",
      amenities: ["Swimming Pool", "Clubhouse", "2 Car Parks", "Gym"],
      description: "High-rise 3 BHK apartment near Baner-Pashan link road.",
      isShared: true,
      coBrokeSplit: "50-50",
    },
    {
      title: "Green Acres",
      locality: "Wakad",
      city: "Pune",
      bhk: "2 BHK",
      pricePaise: BigInt(820000000),
      priceDisplay: "₹82 L",
      carpetAreaSqft: 950,
      reraId: "P52100031245",
      status: "Under construction",
      type: "Apartment",
      builder: "Greenfield Realty",
      possessionDate: "Dec 2027",
      imageUrl: "/properties/green-1.jpg",
      furnishing: "Unfurnished",
      amenities: ["EV Charging Station", "Kids Play Park", "Jogging Track"],
      description: "Smart lifestyle homes in Wakad close to Hinjewadi Phase 1.",
      isShared: false,
    },
    {
      title: "Orchid Villas",
      locality: "Kharadi",
      city: "Pune",
      bhk: "4 BHK Villa",
      pricePaise: BigInt(3200000000),
      priceDisplay: "₹3.2 Cr",
      carpetAreaSqft: 2400,
      reraId: "P52100019876",
      status: "Ready",
      type: "Villa",
      builder: "Orchid Builders",
      possessionDate: "Immediate",
      imageUrl: "/properties/orchid-1.jpg",
      furnishing: "Fully-furnished",
      amenities: ["Private Garden", "Rooftop Deck", "Clubhouse", "3 Car Parks"],
      description: "Gated villa community with private garden and clubhouse.",
      isShared: true,
      coBrokeSplit: "60-40",
    },
    {
      title: "Lake View Plots",
      locality: "Lonavala",
      city: "Pune Rural",
      bhk: "Plot",
      pricePaise: BigInt(600000000),
      priceDisplay: "₹60 L",
      carpetAreaSqft: 1500,
      reraId: "P52100041289",
      status: "Available",
      type: "Plot",
      builder: "Sahyadri Estates",
      possessionDate: "Immediate Registry",
      imageUrl: "/properties/lake-1.jpg",
      amenities: ["NA Sanctioned", "Gated Security", "Internal Tar Road"],
      description: "NA sanctioned residential plots overlooking Pavna basin.",
      isShared: false,
    },
    {
      title: "Metro Square",
      locality: "Hinjewadi",
      city: "Pune",
      bhk: "Commercial Shop",
      pricePaise: BigInt(950000000),
      priceDisplay: "₹95 L",
      carpetAreaSqft: 420,
      reraId: "P52100038910",
      status: "Ready",
      type: "Commercial",
      builder: "Metro Group",
      possessionDate: "Ready for fitouts",
      imageUrl: "/properties/metro-1.jpg",
      amenities: ["High Footfall", "Glass Facade", "24/7 Power"],
      description: "Retail storefront on the main IT park arterial road.",
      isShared: true,
      coBrokeSplit: "50-50",
    },
    {
      title: "Riverside 1BHK",
      locality: "Hadapsar",
      city: "Pune",
      bhk: "1 BHK",
      pricePaise: BigInt(480000000),
      priceDisplay: "₹48 L",
      carpetAreaSqft: 560,
      reraId: "P52100027533",
      status: "Ready",
      type: "Apartment",
      builder: "Kalyani Developers",
      possessionDate: "Ready to move",
      imageUrl: "/properties/river-1.jpg",
      furnishing: "Unfurnished",
      amenities: ["River View", "Gymnasium", "Community Hall"],
      description: "Compact living close to Magarpatta City and SP Infocity.",
      isShared: false,
    },
  ];

  const existingPropSlugs = new Set<string>();
  for (const prop of demoProperties) {
    const slug = generateUniqueSlug(prop.title, existingPropSlugs, "property");
    existingPropSlugs.add(slug);

    const existing = await prisma.property.findFirst({
      where: { companyId: company.id, title: prop.title },
    });
    if (!existing) {
      await prisma.property.create({
        data: {
          id: generateUuid(),
          companyId: company.id,
          slug,
          ...prop,
        },
      });
    } else if (!existing.slug) {
      await prisma.property.update({
        where: { id: existing.id },
        data: { slug },
      });
    }
  }

  // 4. Demo Leads (30 leads across all canonical stages, tagged [DEMO])
  const demoLeads = buildDemoLeads(30);
  const seededLeadByMobile = new Map<string, string>();

  for (const lead of demoLeads) {
    const savedLead = await prisma.lead.upsert({
      where: {
        companyId_mobile: {
          companyId: company.id,
          mobile: lead.mobile,
        },
      },
      update: {
        name: lead.name,
        status: lead.status,
        budgetPaise: lead.budgetPaise,
        budgetDisplay: lead.budgetDisplay,
        notes: lead.notes,
      },
      create: {
        id: generateUuid(),
        companyId: company.id,
        ...lead,
      },
    });
    seededLeadByMobile.set(lead.mobile, savedLead.id);
  }

  // 4b. Demo Site Visits (linked to seeded demo properties & leads)
  const dbProps = await prisma.property.findMany({
    where: { companyId: company.id },
    select: { id: true, title: true },
  });
  const propIdByTitle = new Map(dbProps.map((p) => [p.title, p.id]));
  const demoVisits = buildDemoSiteVisits(demoLeads);

  for (const v of demoVisits) {
    const leadId = seededLeadByMobile.get(v.leadMobile);
    const propertyId = propIdByTitle.get(v.propertyTitle);
    if (!leadId || !propertyId) continue;

    const existingVisit = await prisma.siteVisit.findFirst({
      where: {
        companyId: company.id,
        leadId,
        propertyId,
      },
      select: { id: true },
    });
    if (!existingVisit) {
      await prisma.siteVisit.create({
        data: {
          id: generateUuid(),
          companyId: company.id,
          leadId,
          propertyId,
          agentName: v.agentName,
          scheduledDate: v.scheduledDate,
          scheduledTime: v.scheduledTime,
          status: v.status,
          clientFeedback: v.clientFeedback,
        },
      });
    }
  }

  // 4c. Demo Call Logs (idempotent via unique callSid)
  const demoCalls = buildDemoCallLogs(demoLeads);
  for (const call of demoCalls) {
    const leadId = seededLeadByMobile.get(call.leadMobile) || null;
    await prisma.callLog.upsert({
      where: { callSid: call.callSid },
      update: {
        status: call.status,
        summary: call.summary,
        duration: call.duration,
      },
      create: {
        id: generateUuid(),
        companyId: company.id,
        leadId,
        callSid: call.callSid,
        callerNumber: call.leadMobile,
        callerName: call.callerName,
        direction: call.direction,
        duration: call.duration,
        status: call.status,
        autoAction: call.autoAction,
        summary: call.summary,
        agentName: call.agentName,
      },
    });
  }

  // 5. Standard Lost Reasons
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
      update: {},
      create: {
        id: generateUuid(),
        code: r.code,
        label: r.label,
        displayOrder: r.displayOrder,
        isActive: true,
      },
    });
  }

  console.log(`[seed:demo] Completed for company "${company.slug}".`);
}

main()
  .catch((e) => {
    console.error("[seed:demo] Failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
