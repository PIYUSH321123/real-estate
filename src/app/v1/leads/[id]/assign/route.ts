import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import {
  assertUserInCompany,
  handleTenantGuardError,
  NotFoundError,
  requirePermission,
} from "@/lib/tenant-guard";

const AssignSchema = z
  .object({
    agentId: z.string().trim().min(1).max(64).optional(),
    agentName: z.string().trim().min(1).max(120).optional(),
    leadIds: z.array(z.string().trim().min(1).max(64)).max(100).optional(),
  })
  .strict()
  .refine((d) => Boolean(d.agentId || d.agentName), {
    message: "agentId or agentName is required",
  });

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "leads:reassign");

    const { id } = await params;
    const rawBody = await req.json().catch(() => null);
    const parsed = AssignSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    // Verify assignee exists in ctx.companyId and company is active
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

    const targets = Array.from(
      new Set(
        parsed.data.leadIds && parsed.data.leadIds.length > 0 ? parsed.data.leadIds : [id]
      )
    );

    const res = await db.$transaction(async (tx) => {
      const verifiedCount = await tx.lead.count({
        where: { id: { in: targets }, companyId: ctx.companyId },
      });
      if (verifiedCount !== targets.length) {
        throw new NotFoundError("Lead not found");
      }

      const updated = await tx.lead.updateMany({
        where: { id: { in: targets }, companyId: ctx.companyId },
        data: {
          assignedTherapistId: targetAgent.id,
          assignedAgentName: targetAgent.name,
        },
      });
      if (updated.count !== targets.length) {
        throw new NotFoundError("Lead not found");
      }

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "lead",
          entityId: targets[0],
          action: "ASSIGN",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            leadIds: targets,
            assignedAgentId: targetAgent.id,
            assignedAgentName: targetAgent.name,
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      success: true,
      count: res.count,
      message: `Successfully assigned ${res.count} lead(s) to ${targetAgent.name}.`,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /v1/leads/[id]/assign error:", error);
    return NextResponse.json({ error: "Failed to assign leads." }, { status: 500 });
  }
}
