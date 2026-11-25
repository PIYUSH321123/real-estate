import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const lead = gharsetuStore.leads.find((l) => l.id === id);

    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const contact = lead.contactId
      ? gharsetuStore.contacts.find((c) => c.id === lead.contactId)
      : undefined;

    const activities = gharsetuStore.getActivitiesForLead(id);

    return NextResponse.json({
      lead,
      contact,
      activities,
    });
  } catch (error) {
    console.error("Failed to fetch lead details:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
