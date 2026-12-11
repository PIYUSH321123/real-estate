import { NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import { toE164 } from "@/lib/utils/phone-normalize";
import { handleTenantGuardError, requirePermission } from "@/lib/tenant-guard";

const ImportLeadRowSchema = z
  .object({
    name: z.string().min(1).max(120),
    mobile: z.string().min(4).max(32),
    bhk: z.string().max(32).optional(),
    locality: z.string().max(120).optional(),
    city: z.string().max(80).optional(),
    budgetDisplay: z.string().max(64).optional(),
    source: z.string().max(64).optional(),
    assignedAgent: z.string().max(120).optional(),
  })
  .strict();

const DataBackupPostSchema = z
  .object({
    action: z.literal("import_leads"),
    leads: z.array(ImportLeadRowSchema).min(1).max(500),
  })
  .strict();

export async function GET(req: Request) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "data_backup:export");

    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format") || "json";
    const EXPORT_CAP = 500;

    const [company, leads, contacts, properties, siteVisits, deals, documents, activities, auditLogs] =
      await Promise.all([
        db.company.findUnique({ where: { id: ctx.companyId }, select: { name: true, reraId: true } }),
        db.lead.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" }, take: EXPORT_CAP }),
        db.contact.findMany({ where: { companyId: ctx.companyId }, orderBy: { updatedAt: "desc" }, take: EXPORT_CAP }),
        db.property.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" }, take: EXPORT_CAP }),
        db.siteVisit.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" }, take: EXPORT_CAP }),
        db.deal.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" }, take: EXPORT_CAP }),
        db.documentRecord.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" }, take: EXPORT_CAP }),
        db.leadActivity.findMany({
          where: { lead: { companyId: ctx.companyId } },
          orderBy: { createdAt: "desc" },
          take: EXPORT_CAP,
        }),
        db.auditLog.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" }, take: 200 }),
      ]);

    const counts = {
      leads: leads.length,
      contacts: contacts.length,
      properties: properties.length,
      siteVisits: siteVisits.length,
      deals: deals.length,
      documents: documents.length,
      activities: activities.length,
      auditLogs: auditLogs.length,
    };

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "backup",
        entityId: ctx.companyId,
        action: "EXPORT",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: { format, counts },
      },
    });

    const snapshot = toJsonSafe({
      metadata: {
        agency: company?.name || "",
        reraRegistration: company?.reraId || "",
        exportedAt: new Date().toISOString(),
        counts,
      },
      data: {
        leads,
        contacts,
        properties,
        siteVisits,
        deals,
        documents,
        activities,
        auditLogs,
      },
    });

    if (format === "download") {
      return new NextResponse(JSON.stringify(snapshot, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="crm-backup-${new Date().toISOString().slice(0, 10)}.json"`,
        },
      });
    }

    return NextResponse.json({ success: true, snapshot });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed data backup export:", error);
    return NextResponse.json({ error: "Failed to export backup" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "data_backup:import");

    const body = await req.json();
    const parsed = DataBackupPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    let importedCount = 0;
    for (const l of parsed.data.leads) {
      const phoneE164 = toE164(l.mobile);
      await db.lead.upsert({
        where: {
          companyId_mobile: { companyId: ctx.companyId, mobile: phoneE164 },
        },
        update: {
          bhk: l.bhk ?? undefined,
          locality: l.locality ?? undefined,
          budgetDisplay: l.budgetDisplay ?? undefined,
        },
        create: {
          companyId: ctx.companyId,
          name: l.name,
          mobile: phoneE164,
          phoneE164,
          bhk: l.bhk ?? null,
          locality: l.locality ?? null,
          city: l.city ?? null,
          budgetDisplay: l.budgetDisplay ?? null,
          source: l.source || "CSV Import",
          assignedAgentName: l.assignedAgent || ctx.userName,
          status: "New",
        },
      });
      importedCount++;
    }

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "lead",
        entityId: ctx.companyId,
        action: "IMPORT",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: { importedCount },
      },
    });

    return NextResponse.json({
      success: true,
      message: `Imported ${importedCount} leads into PostgreSQL.`,
      importedCount,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed data backup operation:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process import/export request" },
      { status: 500 }
    );
  }
}
