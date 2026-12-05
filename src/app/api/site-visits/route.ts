import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rows = await db.siteVisit.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { createdAt: "desc" },
      include: {
        lead: { select: { name: true, mobile: true } },
        property: { select: { title: true, locality: true } },
      },
    });

    const siteVisits = rows.map((v) => ({
      id: v.id,
      leadId: v.leadId,
      leadName: v.lead?.name || "",
      leadMobile: v.lead?.mobile || "",
      propertyId: v.propertyId,
      propertyTitle: v.property?.title || "",
      locality: v.property?.locality || "",
      date: v.scheduledDate,
      time: v.scheduledTime,
      status: v.status,
      agentName: v.agentName || "Unassigned",
      feedback: v.clientFeedback || undefined,
    }));

    return NextResponse.json({ siteVisits }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch site visits:", error);
    return NextResponse.json({ error: "Unable to load site visits." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    if (!body.leadId || !body.propertyId) {
      return NextResponse.json(
        { error: "Please select both a lead and a property from the database." },
        { status: 400 }
      );
    }

    const agent = String(body.agentName || ctx.userName);
    const date = String(body.date || new Date().toISOString().split("T")[0]);
    const time = String(body.time || "11:00 AM");

    const conflict = await db.siteVisit.findFirst({
      where: {
        companyId: ctx.companyId,
        scheduledDate: date,
        scheduledTime: time,
        agentName: { equals: agent, mode: "insensitive" },
        status: { not: "Cancelled" },
      },
    });

    if (conflict) {
      return NextResponse.json(
        {
          error: "Scheduling Conflict",
          message: `Agent ${agent} already has a site visit scheduled at ${time} on ${date}.`,
        },
        { status: 409 }
      );
    }

    const created = await db.siteVisit.create({
      data: {
        companyId: ctx.companyId,
        leadId: String(body.leadId),
        propertyId: String(body.propertyId),
        agentId: ctx.userId,
        agentName: agent,
        scheduledDate: date,
        scheduledTime: time,
        status: String(body.status || "Confirmed"),
      },
      include: {
        lead: { select: { name: true, mobile: true } },
        property: { select: { title: true, locality: true } },
      },
    });

    await db.followUpTask.create({
      data: {
        companyId: ctx.companyId,
        leadId: created.leadId,
        leadName: created.lead.name,
        leadMobile: created.lead.mobile,
        task: `Post-visit feedback follow-up for ${created.property.title}`,
        taskType: "site_visit_prep",
        agentName: agent,
        dueDate: new Date(Date.now() + 24 * 3600 * 1000).toISOString().split("T")[0],
        dueTime: "Tomorrow 11:00 AM",
        status: "Upcoming",
        priority: "High",
        autoRuleTrigger: "post_visit_24h",
      },
    });

    return NextResponse.json(
      {
        siteVisit: {
          id: created.id,
          leadId: created.leadId,
          leadName: created.lead.name,
          leadMobile: created.lead.mobile,
          propertyId: created.propertyId,
          propertyTitle: created.property.title,
          locality: created.property.locality,
          date: created.scheduledDate,
          time: created.scheduledTime,
          status: created.status,
          agentName: created.agentName || agent,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to schedule site visit:", error);
    return NextResponse.json(
      { error: "Internal server error while scheduling site visit." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ error: "Visit ID is required." }, { status: 400 });
    }

    const existing = await db.siteVisit.findFirst({
      where: { id: String(body.id), companyId: ctx.companyId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Site visit not found." }, { status: 404 });
    }

    await db.siteVisit.update({
      where: { id: existing.id },
      data: {
        ...(body.status ? { status: String(body.status) } : {}),
        ...(body.feedback ? { clientFeedback: String(body.feedback) } : {}),
        ...(body.date ? { scheduledDate: String(body.date) } : {}),
        ...(body.time ? { scheduledTime: String(body.time) } : {}),
        ...(body.latitude !== undefined ? { latitude: Number(body.latitude) } : {}),
        ...(body.longitude !== undefined ? { longitude: Number(body.longitude) } : {}),
      },
    });

    return NextResponse.json({ success: true, message: "Site visit updated successfully." });
  } catch (error) {
    console.error("Failed to update site visit:", error);
    return NextResponse.json(
      { error: "Internal server error while updating site visit." },
      { status: 500 }
    );
  }
}
