import { NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { isTelecallerPhoneMaskingEnabled } from "@/lib/auth/phone-mask-policy";
import { normalizePhone, toE164 } from "@/lib/utils/phone-normalize";
import { handleTenantGuardError, requirePermission } from "@/lib/tenant-guard";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import {
  BACKUP_RETENTION_DAYS,
  getBackupEnvStatus,
  runWorkspaceSnapshot,
} from "@/lib/services/workspace-backup";

const ImportCsvRowSchema = z
  .object({
    rowNumber: z.number().int().min(1).max(5000),
    name: z.string().max(160),
    mobile: z.string().max(40),
    project: z.string().max(120).optional(),
    budget: z.string().max(64).optional(),
    source: z.string().max(64).optional(),
    consent: z.boolean().optional(),
  })
  .strict();

const DataBackupPostSchema = z
  .object({
    action: z.literal("import_leads"),
    mode: z.enum(["dry_run", "commit"]).default("dry_run"),
    rows: z.array(ImportCsvRowSchema).min(1).max(500),
  })
  .strict();

const ToggleMaskSchema = z
  .object({
    maskTelecallerPhones: z.boolean(),
  })
  .strict();

export async function GET(_req?: Request) {
  void _req;
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "data_backup:export");

    const [
      company,
      leadsCount,
      contactsCount,
      propertiesCount,
      siteVisitsCount,
      dealsCount,
      documentsCount,
      activitiesCount,
      auditLogsCount,
      telecallerPhoneMasking,
      recentSnapshots,
    ] = await Promise.all([
      db.company.findUnique({ where: { id: ctx.companyId }, select: { name: true } }),
      db.lead.count({ where: { companyId: ctx.companyId } }),
      db.contact.count({ where: { companyId: ctx.companyId } }),
      db.property.count({ where: { companyId: ctx.companyId } }),
      db.siteVisit.count({ where: { companyId: ctx.companyId } }),
      db.deal.count({ where: { companyId: ctx.companyId } }),
      db.documentRecord.count({ where: { companyId: ctx.companyId } }),
      db.leadActivity.count({ where: { lead: { companyId: ctx.companyId } } }),
      db.auditLog.count({ where: { companyId: ctx.companyId } }),
      isTelecallerPhoneMaskingEnabled(ctx.companyId),
      db.auditLog.findMany({
        where: { companyId: ctx.companyId, entityType: "backup", action: "SNAPSHOT_CREATED" },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          createdAt: true,
          actorName: true,
          changes: true,
        },
      }),
    ]);

    const dbUrl = process.env.DATABASE_URL || "";
    const isSupabase = /supabase\.(co|com)/i.test(dbUrl);
    const backupEnv = getBackupEnvStatus();

    const snapshots = recentSnapshots.map((s) => {
      const ch = (s.changes as Record<string, unknown> | null) || {};
      return {
        id: s.id,
        createdAt: s.createdAt.toISOString(),
        actorName: s.actorName,
        status: typeof ch.status === "string" ? ch.status : "Completed",
        sizeBytes: typeof ch.sizeBytes === "number" ? ch.sizeBytes : null,
        sha256: typeof ch.sha256 === "string" ? ch.sha256 : null,
        expiresAt: typeof ch.expiresAt === "string" ? ch.expiresAt : null,
        algorithm: typeof ch.algorithm === "string" ? ch.algorithm : "aes-256-gcm",
      };
    });

    return NextResponse.json({
      success: true,
      agencyName: company?.name || "",
      counts: {
        leads: leadsCount,
        contacts: contactsCount,
        properties: propertiesCount,
        siteVisits: siteVisitsCount,
        deals: dealsCount,
        documents: documentsCount,
        activities: activitiesCount,
        auditLogs: auditLogsCount,
      },
      telecallerPhoneMasking,
      automatedSnapshotsConfigured: backupEnv.configured,
      cronConfigured: backupEnv.cronConfigured,
      missingBackupKeys: backupEnv.missingKeys,
      retentionDays: BACKUP_RETENTION_DAYS,
      lastBackup: snapshots[0] || null,
      snapshots,
      hostingProvider: isSupabase ? "Supabase" : "PostgreSQL",
      providerDashboardUrl: isSupabase ? "https://supabase.com/dashboard" : null,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed data backup status fetch:", error);
    return NextResponse.json({ error: "Failed to load data backup status" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "data_backup:export");

    const rate = await checkScopedRateLimit({
      scope: "telecaller_mask_toggle",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many setting updates. Please wait before trying again." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = ToggleMaskSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const previous = await isTelecallerPhoneMaskingEnabled(ctx.companyId);
    const nextValue = parsed.data.maskTelecallerPhones;

    await db.$transaction(async (tx) => {
      await tx.companyAccessConfig.upsert({
        where: { companyId: ctx.companyId },
        update: { maskTelecallerPhones: nextValue },
        create: {
          companyId: ctx.companyId,
          maskTelecallerPhones: nextValue,
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "privacy_policy",
          entityId: ctx.companyId,
          action: "UPDATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            maskTelecallerPhones: { from: previous, to: nextValue },
          },
        },
      });
    });

    return NextResponse.json({
      success: true,
      telecallerPhoneMasking: nextValue,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("PATCH /api/data-backup error:", error);
    return NextResponse.json(
      { error: "Failed to update phone masking policy" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (body && typeof body === "object" && (body as { action?: string }).action === "create_snapshot") {
      requirePermission(ctx, "data_backup:export");
      const snapRate = await checkScopedRateLimit({
        scope: "data_backup_snapshot",
        key: `${ctx.companyId}:${ctx.userId}`,
        maxAttempts: 5,
        windowMinutes: 60,
      });
      if (!snapRate.allowed) {
        return NextResponse.json(
          { error: "Snapshot rate limit reached. Wait before trying again." },
          { status: 429 }
        );
      }

      const envStatus = getBackupEnvStatus();
      if (!envStatus.configured) {
        return NextResponse.json(
          {
            success: false,
            error: `Encrypted snapshot storage is not configured. Missing: ${envStatus.missingKeys.join(", ")}`,
            missingKeys: envStatus.missingKeys,
          },
          { status: 503 }
        );
      }

      const snapshot = await runWorkspaceSnapshot({
        companyId: ctx.companyId,
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
      });
      return NextResponse.json({ success: true, snapshot });
    }

    requirePermission(ctx, "data_backup:import");

    const rate = await checkScopedRateLimit({
      scope: "data_backup_import",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 15,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many import requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const parsed = DataBackupPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { mode, rows } = parsed.data;

    interface InvalidRowReport {
      rowNumber: number;
      name: string;
      mobile: string;
      reason: string;
    }
    interface DuplicateRowReport {
      rowNumber: number;
      name: string;
      mobile: string;
      phoneE164: string;
      reason: string;
    }
    interface PreparedRow {
      rowNumber: number;
      name: string;
      phoneE164: string;
      project: string;
      budget: string;
      source: string;
      consent: boolean;
    }

    const invalidRows: InvalidRowReport[] = [];
    const candidateRows: PreparedRow[] = [];
    const seenPhonesInFile = new Set<string>();
    const duplicateInFileRows: DuplicateRowReport[] = [];

    for (const r of rows) {
      const cleanName = r.name.trim();
      const rawMobile = r.mobile.trim();
      const phoneE164 = toE164(rawMobile);

      if (!cleanName) {
        invalidRows.push({
          rowNumber: r.rowNumber,
          name: cleanName,
          mobile: rawMobile,
          reason: "Missing buyer name",
        });
        continue;
      }
      if (!/^\+[1-9]\d{9,14}$/.test(phoneE164)) {
        invalidRows.push({
          rowNumber: r.rowNumber,
          name: cleanName,
          mobile: rawMobile,
          reason: "Invalid phone number (expected 10-digit or E.164 format)",
        });
        continue;
      }

      if (seenPhonesInFile.has(phoneE164)) {
        duplicateInFileRows.push({
          rowNumber: r.rowNumber,
          name: cleanName,
          mobile: rawMobile,
          phoneE164,
          reason: "Duplicate phone within CSV file",
        });
        continue;
      }
      seenPhonesInFile.add(phoneE164);

      candidateRows.push({
        rowNumber: r.rowNumber,
        name: cleanName,
        phoneE164,
        project: (r.project || "").trim(),
        budget: (r.budget || "").trim(),
        source: (r.source || "CSV Import").trim() || "CSV Import",
        consent: Boolean(r.consent),
      });
    }

    // Tenant-scoped DB duplicate lookup
    const phoneVariants = Array.from(seenPhonesInFile).flatMap((p) => {
      const norm = normalizePhone(p);
      return norm && norm !== p ? [p, norm] : [p];
    });

    const existingLeads =
      phoneVariants.length > 0
        ? await db.lead.findMany({
            where: {
              companyId: ctx.companyId,
              OR: [
                { phoneE164: { in: phoneVariants } },
                { mobile: { in: phoneVariants } },
                { phone: { in: phoneVariants } },
              ],
            },
            select: { id: true, mobile: true, phone: true, phoneE164: true },
          })
        : [];

    const existingPhoneSet = new Set<string>();
    for (const ex of existingLeads) {
      if (ex.phoneE164) existingPhoneSet.add(toE164(ex.phoneE164));
      if (ex.mobile) existingPhoneSet.add(toE164(ex.mobile));
      if (ex.phone) existingPhoneSet.add(toE164(ex.phone));
    }

    const duplicateInDbRows: DuplicateRowReport[] = [];
    const readyRows: PreparedRow[] = [];

    for (const row of candidateRows) {
      if (existingPhoneSet.has(row.phoneE164)) {
        duplicateInDbRows.push({
          rowNumber: row.rowNumber,
          name: row.name,
          mobile: row.phoneE164,
          phoneE164: row.phoneE164,
          reason: "Phone already exists in workspace",
        });
      } else {
        readyRows.push(row);
      }
    }

    const allDuplicates = [...duplicateInDbRows, ...duplicateInFileRows];
    const consentedCount = readyRows.filter((r) => r.consent).length;
    const unconsentedCount = readyRows.length - consentedCount;

    if (mode === "dry_run") {
      return NextResponse.json({
        success: true,
        mode: "dry_run",
        summary: {
          totalRows: rows.length,
          validNewCount: readyRows.length,
          duplicateInDbCount: duplicateInDbRows.length,
          duplicateInFileCount: duplicateInFileRows.length,
          invalidCount: invalidRows.length,
          consentedCount,
          unconsentedCount,
        },
        invalidRows,
        duplicateRows: allDuplicates,
        previewValidRows: readyRows.slice(0, 20),
      });
    }

    if (readyRows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "No valid non-duplicate rows remain to import.",
          summary: {
            totalRows: rows.length,
            validNewCount: 0,
            duplicateInDbCount: duplicateInDbRows.length,
            duplicateInFileCount: duplicateInFileRows.length,
            invalidCount: invalidRows.length,
            consentedCount: 0,
            unconsentedCount: 0,
          },
          invalidRows,
          duplicateRows: allDuplicates,
        },
        { status: 400 }
      );
    }

    let importedCount = 0;
    let skippedRaceDuplicates = 0;

    for (const row of readyRows) {
      try {
        await db.$transaction(async (tx) => {
          await tx.lead.create({
            data: {
              companyId: ctx.companyId,
              name: row.name,
              mobile: row.phoneE164,
              phone: row.phoneE164,
              phoneE164: row.phoneE164,
              locality: row.project || null,
              budgetDisplay: row.budget || null,
              source: row.source,
              assignedAgentName: ctx.userName,
              whatsappOptIn: row.consent,
              status: "New",
            },
          });

          if (row.consent) {
            await tx.consent.create({
              data: {
                companyId: ctx.companyId,
                phoneE164: row.phoneE164,
                channels: ["call", "whatsapp"],
                purpose: "service",
                textVersion: "csv-import-v1",
                url: "csv-import",
              },
            });
          }
        });
        importedCount++;
      } catch (err: unknown) {
        const code =
          typeof err === "object" && err !== null && "code" in err
            ? String((err as { code?: unknown }).code)
            : "";
        if (code === "P2002") {
          skippedRaceDuplicates++;
          duplicateInDbRows.push({
            rowNumber: row.rowNumber,
            name: row.name,
            mobile: row.phoneE164,
            phoneE164: row.phoneE164,
            reason: "Phone already exists in workspace",
          });
        } else {
          throw err;
        }
      }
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
        changes: {
          importedCount,
          skippedDuplicatesCount: allDuplicates.length + skippedRaceDuplicates,
          invalidCount: invalidRows.length,
          consentedCount,
          unconsentedCount,
        },
      },
    });

    return NextResponse.json({
      success: true,
      mode: "commit",
      importedCount,
      skippedDuplicatesCount: allDuplicates.length + skippedRaceDuplicates,
      invalidCount: invalidRows.length,
      consentedCount,
      unconsentedCount,
      invalidRows,
      duplicateRows: [...allDuplicates],
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed data backup import:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process import request" },
      { status: 500 }
    );
  }
}
