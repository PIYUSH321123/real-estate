import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { comparePassword } from "@/lib/auth-server";
import { maskPhoneNumber } from "@/lib/auth/rbac";
import { toJsonSafe } from "@/lib/serialize";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { handleTenantGuardError, requirePermission } from "@/lib/tenant-guard";
import { getBrandExportSlug } from "@/config/site-config";

const BATCH_SIZE = 100;

const ExportRequestSchema = z
  .object({
    format: z.enum(["json", "leads_csv", "properties_csv", "deals_csv"]),
    password: z.string().min(1, "Password confirmation is required").max(200),
    maskPhones: z.boolean().optional().default(false),
  })
  .strict();

function csvEscape(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvRow(cells: unknown[]): string {
  return `${cells.map(csvEscape).join(",")}\n`;
}

/**
 * POST /api/data-backup/export
 * Admin-only, password-verified, rate-limited (3/hour), audit-logged streaming export.
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "data_backup:export");

    const rawBody = await req.json().catch(() => null);
    const parsed = ExportRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Format and current password are required." },
        { status: 400 }
      );
    }

    const { format, password, maskPhones } = parsed.data;

    // Protect password re-entry against brute-force attempts
    const reauthRate = await checkScopedRateLimit({
      scope: "export_reauth_check",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 6,
      windowMinutes: 10,
    });
    if (!reauthRate.allowed) {
      return NextResponse.json(
        { error: "Too many password attempts. Wait 10 minutes before retrying." },
        { status: 429 }
      );
    }

    const userRow = await db.user.findFirst({
      where: { id: ctx.userId, companyId: ctx.companyId },
      select: { id: true, password: true },
    });
    if (!userRow || !(await comparePassword(password, userRow.password))) {
      return NextResponse.json(
        { error: "Incorrect password. Export cancelled." },
        { status: 401 }
      );
    }

    // Export quota: max 3 exports per hour per Admin user
    const exportRate = await checkScopedRateLimit({
      scope: "data_backup_export_hourly",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 3,
      windowMinutes: 60,
    });
    if (!exportRate.allowed) {
      return NextResponse.json(
        { error: "Export rate limit reached (3 exports per hour). Please wait before exporting again." },
        {
          status: 429,
          headers: exportRate.retryAfterSeconds
            ? { "Retry-After": String(exportRate.retryAfterSeconds) }
            : undefined,
        }
      );
    }

    const company = await db.company.findUnique({
      where: { id: ctx.companyId },
      select: { name: true, reraId: true },
    });

    const [
      leadsCount,
      contactsCount,
      propertiesCount,
      siteVisitsCount,
      dealsCount,
      documentsCount,
      activitiesCount,
      auditLogsCount,
    ] = await Promise.all([
      db.lead.count({ where: { companyId: ctx.companyId } }),
      db.contact.count({ where: { companyId: ctx.companyId } }),
      db.property.count({ where: { companyId: ctx.companyId } }),
      db.siteVisit.count({ where: { companyId: ctx.companyId } }),
      db.deal.count({ where: { companyId: ctx.companyId } }),
      db.documentRecord.count({ where: { companyId: ctx.companyId } }),
      db.leadActivity.count({ where: { lead: { companyId: ctx.companyId } } }),
      db.auditLog.count({ where: { companyId: ctx.companyId } }),
    ]);

    const countsForAudit =
      format === "leads_csv"
        ? { leads: leadsCount }
        : format === "properties_csv"
        ? { properties: propertiesCount }
        : format === "deals_csv"
        ? { deals: dealsCount }
        : {
            leads: leadsCount,
            contacts: contactsCount,
            properties: propertiesCount,
            siteVisits: siteVisitsCount,
            deals: dealsCount,
            documents: documentsCount,
            activities: activitiesCount,
            auditLogs: auditLogsCount,
          };

    // Record AuditLog with metadata/counts ONLY (no PII or row content)
    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "backup_export",
        entityId: ctx.companyId,
        action: "EXPORT",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          format,
          counts: countsForAudit,
          maskedPhones: maskPhones,
        },
      },
    });

    const encoder = new TextEncoder();
    const dateSlug = new Date().toISOString().slice(0, 10);
    const brandSlug = getBrandExportSlug();

    if (format === "leads_csv") {
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          try {
            controller.enqueue(
              encoder.encode(
                csvRow([
                  "ID",
                  "Name",
                  "Mobile",
                  "BHK",
                  "Locality",
                  "City",
                  "Budget",
                  "Source",
                  "Status",
                  "Score",
                  "Agent",
                  "WhatsApp Opt-In",
                  "Created At",
                ])
              )
            );
            let cursorId: string | undefined;
            while (true) {
              const batch = await db.lead.findMany({
                where: { companyId: ctx.companyId },
                orderBy: { id: "asc" },
                take: BATCH_SIZE,
                ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
                select: {
                  id: true,
                  name: true,
                  mobile: true,
                  bhk: true,
                  locality: true,
                  city: true,
                  budgetDisplay: true,
                  source: true,
                  status: true,
                  score: true,
                  assignedAgentName: true,
                  whatsappOptIn: true,
                  createdAt: true,
                },
              });
              if (batch.length === 0) break;
              let chunk = "";
              for (const l of batch) {
                chunk += csvRow([
                  l.id,
                  l.name,
                  maskPhones ? maskPhoneNumber(l.mobile) : l.mobile,
                  l.bhk || "",
                  l.locality || "",
                  l.city || "",
                  l.budgetDisplay || "",
                  l.source,
                  l.status,
                  l.score,
                  l.assignedAgentName || "",
                  l.whatsappOptIn ? "Yes" : "No",
                  l.createdAt.toISOString(),
                ]);
              }
              controller.enqueue(encoder.encode(chunk));
              cursorId = batch[batch.length - 1].id;
              if (batch.length < BATCH_SIZE) break;
            }
            controller.close();
          } catch (err) {
            controller.error(err);
          }
        },
      });

      return new NextResponse(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${brandSlug}-leads-${dateSlug}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    if (format === "properties_csv") {
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          try {
            controller.enqueue(
              encoder.encode(
                csvRow(["ID", "Title", "Locality", "City", "Price", "BHK", "RERA Reg", "Status"])
              )
            );
            let cursorId: string | undefined;
            while (true) {
              const batch = await db.property.findMany({
                where: { companyId: ctx.companyId },
                orderBy: { id: "asc" },
                take: BATCH_SIZE,
                ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
                select: {
                  id: true,
                  title: true,
                  locality: true,
                  city: true,
                  priceDisplay: true,
                  bhk: true,
                  reraId: true,
                  status: true,
                },
              });
              if (batch.length === 0) break;
              let chunk = "";
              for (const p of batch) {
                chunk += csvRow([
                  p.id,
                  p.title,
                  p.locality,
                  p.city || "",
                  p.priceDisplay,
                  p.bhk,
                  p.reraId || "N/A",
                  p.status || "",
                ]);
              }
              controller.enqueue(encoder.encode(chunk));
              cursorId = batch[batch.length - 1].id;
              if (batch.length < BATCH_SIZE) break;
            }
            controller.close();
          } catch (err) {
            controller.error(err);
          }
        },
      });

      return new NextResponse(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${brandSlug}-properties-${dateSlug}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    if (format === "deals_csv") {
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          try {
            controller.enqueue(
              encoder.encode(
                csvRow([
                  "ID",
                  "Lead ID",
                  "Property",
                  "Deal Value (Paise)",
                  "Brokerage %",
                  "Brokerage (Paise)",
                  "Agent",
                  "Status",
                ])
              )
            );
            let cursorId: string | undefined;
            while (true) {
              const batch = await db.deal.findMany({
                where: { companyId: ctx.companyId },
                orderBy: { id: "asc" },
                take: BATCH_SIZE,
                ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
                select: {
                  id: true,
                  leadId: true,
                  propertyTitle: true,
                  dealValuePaise: true,
                  commissionRate: true,
                  brokeragePaise: true,
                  agentName: true,
                  status: true,
                },
              });
              if (batch.length === 0) break;
              let chunk = "";
              for (const d of batch) {
                chunk += csvRow([
                  d.id,
                  d.leadId,
                  d.propertyTitle || "",
                  String(d.dealValuePaise),
                  `${d.commissionRate ?? 0}%`,
                  String(d.brokeragePaise),
                  d.agentName || "",
                  d.status,
                ]);
              }
              controller.enqueue(encoder.encode(chunk));
              cursorId = batch[batch.length - 1].id;
              if (batch.length < BATCH_SIZE) break;
            }
            controller.close();
          } catch (err) {
            controller.error(err);
          }
        },
      });

      return new NextResponse(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${brandSlug}-deals-${dateSlug}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    // Full JSON Snapshot streamed incrementally across all 8 tenant entities
    const streamJsonArray = async (
      controller: ReadableStreamDefaultController<Uint8Array>,
      fetchBatch: (cursorId?: string) => Promise<Array<Record<string, unknown> & { id: string }>>
    ) => {
      controller.enqueue(encoder.encode("["));
      let first = true;
      let cursorId: string | undefined;
      while (true) {
        const batch = await fetchBatch(cursorId);
        if (batch.length === 0) break;
        let out = "";
        for (const item of batch) {
          out += `${first ? "" : ","}${JSON.stringify(toJsonSafe(item))}`;
          first = false;
        }
        controller.enqueue(encoder.encode(out));
        cursorId = batch[batch.length - 1].id;
        if (batch.length < BATCH_SIZE) break;
      }
      controller.enqueue(encoder.encode("]"));
    };

    const jsonStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          const metadata = {
            agency: company?.name || "",
            reraRegistration: company?.reraId || "",
            exportedAt: new Date().toISOString(),
            maskedPhones: maskPhones,
            counts: countsForAudit,
          };
          controller.enqueue(
            encoder.encode(`{"metadata":${JSON.stringify(metadata)},"data":{"leads":`)
          );

          await streamJsonArray(controller, async (cursorId) => {
            const rows = await db.lead.findMany({
              where: { companyId: ctx.companyId },
              orderBy: { id: "asc" },
              take: BATCH_SIZE,
              ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
            });
            return rows.map((r) => ({
              ...r,
              mobile: maskPhones ? maskPhoneNumber(r.mobile) : r.mobile,
              phone: maskPhones && r.phone ? maskPhoneNumber(r.phone) : r.phone,
              phoneE164: maskPhones && r.phoneE164 ? maskPhoneNumber(r.phoneE164) : r.phoneE164,
            }));
          });

          controller.enqueue(encoder.encode(`,"contacts":`));
          await streamJsonArray(controller, async (cursorId) => {
            const rows = await db.contact.findMany({
              where: { companyId: ctx.companyId },
              orderBy: { id: "asc" },
              take: BATCH_SIZE,
              ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
            });
            return rows.map((c) => ({
              ...c,
              phoneE164: maskPhones ? maskPhoneNumber(c.phoneE164) : c.phoneE164,
            }));
          });

          controller.enqueue(encoder.encode(`,"properties":`));
          await streamJsonArray(controller, (cursorId) =>
            db.property.findMany({
              where: { companyId: ctx.companyId },
              orderBy: { id: "asc" },
              take: BATCH_SIZE,
              ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
            })
          );

          controller.enqueue(encoder.encode(`,"siteVisits":`));
          await streamJsonArray(controller, (cursorId) =>
            db.siteVisit.findMany({
              where: { companyId: ctx.companyId },
              orderBy: { id: "asc" },
              take: BATCH_SIZE,
              ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
            })
          );

          controller.enqueue(encoder.encode(`,"deals":`));
          await streamJsonArray(controller, (cursorId) =>
            db.deal.findMany({
              where: { companyId: ctx.companyId },
              orderBy: { id: "asc" },
              take: BATCH_SIZE,
              ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
            })
          );

          controller.enqueue(encoder.encode(`,"documents":`));
          await streamJsonArray(controller, (cursorId) =>
            db.documentRecord.findMany({
              where: { companyId: ctx.companyId },
              orderBy: { id: "asc" },
              take: BATCH_SIZE,
              ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
            })
          );

          controller.enqueue(encoder.encode(`,"activities":`));
          await streamJsonArray(controller, (cursorId) =>
            db.leadActivity.findMany({
              where: { lead: { companyId: ctx.companyId } },
              orderBy: { id: "asc" },
              take: BATCH_SIZE,
              ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
            })
          );

          controller.enqueue(encoder.encode(`,"auditLogs":`));
          await streamJsonArray(controller, (cursorId) =>
            db.auditLog.findMany({
              where: { companyId: ctx.companyId },
              orderBy: { id: "asc" },
              take: BATCH_SIZE,
              ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
            })
          );

          controller.enqueue(encoder.encode(`}}`));
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new NextResponse(jsonStream, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${brandSlug}-backup-${dateSlug}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /api/data-backup/export error:", error);
    return NextResponse.json({ error: "Failed to stream backup export." }, { status: 500 });
  }
}
