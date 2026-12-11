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
    requirePermission(ctx, "users:manage");

    const { id } = await params;
    const rawBody = await req.json().catch(() => ({}));
    const parsed = DeactivateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const targetUser = await assertUserInCompany(id, ctx.companyId);
    const fallbackQueue = parsed.data.fallbackQueue;

    const result = await db.$transaction(async (tx) => {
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
            targetName: targetUser.name,
            reassignedLeadsCount: reassignedLeads.count,
            reassignedTasksCount: reassignedTasks.count,
            fallbackQueue,
          },
        },
      });

      return {
        reassignedLeadsCount: reassignedLeads.count,
        reassignedTasksCount: reassignedTasks.count,
      };
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        targetUserId: targetUser.id,
        targetUserName: targetUser.name,
        reassignedCount: result.reassignedLeadsCount,
        reassignedTasksCount: result.reassignedTasksCount,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /api/staff/[id]/deactivate error:", error);
    return NextResponse.json({ error: "Failed to deactivate user." }, { status: 500 });
  }
}
