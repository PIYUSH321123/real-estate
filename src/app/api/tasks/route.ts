import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import {
  assertLeadInCompany,
  assertUserInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

const CreateTaskSchema = z
  .object({
    leadId: z.string().min(1).max(64).optional(),
    leadName: z.string().min(1).max(120).optional(),
    task: z.string().min(1, "task is required").max(500),
    agentId: z.string().min(1).max(64).optional(),
    agentName: z.string().min(1).max(120).optional(),
    dueDate: z.string().min(1).max(32).optional(),
    dueTime: z.string().min(1).max(64).optional(),
    priority: z.enum(["Low", "Medium", "High"]).optional(),
    taskType: z.string().min(1).max(64).optional(),
  })
  .strict();

export async function GET(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["tasks:view_all", "tasks:view_own"]);

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const agentParam = searchParams.get("agent");

    const canViewAll = hasPermission(ctx.userRole, "tasks:view_all");
    const baseWhere: Record<string, unknown> = {
      companyId: ctx.companyId,
    };

    const scopedWhere = scopeByOwnership(ctx, baseWhere, {
      viewAllPermissions: ["tasks:view_all"],
      ownerIdField: "agentId",
      ownerNameField: "agentName",
    });

    const allScopedTasks = await db.followUpTask.findMany({
      where: scopedWhere,
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    let tasks = allScopedTasks.map((t) => ({
      id: t.id,
      leadId: t.leadId || "",
      leadName: t.leadName || "",
      leadMobile: canViewFullPhone ? t.leadMobile || "" : maskPhoneNumber(t.leadMobile || ""),
      task: t.task,
      taskType: t.taskType,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
      agentId: t.agentId || "",
      agentName: t.agentName || ctx.userName,
      status: t.status,
      priority: t.priority,
    }));

    if (canViewAll && agentParam && agentParam !== "all") {
      tasks = tasks.filter(
        (t) => t.agentName.toLowerCase().trim() === agentParam.toLowerCase().trim()
      );
    }

    if (statusParam && statusParam !== "all") {
      tasks = tasks.filter((t) => t.status === statusParam);
    }

    const dueToday = allScopedTasks.filter((t) => t.status === "Due today").length;
    const overdue = allScopedTasks.filter((t) => t.status === "Overdue").length;
    const completedThisWeek = allScopedTasks.filter((t) => t.status === "Completed").length;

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
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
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
    requirePermission(ctx, "tasks:create");

    const body = await request.json();
    const parsed = CreateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (!data.leadId && !data.leadName) {
      return NextResponse.json(
        { success: false, error: "Either leadId or leadName is required" },
        { status: 400 }
      );
    }

    let resolvedLeadId: string | null = null;
    let resolvedLeadName = data.leadName || "";
    let resolvedLeadMobile = "";
    if (data.leadId) {
      const verifiedLead = await assertLeadInCompany(data.leadId, ctx.companyId);
      resolvedLeadId = verifiedLead.id;
      resolvedLeadName = verifiedLead.name;
      resolvedLeadMobile = verifiedLead.mobile;
    }

    let resolvedAgentId = ctx.userId;
    let resolvedAgentName = data.agentName || ctx.userName;
    if (data.agentId) {
      const verifiedAgent = await assertUserInCompany(data.agentId, ctx.companyId);
      resolvedAgentId = verifiedAgent.id;
      resolvedAgentName = verifiedAgent.name;
    }

    const created = await db.followUpTask.create({
      data: {
        companyId: ctx.companyId,
        leadId: resolvedLeadId,
        leadName: resolvedLeadName,
        leadMobile: resolvedLeadMobile,
        task: data.task,
        taskType: data.taskType || "call",
        agentName: resolvedAgentName,
        agentId: resolvedAgentId,
        dueDate: data.dueDate || new Date().toISOString().split("T")[0],
        dueTime: data.dueTime || "Today",
        status: "Due today",
        priority: data.priority || "Medium",
      },
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json(
      {
        success: true,
        data: {
          ...created,
          leadMobile: canViewFullPhone
            ? created.leadMobile || ""
            : maskPhoneNumber(created.leadMobile || ""),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create task" },
      { status: 500 }
    );
  }
}
