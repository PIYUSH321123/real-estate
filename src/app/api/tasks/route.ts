import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";
import { UserRole } from "@/types/real-estate";

// GET /api/tasks - Retrieve role-scoped tasks with filtering and summary
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status"); // "Due today" | "Overdue" | "Upcoming" | "Completed" | "all"
    const agentParam = searchParams.get("agent");
    const role = (request.headers.get("x-user-role") as UserRole) || "SALES_AGENT";
    const currentUserName = request.headers.get("x-user-name") || "Sameer Khan";

    let tasks = [...gharsetuStore.followUps];

    // RBAC: Agents see only their assigned tasks unless manager or admin
    if (role === "SALES_AGENT") {
      tasks = tasks.filter(
        (t) => (t.agentName || "").toLowerCase().trim() === currentUserName.toLowerCase().trim()
      );
    } else if (agentParam && agentParam !== "all") {
      tasks = tasks.filter(
        (t) => (t.agentName || "").toLowerCase().trim() === agentParam.toLowerCase().trim()
      );
    }

    // Status filter
    if (statusParam && statusParam !== "all") {
      tasks = tasks.filter((t) => t.status === statusParam);
    }

    const dueToday = gharsetuStore.followUps.filter((t) => t.status === "Due today").length;
    const overdue = gharsetuStore.followUps.filter((t) => t.status === "Overdue").length;
    const completedThisWeek = gharsetuStore.followUps.filter((t) => t.status === "Completed").length;

    return NextResponse.json({
      success: true,
      data: tasks,
      summary: {
        dueToday,
        overdue,
        completedThisWeek,
        scorecards: gharsetuStore.getAgentScorecards(),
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

// POST /api/tasks - Create follow-up task
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { leadId, leadName, task, agentName, dueDate, dueTime, priority, taskType } = body;

    if (!leadName || !task) {
      return NextResponse.json(
        { success: false, error: "leadName and task are required" },
        { status: 400 }
      );
    }

    const createdTask = gharsetuStore.addFollowUp({
      leadId: leadId || `lead-${Date.now()}`,
      leadName,
      task,
      taskType: taskType || "call",
      agentName: agentName || "Sameer Khan",
      dueDate: dueDate || new Date().toISOString().split("T")[0],
      dueTime: dueTime || "Today",
      status: "Due today",
      priority: priority || "Medium",
    });

    return NextResponse.json(
      { success: true, data: createdTask },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create task" },
      { status: 500 }
    );
  }
}
