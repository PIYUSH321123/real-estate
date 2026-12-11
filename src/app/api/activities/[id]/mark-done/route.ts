import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();
    const { feedback, doneByName = ctx.userName, scheduleNext } = body;

    if (!feedback || !String(feedback).trim()) {
      return NextResponse.json(
        { error: "Activity feedback/outcome notes are required" },
        { status: 400 }
      );
    }

    const existing = await db.crmActivity.findUnique({
      where: { id },
      include: { lead: { select: { companyId: true } } },
    });

    if (!existing || existing.lead.companyId !== ctx.companyId) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }

    let nextActivity = null;
    if (scheduleNext?.type && scheduleNext?.summary && scheduleNext?.dueDate) {
      nextActivity = await db.crmActivity.create({
        data: {
          leadId: existing.leadId,
          type: String(scheduleNext.type),
          summary: String(scheduleNext.summary).trim(),
          dueDate: new Date(scheduleNext.dueDate),
          assignedToName: existing.assignedToName || doneByName,
          status: "pending",
        },
      });
    }

    await db.crmActivity.updateMany({
      where: { id, leadId: existing.leadId },
      data: {
        status: "done",
        doneAt: new Date(),
        doneByName: String(doneByName),
        feedback: String(feedback).trim(),
        nextActivityId: nextActivity?.id || null,
      },
    });
    const activity = await db.crmActivity.findUnique({ where: { id } });

    await db.chatterMessage.create({
      data: {
        leadId: existing.leadId,
        type: "system_log",
        channel: "system",
        content: `Completed activity: ${existing.type} ("${existing.summary}"). Outcome: ${String(feedback).trim()}`,
        authorId: ctx.userId,
        authorName: String(doneByName),
        authorRole: ctx.userRole,
      },
    });

    return NextResponse.json({
      success: true,
      activity,
      nextActivity,
      message: nextActivity
        ? `Activity marked done and next ${nextActivity.type} scheduled!`
        : "Activity marked done successfully.",
    });
  } catch (error: unknown) {
    console.error("Failed to mark activity done:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
