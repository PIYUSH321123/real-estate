import { NextRequest, NextResponse } from "next/server";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";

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

    const timeline = [
      ...(bootstrap.activities || [])
        .filter((a) => a.leadId === id)
        .map((a) => ({
          id: a.id,
          type: "activity",
          title: a.title,
          description: a.description,
          authorName: a.createdByName || "User",
          createdAt: a.createdAt,
        })),
      ...bootstrap.chatterMessages
        .filter((c) => c.leadId === id)
        .map((c) => ({
          id: c.id,
          type: "chatter",
          title: c.type === "internal_note" ? "Internal Note" : `${c.channel.toUpperCase()} Message`,
          description: c.content,
          authorName: c.authorName,
          createdAt: c.createdAt,
        })),
      ...bootstrap.siteVisits
        .filter((v) => v.leadId === id)
        .map((v) => ({
          id: v.id,
          type: "site_visit",
          title: `Site Visit (${v.status})`,
          description: `${v.propertyTitle} on ${v.date} ${v.time}`,
          authorName: v.agentName,
          createdAt: v.date,
        })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({ leadId: id, total: timeline.length, timeline }, { status: 200 });
  } catch (error) {
    console.error("GET /v1/leads/[id]/timeline error:", error);
    return NextResponse.json({ error: "Failed to retrieve lead timeline." }, { status: 500 });
  }
}
