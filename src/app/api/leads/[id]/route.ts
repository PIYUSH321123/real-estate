import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";

export async function GET(
  req: NextRequest,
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
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const contact = lead.contactId
      ? bootstrap.contacts.find((c) => c.id === lead.contactId)
      : undefined;

    const activities = (bootstrap.activities || []).filter((a) => a.leadId === id);

    return NextResponse.json({
      lead,
      contact,
      activities,
      crmActivities: bootstrap.crmActivities.filter((a) => a.leadId === id),
      chatter: bootstrap.chatterMessages.filter((m) => m.leadId === id),
    });
  } catch (error) {
    console.error("Failed to fetch lead details:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
