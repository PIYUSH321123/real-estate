import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { CrmActivityType } from "@/types/real-estate";

const VALID_TYPES: CrmActivityType[] = [
  "Call",
  "Site Visit",
  "Send WhatsApp Brochure",
  "Document Collection",
];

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
    const lead = await db.lead.findFirst({ where: { id, companyId: ctx.companyId }, select: { id: true } });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }
    const rows = await db.crmActivity.findMany({
      where: { leadId: id },
      orderBy: { dueDate: "asc" },
    });
    const activities = rows.map((r) => ({
      id: r.id,
      leadId: r.leadId,
      type: r.type,
      summary: r.summary,
      dueDate: r.dueDate.toISOString().split("T")[0],
      status: r.status,
      assignedToName: r.assignedToName,
      doneAt: r.doneAt?.toISOString(),
      doneByName: r.doneByName || undefined,
      feedback: r.feedback || undefined,
      nextActivityId: r.nextActivityId || undefined,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    return NextResponse.json({ success: true, activities });
  } catch (error) {
    console.error("Failed to fetch activities:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const lead = await db.lead.findFirst({ where: { id, companyId: ctx.companyId }, select: { id: true } });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const body = await req.json();
    const {
      type = "Call",
      summary,
      dueDate,
      assignedToName = ctx.userName,
    } = body;

    if (!summary || String(summary).trim().length < 3) {
      return NextResponse.json(
        { error: "Summary must be at least 3 characters long" },
        { status: 400 }
      );
    }
    if (!dueDate) {
      return NextResponse.json({ error: "Due date is required" }, { status: 400 });
    }
    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json(
        { error: `Invalid activity type. Allowed: ${VALID_TYPES.join(", ")}` },
        { status: 400 }
      );
    }

    const created = await db.crmActivity.create({
      data: {
        leadId: id,
        type,
        summary: String(summary).trim(),
        dueDate: new Date(dueDate),
        assignedToName: String(assignedToName),
        status: "pending",
      },
    });

    await db.chatterMessage.create({
      data: {
        leadId: id,
        type: "system_log",
        channel: "system",
        content: `Scheduled activity: ${created.type} - "${created.summary}" (Assigned to: ${created.assignedToName})`,
        authorId: ctx.userId,
        authorName: ctx.userName,
        authorRole: ctx.userRole,
      },
    });

    return NextResponse.json(
      {
        success: true,
        activity: {
          id: created.id,
          leadId: created.leadId,
          type: created.type,
          summary: created.summary,
          dueDate: created.dueDate.toISOString().split("T")[0],
          status: created.status,
          assignedToName: created.assignedToName,
          createdAt: created.createdAt.toISOString(),
        },
        message: `Scheduled ${type} successfully`,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create activity:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
