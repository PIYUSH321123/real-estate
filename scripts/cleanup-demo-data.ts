import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { pathToFileURL } from "node:url";
import { PrismaClient } from "../src/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

export const DEMO_COMPANY_SLUG = "gharsetu-demo";
export const DEMO_USER_EMAIL_SUFFIX = "@demo.local";

export interface CleanupCounts {
  exercisePrescription: number;
  session: number;
  treatmentPlan: number;
  enquiry: number;
  crmActivity: number;
  chatterMessage: number;
  leadActivity: number;
  siteVisit: number;
  deal: number;
  followUpTask: number;
  loanApplication: number;
  callLog: number;
  whatsAppMessage: number;
  integration: number;
  lead: number;
  patient: number;
  campaign: number;
  project: number;
  contact: number;
  property: number;
  exercise: number;
  complianceLog: number;
  consent: number;
  optOut: number;
  dndEntry: number;
  auditLog: number;
  notification: number;
  coBrokingListing: number;
  documentRecord: number;
  referral: number;
  numberRoute: number;
  companyAccessConfig: number;
  user: number;
  branch: number;
  company: number;
}

export interface CleanupDemoResult {
  executed: boolean;
  empty: boolean;
  matchedCompany: { id: string; slug: string; name: string } | null;
  matchedUserIds: string[];
  matchedUserEmails: string[];
  counts: CleanupCounts;
}

export class CleanupRefusalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CleanupRefusalError";
  }
}

export function extractDbHost(connectionString: string): string {
  const parsed = new URL(connectionString);
  if (!parsed.hostname) {
    throw new CleanupRefusalError("Unable to determine database hostname from connection URL.");
  }
  return parsed.hostname;
}

function zeroCounts(): CleanupCounts {
  return {
    exercisePrescription: 0,
    session: 0,
    treatmentPlan: 0,
    enquiry: 0,
    crmActivity: 0,
    chatterMessage: 0,
    leadActivity: 0,
    siteVisit: 0,
    deal: 0,
    followUpTask: 0,
    loanApplication: 0,
    callLog: 0,
    whatsAppMessage: 0,
    integration: 0,
    lead: 0,
    patient: 0,
    campaign: 0,
    project: 0,
    contact: 0,
    property: 0,
    exercise: 0,
    complianceLog: 0,
    consent: 0,
    optOut: 0,
    dndEntry: 0,
    auditLog: 0,
    notification: 0,
    coBrokingListing: 0,
    documentRecord: 0,
    referral: 0,
    numberRoute: 0,
    companyAccessConfig: 0,
    user: 0,
    branch: 0,
    company: 0,
  };
}

/**
 * Inspects or removes the demo tenant (`slug = "gharsetu-demo"`) and `@demo.local` users.
 * - Dry-run by default (`execute = false`).
 * - Refuses ambiguous matches (`>1` matching company, `@demo.local` users without the demo company,
 *   `@demo.local` users attached to a different companyId, or `@demo.local` platform users).
 * - Requires exact `confirmHost === expectedHost` whenever `execute === true`.
 * - Deletes inside a single transaction in strict leaf-to-parent FK order.
 */
