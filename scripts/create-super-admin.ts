import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import bcrypt from "bcryptjs";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/index";

const PLATFORM_MODULES = [
  "COMPANIES",
  "PROJECTS",
  "USERS",
  "STAFF",
  "PATIENTS",
  "APPOINTMENTS",
  "BILLING",
  "MARKETING",
  "LEAD_MANAGEMENT",
  "ACTIVITY_MANAGEMENT",
  "INTEGRATIONS",
  "ANALYTICS",
  "SETTINGS",
  "SYSTEM",
] as const;

const PLATFORM_ACTIONS = ["CREATE", "READ", "UPDATE", "DELETE", "MANAGE", "ALL"] as const;

async function promptHiddenPassword(promptText: string): Promise<string> {
  if (!input.isTTY) {
    const rl = readline.createInterface({ input, output });
    try {
      return await rl.question(promptText);
    } finally {
      rl.close();
    }
  }

  return await new Promise((resolve) => {
    output.write(promptText);
    let value = "";
    const wasRaw = input.isRaw;
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");

    const onData = (char: string) => {
      if (char === "\r" || char === "\n" || char === "\u0004") {
        input.setRawMode(Boolean(wasRaw));
        input.pause();
        input.removeListener("data", onData);
        output.write("\n");
        resolve(value);
      } else if (char === "\u0003") {
        input.setRawMode(Boolean(wasRaw));
        output.write("\n");
        process.exit(1);
      } else if (char === "\u007f" || char === "\b") {
        if (value.length > 0) {
          value = value.slice(0, -1);
          output.write("\b \b");
        }
      } else {
        value += char;
        output.write("*");
      }
    };

    input.on("data", onData);
  });
}

async function main() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("ERROR: DIRECT_URL or DATABASE_URL must be set in .env");
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  const rl = readline.createInterface({ input, output });

  try {
    console.log("=== Create Platform Super Admin ===");
    const rawName = (await rl.question("Full name: ")).trim();
    const rawEmail = (await rl.question("Admin email: ")).trim().toLowerCase();
    rl.close();

    if (rawName.length < 2) {
      console.error("ERROR: Name must be at least 2 characters.");
      process.exit(1);
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      console.error("ERROR: Enter a valid email address.");
      process.exit(1);
    }

    const password = await promptHiddenPassword("Password (min 12 chars): ");
    if (password.length < 12) {
      console.error("ERROR: Password must be at least 12 characters long.");
      process.exit(1);
    }

    const confirmPassword = await promptHiddenPassword("Confirm password: ");
    if (password !== confirmPassword) {
      console.error("ERROR: Passwords do not match.");
      process.exit(1);
    }

    const existingUser = await prisma.platformUser.findUnique({
      where: { email: rawEmail },
    });
    if (existingUser) {
      console.error("ERROR: A platform user with this email already exists.");
      process.exit(1);
    }

    let superAdminRole = await prisma.platformRole.findFirst({
      where: { name: "SUPER_ADMIN" },
    });
    if (!superAdminRole) {
      superAdminRole = await prisma.platformRole.create({
        data: {
          name: "SUPER_ADMIN",
          description: "Super Administrator with unrestricted access to all platform features",
        },
      });
    }

    const existingPerms = await prisma.platformPermission.findMany();
    const existingPermKeys = new Set(existingPerms.map((p) => `${p.module}:${p.action}`));
    const missingPerms: Array<{ module: string; action: string }> = [];
    for (const mod of PLATFORM_MODULES) {
      for (const act of PLATFORM_ACTIONS) {
        if (!existingPermKeys.has(`${mod}:${act}`)) {
          missingPerms.push({ module: mod, action: act });
        }
      }
    }
    if (missingPerms.length > 0) {
      await prisma.platformPermission.createMany({
        data: missingPerms,
        skipDuplicates: true,
      });
    }

    const allPerms = await prisma.platformPermission.findMany();
    const existingRolePerms = await prisma.platformRolePermission.findMany({
      where: { roleId: superAdminRole.id },
    });
    const linkedIds = new Set(existingRolePerms.map((rp) => rp.permissionId));
    const missingLinks = allPerms
      .filter((p) => !linkedIds.has(p.id))
      .map((p) => ({ roleId: superAdminRole!.id, permissionId: p.id }));
    if (missingLinks.length > 0) {
      await prisma.platformRolePermission.createMany({
        data: missingLinks,
        skipDuplicates: true,
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const created = await prisma.platformUser.create({
      data: {
        name: rawName,
        email: rawEmail,
        password: hashedPassword,
        roleId: superAdminRole.id,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
      },
    });

    console.log(`Super Admin created successfully: ${created.email} (ID: ${created.id})`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to create super admin:", err);
  process.exit(1);
});
