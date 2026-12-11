import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { Prisma } from "@/generated/prisma/index";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  requireAnyPermission,
} from "@/lib/tenant-guard";

const CreateChatterSchema = z
  .object({
    type: z.enum(["internal_note", "system_log", "whatsapp", "call", "email"]).default("internal_note"),
    channel: z.enum(["internal", "system", "whatsapp", "call", "email"]).default("internal"),
    content: z.string().trim().min(1, "Content is required").max(4000),
    mentions: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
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

    const [chatterRows, activityRows] = await Promise.all([
      db.chatterMessage.findMany({ where: { leadId: id }, orderBy: { createdAt: "asc" }, take }),
      db.crmActivity.findMany({ where: { leadId: id }, orderBy: { dueDate: "asc" }, take }),
    ]);

    return NextResponse.json(
      toJsonSafe({
        success: true,
        chatter: chatterRows.map((c) => ({
          id: c.id,
          leadId: c.leadId,
          type: c.type,
          channel: c.channel,
          content: c.content,
          authorId: c.authorId || undefined,
          authorName: c.authorName,
          authorRole: c.authorRole || undefined,
          mentions: c.mentions,
          createdAt: c.createdAt.toISOString(),
        })),
        activities: activityRows.map((a) => ({
          id: a.id,
          leadId: a.leadId,
          type: a.type,
          summary: a.summary,
          dueDate: a.dueDate.toISOString().split("T")[0],
          status: a.status,
          assignedToName: a.assignedToName,
          doneAt: a.doneAt?.toISOString(),
          doneByName: a.doneByName || undefined,
          feedback: a.feedback || undefined,
          createdAt: a.createdAt.toISOString(),
        })),
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch chatter:", error);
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
    requireAnyPermission(ctx, ["leads:edit", "leads:view_all", "leads:view_team", "leads:view_own"]);

    const { id } = await params;
    await assertLeadInCompany(id, ctx.companyId);

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateChatterSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { type, channel, content, mentions: explicitMentions, metadata } = parsed.data;

    let mentions: string[] = Array.isArray(explicitMentions) ? explicitMentions : [];
    if (!explicitMentions) {
      const matches = content.match(/@([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/g);
      mentions = matches ? matches.map((m) => m.substring(1).trim()) : [];
    }

    const newMsg = await db.$transaction(async (tx) => {
      const created = await tx.chatterMessage.create({
        data: {
          leadId: id,
          type,
          channel,
          content,
          authorId: ctx.userId,
          authorName: ctx.userName,
          authorRole: ctx.userRole,
          mentions,
          metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });

      if (mentions.length > 0) {
        await tx.notification.createMany({
          data: mentions.map((mentionName) => ({
            companyId: ctx.companyId,
            userName: mentionName,
            type: "task",
            title: "Tagged in Lead Internal Note",
            message: `${created.authorName} tagged you: "${created.content.slice(0, 90)}"`,
            linkUrl: `/leads/${id}`,
            severity: "info",
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "lead",
          entityId: id,
          action: "ADD_CHATTER",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: { chatterId: created.id, type, channel },
        },
      });

      return created;
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        message: newMsg,
        chatter: {
          ...newMsg,
          createdAt: newMsg.createdAt.toISOString(),
        },
      }),
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create chatter message:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