export async function cleanupDemoData(
  prisma: PrismaClient,
  options: {
    execute?: boolean;
    expectedHost?: string;
    confirmHost?: string;
  } = {}
): Promise<CleanupDemoResult> {
  const execute = Boolean(options.execute);

  const [companies, demoEmailUsers, demoPlatformUsers] = await Promise.all([
    prisma.company.findMany({
      where: { slug: DEMO_COMPANY_SLUG },
      select: { id: true, slug: true, name: true },
    }),
    prisma.user.findMany({
      where: { email: { endsWith: DEMO_USER_EMAIL_SUFFIX } },
      select: { id: true, email: true, companyId: true },
    }),
    prisma.platformUser.findMany({
      where: { email: { endsWith: DEMO_USER_EMAIL_SUFFIX } },
      select: { id: true, email: true },
    }),
  ]);

  if (demoPlatformUsers.length > 0) {
    throw new CleanupRefusalError(
      `Refusing cleanup: found ${demoPlatformUsers.length} PlatformUser(s) ending in "${DEMO_USER_EMAIL_SUFFIX}" (${demoPlatformUsers
        .map((u) => u.id)
        .join(", ")}).`
    );
  }

  if (companies.length > 1) {
    throw new CleanupRefusalError(
      `Refusing cleanup: expected at most 1 company for slug "${DEMO_COMPANY_SLUG}", found ${companies.length}.`
    );
  }

  if (companies.length === 0 && demoEmailUsers.length > 0) {
    throw new CleanupRefusalError(
      `Refusing cleanup: found ${demoEmailUsers.length} user(s) ending in "${DEMO_USER_EMAIL_SUFFIX}" belonging to non-demo company ID(s): ${[
        ...new Set(demoEmailUsers.map((u) => u.companyId)),
      ].join(", ")}.`
    );
  }

  if (companies.length === 0 && demoEmailUsers.length === 0) {
    return {
      executed: false,
      empty: true,
      matchedCompany: null,
      matchedUserIds: [],
      matchedUserEmails: [],
      counts: zeroCounts(),
    };
  }

  const demoCompany = companies[0];
  const foreignUsers = demoEmailUsers.filter((u) => u.companyId !== demoCompany.id);
  if (foreignUsers.length > 0) {
    throw new CleanupRefusalError(
      `Refusing cleanup: ${foreignUsers.length} "${DEMO_USER_EMAIL_SUFFIX}" user(s) belong to another company (${[
        ...new Set(foreignUsers.map((u) => u.companyId)),
      ].join(", ")} !== ${demoCompany.id}).`
    );
  }

  const companyUsers = await prisma.user.findMany({
    where: { companyId: demoCompany.id },
    select: { id: true, email: true },
  });

  // Collect exact row counts in the same leaf-to-parent order prior to write/dry-run output
  const companyId = demoCompany.id;
  const counts: CleanupCounts = {
    exercisePrescription: await prisma.exercisePrescription.count({
      where: {
        OR: [{ patient: { companyId } }, { exercise: { companyId } }],
      },
    }),
    session: await prisma.session.count({ where: { companyId } }),
    treatmentPlan: await prisma.treatmentPlan.count({ where: { companyId } }),
    enquiry: await prisma.enquiry.count({ where: { contact: { companyId } } }),
    crmActivity: await prisma.crmActivity.count({ where: { lead: { companyId } } }),
    chatterMessage: await prisma.chatterMessage.count({ where: { lead: { companyId } } }),
    leadActivity: await prisma.leadActivity.count({ where: { lead: { companyId } } }),
    siteVisit: await prisma.siteVisit.count({ where: { companyId } }),
    deal: await prisma.deal.count({ where: { companyId } }),
    followUpTask: await prisma.followUpTask.count({ where: { companyId } }),
    loanApplication: await prisma.loanApplication.count({ where: { companyId } }),
    callLog: await prisma.callLog.count({ where: { companyId } }),
    whatsAppMessage: await prisma.whatsAppMessage.count({ where: { companyId } }),
    integration: await prisma.integration.count({ where: { companyId } }),
    lead: await prisma.lead.count({ where: { companyId } }),
    patient: await prisma.patient.count({ where: { companyId } }),
    campaign: await prisma.campaign.count({ where: { companyId } }),
    project: await prisma.project.count({ where: { companyId } }),
    contact: await prisma.contact.count({ where: { companyId } }),
    property: await prisma.property.count({ where: { companyId } }),
    exercise: await prisma.exercise.count({ where: { companyId } }),
    complianceLog: await prisma.complianceLog.count({ where: { companyId } }),
    consent: await prisma.consent.count({ where: { companyId } }),
    optOut: await prisma.optOut.count({ where: { companyId } }),
    dndEntry: await prisma.dndEntry.count({ where: { companyId } }),
    auditLog: await prisma.auditLog.count({ where: { companyId } }),
    notification: await prisma.notification.count({ where: { companyId } }),
    coBrokingListing: await prisma.coBrokingListing.count({ where: { companyId } }),
    documentRecord: await prisma.documentRecord.count({ where: { companyId } }),
    referral: await prisma.referral.count({ where: { companyId } }),
    numberRoute: await prisma.numberRoute.count({ where: { companyId } }),
    companyAccessConfig: await prisma.companyAccessConfig.count({ where: { companyId } }),
    user: companyUsers.length,
    branch: await prisma.branch.count({ where: { companyId } }),
    company: 1,
  };

  if (!execute) {
    return {
      executed: false,
      empty: false,
      matchedCompany: demoCompany,
      matchedUserIds: companyUsers.map((u) => u.id),
      matchedUserEmails: companyUsers.map((u) => u.email),
      counts,
    };
  }

  if (!options.expectedHost || options.confirmHost !== options.expectedHost) {
    throw new CleanupRefusalError(
      `Database hostname confirmation mismatch. Expected "${options.expectedHost ?? "<unknown>"}", got "${options.confirmHost ?? ""}". Aborting without deleting.`
    );
  }

  const deletedCounts = await prisma.$transaction(async (tx) => {
    const c: CleanupCounts = zeroCounts();

    c.exercisePrescription = (
      await tx.exercisePrescription.deleteMany({
        where: { OR: [{ patient: { companyId } }, { exercise: { companyId } }] },
      })
    ).count;
    c.session = (await tx.session.deleteMany({ where: { companyId } })).count;
    c.treatmentPlan = (await tx.treatmentPlan.deleteMany({ where: { companyId } })).count;
    c.enquiry = (await tx.enquiry.deleteMany({ where: { contact: { companyId } } })).count;
    c.crmActivity = (await tx.crmActivity.deleteMany({ where: { lead: { companyId } } })).count;
    c.chatterMessage = (await tx.chatterMessage.deleteMany({ where: { lead: { companyId } } })).count;
    c.leadActivity = (await tx.leadActivity.deleteMany({ where: { lead: { companyId } } })).count;
    c.siteVisit = (await tx.siteVisit.deleteMany({ where: { companyId } })).count;
    c.deal = (await tx.deal.deleteMany({ where: { companyId } })).count;
    c.followUpTask = (await tx.followUpTask.deleteMany({ where: { companyId } })).count;
    c.loanApplication = (await tx.loanApplication.deleteMany({ where: { companyId } })).count;
    c.callLog = (await tx.callLog.deleteMany({ where: { companyId } })).count;
    c.whatsAppMessage = (await tx.whatsAppMessage.deleteMany({ where: { companyId } })).count;
    c.integration = (await tx.integration.deleteMany({ where: { companyId } })).count;

    c.lead = (await tx.lead.deleteMany({ where: { companyId } })).count;
    c.patient = (await tx.patient.deleteMany({ where: { companyId } })).count;
    c.campaign = (await tx.campaign.deleteMany({ where: { companyId } })).count;
    c.project = (await tx.project.deleteMany({ where: { companyId } })).count;
    c.contact = (await tx.contact.deleteMany({ where: { companyId } })).count;
    c.property = (await tx.property.deleteMany({ where: { companyId } })).count;
    c.exercise = (await tx.exercise.deleteMany({ where: { companyId } })).count;

    c.complianceLog = (await tx.complianceLog.deleteMany({ where: { companyId } })).count;
    c.consent = (await tx.consent.deleteMany({ where: { companyId } })).count;
    c.optOut = (await tx.optOut.deleteMany({ where: { companyId } })).count;
    c.dndEntry = (await tx.dndEntry.deleteMany({ where: { companyId } })).count;
    c.auditLog = (await tx.auditLog.deleteMany({ where: { companyId } })).count;
    c.notification = (await tx.notification.deleteMany({ where: { companyId } })).count;
    c.coBrokingListing = (await tx.coBrokingListing.deleteMany({ where: { companyId } })).count;
    c.documentRecord = (await tx.documentRecord.deleteMany({ where: { companyId } })).count;
    c.referral = (await tx.referral.deleteMany({ where: { companyId } })).count;
    c.numberRoute = (await tx.numberRoute.deleteMany({ where: { companyId } })).count;
    c.companyAccessConfig = (await tx.companyAccessConfig.deleteMany({ where: { companyId } })).count;

    c.user = (
      await tx.user.deleteMany({
        where: { companyId, email: { endsWith: DEMO_USER_EMAIL_SUFFIX } },
      })
    ).count;

    // Also remove any non-@demo.local users strictly belonging to the deleted demo company
    const remainingCompanyUsers = (
      await tx.user.deleteMany({
        where: { companyId },
      })
    ).count;
    c.user += remainingCompanyUsers;

    c.branch = (await tx.branch.deleteMany({ where: { companyId } })).count;
    c.company = (await tx.company.deleteMany({ where: { id: companyId } })).count;

    return c;
  });

  return {
    executed: true,
    empty: false,
    matchedCompany: demoCompany,
    matchedUserIds: companyUsers.map((u) => u.id),
    matchedUserEmails: companyUsers.map((u) => u.email),
    counts: deletedCounts,
  };
}

