import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  requireAnyPermission,
} from "@/lib/tenant-guard";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const { id } = await params;
    await assertLeadInCompany(id, ctx.companyId);

    const [activities, chatterMessages, siteVisits] = await Promise.all([
      db.leadActivity.findMany({
        where: { leadId: id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.chatterMessage.findMany({
        where: { leadId: id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.siteVisit.findMany({
        where: { companyId: ctx.companyId, leadId: id },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { property: { select: { title: true } } },
      }),
    ]);

    const timeline = [
      ...activities.map((a) => ({
        id: a.id,
        type: "activity",
        title: a.title,
        description: a.description,
        authorName: a.operator || "User",
        createdAt: a.createdAt.toISOString(),
      })),
      ...chatterMessages.map((c) => ({
        id: c.id,
        type: "chatter",
        title: c.type === "internal_note" ? "Internal Note" : `${c.channel.toUpperCase()} Message`,
        description: c.content,
        authorName: c.authorName,
        createdAt: c.createdAt.toISOString(),
      })),
      ...siteVisits.map((v) => ({
        id: v.id,
        type: "site_visit",
        title: `Site Visit (${v.status})`,
        description: `${v.property?.title || "Property"} on ${v.scheduledDate} ${v.scheduledTime}`,
        authorName: v.agentName || "Unassigned",
        createdAt: v.createdAt.toISOString(),
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({ leadId: id, total: timeline.length, timeline }, { status: 200 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /v1/leads/[id]/timeline error:", error);
    return NextResponse.json({ error: "Failed to retrieve lead timeline." }, { status: 500 });
  }
}
