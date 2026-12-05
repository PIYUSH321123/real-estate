import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";

export async function GET(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const agentParam = searchParams.get("agent");

    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);
    let tasks = [...bootstrap.followUps];

    if (ctx.userRole === "SALES_AGENT") {
      tasks = tasks.filter(
        (t) => (t.agentName || "").toLowerCase().trim() === ctx.userName.toLowerCase().trim()
      );
    } else if (agentParam && agentParam !== "all") {
      tasks = tasks.filter(
        (t) => (t.agentName || "").toLowerCase().trim() === agentParam.toLowerCase().trim()
      );
    }

    if (statusParam && statusParam !== "all") {
      tasks = tasks.filter((t) => t.status === statusParam);
    }

    const dueToday = bootstrap.followUps.filter((t) => t.status === "Due today").length;
    const overdue = bootstrap.followUps.filter((t) => t.status === "Overdue").length;
    const completedThisWeek = bootstrap.followUps.filter((t) => t.status === "Completed").length;

    return NextResponse.json({
      success: true,
      data: tasks,
      summary: {
        dueToday,
        overdue,
        completedThisWeek,
      },
    });
  } catch (error) {
    console.error("Failed to load tasks:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch tasks" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await request.json();
    const { leadId, leadName, task, agentName, dueDate, dueTime, priority, taskType } = body;

    if (!leadName || !task) {
      return NextResponse.json(
        { success: false, error: "leadName and task are required" },
        { status: 400 }
      );
    }

    const created = await db.followUpTask.create({
      data: {
        companyId: ctx.companyId,
        leadId: leadId || null,
        leadName: String(leadName),
        task: String(task),
        taskType: String(taskType || "call"),
        agentName: String(agentName || ctx.userName),
        agentId: ctx.userId,
        dueDate: String(dueDate || new Date().toISOString().split("T")[0]),
        dueTime: String(dueTime || "Today"),
        status: "Due today",
        priority: String(priority || "Medium"),
      },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error("Failed to create task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create task" },
      { status: 500 }
    );
  }
}
