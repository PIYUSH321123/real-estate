import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertUserInCompany,
  ForbiddenError,
  handleTenantGuardError,
  NotFoundError,
  requireAnyPermission,
} from "@/lib/tenant-guard";

const PatchTaskSchema = z
  .object({
    action: z.enum(["complete", "snooze", "reassign"]).optional(),
    snoozePreset: z.union([z.number().int().min(1).max(720), z.string().trim().min(1).max(32)]).optional(),
    agentId: z.string().trim().min(1).max(64).optional(),
    agentName: z.string().trim().min(1).max(120).optional(),
    actorName: z.string().trim().max(120).optional(),
  })
  .strict();

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["tasks:view_all", "tasks:view_own", "tasks:create"]);

    const { id } = await params;
    const rawBody = await request.json().catch(() => null);
    const parsed = PatchTaskSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { action, snoozePreset, agentId, agentName } = parsed.data;
    const existing = await db.followUpTask.findFirst({
      where: { id, companyId: ctx.companyId },
    });
    if (!existing) {
      throw new NotFoundError("Task not found");
    }

    const canViewAll = hasPermission(ctx.userRole, "tasks:view_all");
    if (
      !canViewAll &&
      existing.agentId !== ctx.userId &&
      existing.agentName.toLowerCase().trim() !== ctx.userName.toLowerCase().trim()
    ) {
      throw new ForbiddenError("You can only modify your own tasks");
    }

    if (action === "complete") {
      const updated = await db.$transaction(async (tx) => {
        const res = await tx.followUpTask.updateMany({
          where: { id, companyId: ctx.companyId },
          data: { status: "Completed", completedAt: new Date() },
        });
        if (res.count !== 1) throw new NotFoundError("Task not found");

        const fresh = await tx.followUpTask.findFirst({
          where: { id, companyId: ctx.companyId },
        });

        if (existing.leadId) {
          await tx.leadActivity.create({
            data: {
              leadId: existing.leadId,
              type: "task",
              title: "Follow-up Task Completed",
              description: `Task "${existing.task}" was completed by ${ctx.userName}.`,
              operator: ctx.userName,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "task",
            entityId: id,
            action: "COMPLETE",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: { status: { from: existing.status, to: "Completed" } },
          },
        });

        return fresh;
      });

      return NextResponse.json(toJsonSafe({ success: true, data: updated }));
    }

    if (action === "snooze") {
      const preset = snoozePreset ?? "tomorrow";
      let nextDueDate: string;
      let dueDisplay: string;
      if (typeof preset === "number") {
        const d = new Date(Date.now() + preset * 3600 * 1000);
        nextDueDate = d.toISOString().split("T")[0];
        dueDisplay = `${preset}h later`;
      } else if (preset === "4h") {
        const d = new Date(Date.now() + 4 * 3600 * 1000);
        nextDueDate = d.toISOString().split("T")[0];
        dueDisplay = "4h later";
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

      const updated = await db.$transaction(async (tx) => {
        const res = await tx.followUpTask.updateMany({
          where: { id, companyId: ctx.companyId },
          data: {
            dueDate: nextDueDate,
            dueTime: dueDisplay,
            status: "Upcoming",
            overdueDays: 0,
            snoozeCount: existing.snoozeCount + 1,
            snoozedUntil: nextDueDate,
          },
        });
        if (res.count !== 1) throw new NotFoundError("Task not found");

        const fresh = await tx.followUpTask.findFirst({
          where: { id, companyId: ctx.companyId },
        });

        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "task",
            entityId: id,
            action: "SNOOZE",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: { dueDate: nextDueDate, snoozeCount: existing.snoozeCount + 1 },
          },
        });

        return fresh;
      });

      return NextResponse.json(toJsonSafe({ success: true, data: updated }));
    }

    if (agentId || agentName) {
      if (!hasPermission(ctx.userRole, "leads:reassign")) {
        throw new ForbiddenError("Only managers or admins can reassign tasks");
      }

      let resolvedUser;
      if (agentId) {
        resolvedUser = await assertUserInCompany(agentId, ctx.companyId);
      } else {
        const matched = await db.user.findFirst({
          where: {
            companyId: ctx.companyId,
            isActive: true,
            name: { equals: agentName!, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (!matched) throw new NotFoundError("Target agent not found");
        resolvedUser = await assertUserInCompany(matched.id, ctx.companyId);
      }

      const updated = await db.$transaction(async (tx) => {
        await tx.followUpTask.updateMany({
          where: { id, companyId: ctx.companyId },
          data: { agentId: resolvedUser.id, agentName: resolvedUser.name },
        });
        const fresh = await tx.followUpTask.findFirst({
          where: { id, companyId: ctx.companyId },
        });
        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "task",
            entityId: id,
            action: "REASSIGN",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: { agentId: resolvedUser.id, agentName: resolvedUser.name },
          },
        });
        return fresh;
      });

      return NextResponse.json(toJsonSafe({ success: true, data: updated }));
    }

    return NextResponse.json(
      { success: false, error: "Invalid action. Use 'complete', 'snooze', or provide agentId." },
      { status: 400 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update task:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}