async function promptForHost(expectedHost: string): Promise<string> {
  if (!input.isTTY) {
    throw new CleanupRefusalError(
      `Non-interactive terminal: pass --confirm-host=${expectedHost} alongside --execute.`
    );
  }
  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question(
      `[cleanup:demo] Type the exact database hostname (${expectedHost}) to confirm permanent deletion: `
    );
    return answer.trim();
  } finally {
    rl.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const execute = args.includes("--execute");
  const confirmHostArg = args.find((a) => a.startsWith("--confirm-host="));
  const confirmHostFlag = confirmHostArg
    ? confirmHostArg.slice("--confirm-host=".length).trim()
    : undefined;

  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("[cleanup:demo] DATABASE_URL or DIRECT_URL is missing.");
    process.exit(1);
  }

  const dbHost = extractDbHost(connectionString);
  const pool = new pg.Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    console.log(`[cleanup:demo] Mode: ${execute ? "EXECUTE" : "DRY-RUN"} (target host: ${dbHost})`);

    // Always inspect and validate invariants first (dry-run read) before prompting/deleting
    const preview = await cleanupDemoData(prisma, { execute: false });
    if (preview.empty || !preview.matchedCompany) {
      console.log(
        `[cleanup:demo] No company found with slug "${DEMO_COMPANY_SLUG}" and no "${DEMO_USER_EMAIL_SUFFIX}" users exist. Nothing to delete.`
      );
      return;
    }

    console.log("[cleanup:demo] Matched Company:", preview.matchedCompany);
    console.log("[cleanup:demo] Matched User IDs:", preview.matchedUserIds);
    console.log("[cleanup:demo] Row counts per table:", preview.counts);

    if (!execute) {
      console.log(
        `[cleanup:demo] Dry-run complete. No rows deleted. Re-run with --execute to delete on host "${dbHost}".`
      );
      return;
    }

    const confirmHost = confirmHostFlag ?? (await promptForHost(dbHost));
    const result = await cleanupDemoData(prisma, {
      execute: true,
      expectedHost: dbHost,
      confirmHost,
    });

    console.log("[cleanup:demo] Deletion transaction committed successfully.");
    console.log("[cleanup:demo] Deleted counts:", result.counts);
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
    console.error("[cleanup:demo] Aborted:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
