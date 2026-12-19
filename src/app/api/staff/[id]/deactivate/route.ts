import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertUserInCompany,
  handleTenantGuardError,
  requirePermission,
} from "@/lib/tenant-guard";
import { checkScopedRateLimit } from "@/lib/rate-limit";

const DeactivateSchema = z
  .object({
    fallbackQueue: z.string().trim().min(1).max(120).optional().default("Unassigned (Team Lead)"),
  })
  .strict();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (ctx.userRole.toUpperCase() !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only workspace administrators may deactivate team members." },
        { status: 403 }
      );
    }
    requirePermission(ctx, "users:manage");

    const rate = await checkScopedRateLimit({
      scope: "staff_deactivate",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 10,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many deactivation requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const { id } = await params;
    const rawBody = await req.json().catch(() => ({}));
    const parsed = DeactivateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const targetUser = await assertUserInCompany(id, ctx.companyId, { allowInactive: true });

    if (targetUser.id === ctx.userId) {
      return NextResponse.json(
        { error: "You cannot deactivate your own account." },
        { status: 400 }
      );
    }

    const fallbackQueue = parsed.data.fallbackQueue;

    const result = await db.$transaction(async (tx) => {
      if (targetUser.role === "ADMIN" && targetUser.isActive) {
        const otherActiveAdmins = await tx.user.count({
          where: {
            companyId: ctx.companyId,
            role: "ADMIN",
            isActive: true,
            id: { not: targetUser.id },
          },
        });
        if (otherActiveAdmins === 0) {
          throw new Error("LAST_ACTIVE_ADMIN");
        }
      }

      const deactivatedRes = await tx.user.updateMany({
        where: {
          id: targetUser.id,
          companyId: ctx.companyId,
          isActive: true,
        },
        data: {
          isActive: false,
          deactivatedAt: new Date(),
        },
      });

      const reassignedLeads = await tx.lead.updateMany({
        where: {
          companyId: ctx.companyId,
          status: { notIn: ["Lost", "Booked / Won", "Won"] },
          OR: [
            { assignedTherapistId: targetUser.id },
            { assignedAgentName: { equals: targetUser.name, mode: "insensitive" } },
          ],
        },
        data: {
          assignedTherapistId: null,
          assignedAgentName: fallbackQueue,
        },
      });

      const reassignedTasks = await tx.followUpTask.updateMany({
        where: {
          companyId: ctx.companyId,
          status: { not: "Completed" },
          OR: [
            { agentId: targetUser.id },
            { agentName: { equals: targetUser.name, mode: "insensitive" } },
          ],
        },
        data: {
          agentId: null,
          agentName: fallbackQueue,
        },
      });

      if (deactivatedRes.count === 1) {
        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "user",
            entityId: targetUser.id,
            action: "DEACTIVATE",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: {
              status: { from: "ACTIVE", to: "INACTIVE" },
              targetName: targetUser.name,
              reassignedLeadsCount: reassignedLeads.count,
              reassignedTasksCount: reassignedTasks.count,
              fallbackQueue,
            },
          },
        });
      }

      return {
        alreadyInactive: deactivatedRes.count === 0,
        reassignedLeadsCount: reassignedLeads.count,
        reassignedTasksCount: reassignedTasks.count,
      };
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        alreadyInactive: result.alreadyInactive,
        targetUserId: targetUser.id,
        targetUserName: targetUser.name,
        reassignedCount: result.reassignedLeadsCount,
        reassignedTasksCount: result.reassignedTasksCount,
      })
    );
  } catch (error) {
    if (error instanceof Error && error.message === "LAST_ACTIVE_ADMIN") {
      return NextResponse.json(
        { error: "Cannot deactivate the last active workspace administrator." },
        { status: 400 }
      );
    }
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /api/staff/[id]/deactivate error:", error);
    return NextResponse.json({ error: "Failed to deactivate member." }, { status: 500 });
  }
}
