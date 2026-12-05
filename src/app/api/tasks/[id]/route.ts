import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { action, snoozePreset } = body;

    const existing = await db.followUpTask.findFirst({
      where: { id, companyId: ctx.companyId },
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });
    }

    if (action === "complete") {
      const updated = await db.followUpTask.update({
        where: { id },
        data: { status: "Completed", completedAt: new Date() },
      });

      if (existing.leadId) {
        await db.leadActivity.create({
          data: {
            leadId: existing.leadId,
            type: "task",
            title: "Follow-up Task Completed",
            description: `Task "${existing.task}" was completed by ${ctx.userName}.`,
            operator: ctx.userName,
          },
        });
      }

      return NextResponse.json({ success: true, data: updated });
    }

    if (action === "snooze") {
      const preset = snoozePreset || "tomorrow";
      let nextDueDate: string;
      let dueDisplay: string;
      if (typeof preset === "number") {
        const d = new Date(Date.now() + preset * 3600 * 1000);
        nextDueDate = d.toISOString().split("T")[0];
        dueDisplay = `${preset}h later`;
      } else if (preset === "tomorrow") {
        const d = new Date(Date.now() + 24 * 3600 * 1000);
        nextDueDate = d.toISOString().split("T")[0];
        dueDisplay = "Tomorrow 10:00 AM";
      } else if (preset === "next_week") {
        const d = new Date(Date.now() + 7 * 24 * 3600 * 1000);
        nextDueDate = d.toISOString().split("T")[0];
        dueDisplay = "Next Week";
      } else {
        nextDueDate = String(preset);
        dueDisplay = String(preset);
      }

      const updated = await db.followUpTask.update({
        where: { id },
        data: {
          dueDate: nextDueDate,
          dueTime: dueDisplay,
          status: "Upcoming",
          overdueDays: 0,
          snoozeCount: existing.snoozeCount + 1,
          snoozedUntil: nextDueDate,
        },
      });
      return NextResponse.json({ success: true, data: updated });
    }

    if (body.agentName) {
      const updated = await db.followUpTask.update({
        where: { id },
        data: { agentName: String(body.agentName) },
      });
      return NextResponse.json({ success: true, data: updated });
    }

    return NextResponse.json(
      { success: false, error: "Invalid action. Use 'complete' or 'snooze'." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Failed to update task:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}
