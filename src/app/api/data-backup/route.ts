import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";
import { toE164 } from "@/lib/utils/phone-normalize";

export async function GET(req: Request) {
  const ctx = await getCrmSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "json";

  const [company, data] = await Promise.all([
    db.company.findUnique({ where: { id: ctx.companyId }, select: { name: true, reraId: true } }),
    loadFullCrmBootstrap(ctx.companyId),
  ]);

  const snapshot = {
    metadata: {
      agency: company?.name || "",
      reraRegistration: company?.reraId || "",
      exportedAt: new Date().toISOString(),
      counts: {
        leads: data.leads.length,
        contacts: data.contacts.length,
        properties: data.properties.length,
        siteVisits: data.siteVisits.length,
        deals: data.deals.length,
        documents: data.documents.length,
        activities: data.activities?.length || 0,
        auditLogs: data.auditLogs.length,
      },
    },
    data: {
      leads: data.leads,
      contacts: data.contacts,
      properties: data.properties,
      siteVisits: data.siteVisits,
      deals: data.deals,
      documents: data.documents,
      activities: data.activities || [],
      auditLogs: data.auditLogs,
    },
  };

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
}

export async function POST(req: Request) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    const { action, leads: batchLeads } = body;

    if (action === "import_leads" && Array.isArray(batchLeads)) {
      let importedCount = 0;
      for (const l of batchLeads) {
        if (l.name && l.mobile) {
          const phoneE164 = toE164(String(l.mobile));
          await db.lead.upsert({
            where: {
              companyId_mobile: { companyId: ctx.companyId, mobile: phoneE164 },
            },
            update: {
              bhk: l.bhk ? String(l.bhk) : undefined,
              locality: l.locality ? String(l.locality) : undefined,
              budgetDisplay: l.budgetDisplay ? String(l.budgetDisplay) : undefined,
            },
            create: {
              companyId: ctx.companyId,
              name: String(l.name),
              mobile: phoneE164,
              phoneE164,
              bhk: l.bhk ? String(l.bhk) : null,
              locality: l.locality ? String(l.locality) : null,
              city: l.city ? String(l.city) : null,
              budgetDisplay: l.budgetDisplay ? String(l.budgetDisplay) : null,
              source: String(l.source || "CSV Import"),
              assignedAgentName: String(l.assignedAgent || ctx.userName),
              status: "New",
            },
          });
          importedCount++;
        }
      }

      return NextResponse.json({
        success: true,
        message: `Imported ${importedCount} leads into PostgreSQL.`,
        importedCount,
      });
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Failed data backup operation:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process import/export request" },
      { status: 500 }
    );
  }
}
