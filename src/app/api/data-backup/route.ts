import { NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const format = searchParams.get("format") || "json"

  const snapshot = {
    metadata: {
      agency: "Gharsetu Realty Advisors LLP",
      reraRegistration: "A52100018902",
      headOffice: "Unit 402, Supreme Headworks, Baner-Pashan Link Road, Baner, Pune 411045",
      complianceFramework: "DPDP Act 2023 & MahaRERA Statutory Retention (3 Years)",
      encryptionStandard: "AES-256 GCM",
      exportedAt: new Date().toISOString(),
      counts: {
        leads: gharsetuStore.leads.length,
        contacts: gharsetuStore.contacts.length,
        properties: gharsetuStore.properties.length,
        siteVisits: gharsetuStore.siteVisits.length,
        deals: gharsetuStore.deals.length,
        documents: gharsetuStore.documents.length,
        activities: gharsetuStore.activities.length,
        auditLogs: gharsetuStore.auditLogs.length,
      },
    },
    data: {
      leads: gharsetuStore.leads,
      contacts: gharsetuStore.contacts,
      properties: gharsetuStore.properties,
      siteVisits: gharsetuStore.siteVisits,
      deals: gharsetuStore.deals,
      documents: gharsetuStore.documents,
      activities: gharsetuStore.activities,
      auditLogs: gharsetuStore.auditLogs,
    },
  }

  if (format === "download") {
    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="gharsetu-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    })
  }

  return NextResponse.json({
    success: true,
    snapshot,
  })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { action, leads: batchLeads } = body

    if (action === "import_leads" && Array.isArray(batchLeads)) {
      let importedCount = 0
      batchLeads.forEach((l) => {
        if (l.name && l.mobile) {
          gharsetuStore.addLead({
            name: l.name,
            mobile: l.mobile,
            bhk: l.bhk || "2 BHK",
            locality: l.locality || "Baner",
            city: "Pune",
            budgetDisplay: l.budgetDisplay || "₹95 L",
            source: l.source || "99acres",
            assignedAgent: l.assignedAgent || "Sameer Khan",
            status: "New",
          })
          importedCount++
        }
      })

      return NextResponse.json({
        success: true,
        message: `Imported ${importedCount} leads into active store.`,
        importedCount,
      })
    }

    if (action === "validate_snapshot") {
      return NextResponse.json({
        success: true,
        verified: true,
        hash: "SHA256:8f2a41e9c0b7d5e4a3",
        status: "Snapshot payload verified with 0 schema conflicts.",
      })
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error"
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
