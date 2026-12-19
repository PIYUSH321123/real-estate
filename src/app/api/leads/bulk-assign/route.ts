import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertUserInCompany,
  handleTenantGuardError,
  NotFoundError,
  requirePermission,
} from "@/lib/tenant-guard";

const BulkAssignSchema = z
  .object({
    leadIds: z.array(z.string().trim().min(1).max(64)).min(1).max(100),
    agentId: z.string().trim().min(1).max(64).optional(),
    agentName: z.string().trim().min(1).max(120).optional(),
  })
  .strict()
  .refine((d) => Boolean(d.agentId || d.agentName), {
    message: "agentId or agentName is required",
  });

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "leads:reassign");

    const rawBody = await req.json().catch(() => null);
    const parsed = BulkAssignSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const uniqueLeadIds = Array.from(new Set(parsed.data.leadIds));

    let targetAgent;
    if (parsed.data.agentId) {
      targetAgent = await assertUserInCompany(parsed.data.agentId, ctx.companyId);
    } else {
      const matched = await db.user.findFirst({
        where: {
          companyId: ctx.companyId,
          isActive: true,
          name: { equals: parsed.data.agentName!, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (!matched) {
        throw new NotFoundError("Assigned agent not found");
      }
      targetAgent = await assertUserInCompany(matched.id, ctx.companyId);
    }

    const result = await db.$transaction(async (tx) => {
      const verifiedCount = await tx.lead.count({
        where: {
          id: { in: uniqueLeadIds },
          companyId: ctx.companyId,
        },
      });
      if (verifiedCount !== uniqueLeadIds.length) {
        throw new NotFoundError("One or more leads not found");
      }

      const updated = await tx.lead.updateMany({
        where: {
          id: { in: uniqueLeadIds },
          companyId: ctx.companyId,
        },
        data: {
          assignedTherapistId: targetAgent.id,
          assignedAgentName: targetAgent.name,
        },
      });

      if (updated.count !== uniqueLeadIds.length) {
        throw new NotFoundError("One or more leads could not be updated");
      }

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "lead",
          entityId: uniqueLeadIds[0],
          action: "BULK_ASSIGN",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            leadIds: uniqueLeadIds,
            assignedAgentId: targetAgent.id,
            assignedAgentName: targetAgent.name,
            count: updated.count,
          },
        },
      });

      return updated.count;
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        count: result,
        assignedAgentId: targetAgent.id,
        assignedAgentName: targetAgent.name,
        leadIds: uniqueLeadIds,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /api/leads/bulk-assign error:", error);
    return NextResponse.json({ error: "Failed to bulk assign leads." }, { status: 500 });
  }
}
