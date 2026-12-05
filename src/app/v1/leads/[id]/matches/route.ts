import { NextRequest, NextResponse } from "next/server";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";
import { matchPropertiesForLead } from "@/lib/services/property-matching";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);
    const lead = bootstrap.leads.find((l) => l.id === id);

    if (!lead) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    const matches = matchPropertiesForLead(lead, bootstrap.properties);
    return NextResponse.json({ leadId: id, total: matches.length, matches }, { status: 200 });
  } catch (error) {
    console.error("GET /v1/leads/[id]/matches error:", error);
    return NextResponse.json({ error: "Failed to calculate property matches." }, { status: 500 });
  }
}
