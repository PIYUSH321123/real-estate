import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  requireAnyPermission,
} from "@/lib/tenant-guard";

const VALID_TYPES = [
  "Call",
  "Site Visit",
  "Send WhatsApp Brochure",
  "Document Collection",
] as const;

const CreateActivitySchema = z
  .object({
    type: z.enum(VALID_TYPES).default("Call"),
    summary: z.string().trim().min(3, "Summary must be at least 3 characters long").max(500),
    dueDate: z.string().trim().min(1, "Due date is required").max(32),
    assignedToName: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const { id } = await params;
    await assertLeadInCompany(id, ctx.companyId);

    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get("limit") || "100");
    const take = Math.min(Math.max(Number.isFinite(limitParam) ? Math.trunc(limitParam) : 100, 1), 100);

    const rows = await db.crmActivity.findMany({
      where: { leadId: id },
      orderBy: { dueDate: "asc" },
      take,
    });
    const activities = rows.map((r) => ({
      id: r.id,
      leadId: r.leadId,
      type: r.type,
      summary: r.summary,
      dueDate: r.dueDate.toISOString().split("T")[0],
      status: r.status,
      assignedToName: r.assignedToName,
      doneAt: r.doneAt?.toISOString(),
      doneByName: r.doneByName || undefined,
      feedback: r.feedback || undefined,
      nextActivityId: r.nextActivityId || undefined,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    return NextResponse.json(toJsonSafe({ success: true, activities }));
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch activities:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:edit", "tasks:create"]);

    const { id } = await params;
    await assertLeadInCompany(id, ctx.companyId);

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateActivitySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { type, summary, dueDate, assignedToName } = parsed.data;

    const created = await db.$transaction(async (tx) => {
      const act = await tx.crmActivity.create({
        data: {
          leadId: id,
          type,
          summary,
          dueDate: new Date(dueDate),
          assignedToName: assignedToName || ctx.userName,
          status: "pending",
        },
      });

      await tx.chatterMessage.create({
        data: {
          leadId: id,
          type: "system_log",
          channel: "system",
          content: `Scheduled activity: ${act.type} - "${act.summary}" (Assigned to: ${act.assignedToName})`,
          authorId: ctx.userId,
          authorName: ctx.userName,
          authorRole: ctx.userRole,
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "lead",
          entityId: id,
          action: "CREATE_ACTIVITY",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: { activityId: act.id, type: act.type },
        },
      });

      return act;
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        activity: {
          id: created.id,
          leadId: created.leadId,
          type: created.type,
          summary: created.summary,
          dueDate: created.dueDate.toISOString().split("T")[0],
          status: created.status,
          assignedToName: created.assignedToName,
          createdAt: created.createdAt.toISOString(),
        },
        message: `Scheduled ${type} successfully`,
      }),
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create activity:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
