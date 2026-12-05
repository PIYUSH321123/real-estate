import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const { id } = await params;
    const lead = await db.lead.findFirst({ where: { id, companyId: ctx.companyId }, select: { id: true } });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const [chatterRows, activityRows] = await Promise.all([
      db.chatterMessage.findMany({ where: { leadId: id }, orderBy: { createdAt: "asc" } }),
      db.crmActivity.findMany({ where: { leadId: id }, orderBy: { dueDate: "asc" } }),
    ]);

    return NextResponse.json({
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
    });
  } catch (error) {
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

    const { id } = await params;
    const lead = await db.lead.findFirst({ where: { id, companyId: ctx.companyId }, select: { id: true } });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const body = await req.json();
    const {
      type = "internal_note",
      channel = "internal",
      content,
      authorName = ctx.userName,
      authorRole = ctx.userRole,
      mentions: explicitMentions,
      metadata,
    } = body;

    if (!content || !String(content).trim()) {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }

    let mentions: string[] = Array.isArray(explicitMentions) ? explicitMentions : [];
    if (!explicitMentions) {
      const matches = String(content).match(/@([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/g);
      mentions = matches ? matches.map((m: string) => m.substring(1).trim()) : [];
    }

    const newMsg = await db.chatterMessage.create({
      data: {
        leadId: id,
        type,
        channel,
        content: String(content).trim(),
        authorId: ctx.userId,
        authorName: String(authorName),
        authorRole: String(authorRole),
        mentions,
        metadata: metadata ?? undefined,
      },
    });

    if (mentions.length > 0) {
      await db.notification.createMany({
        data: mentions.map((mentionName) => ({
          companyId: ctx.companyId,
          userName: mentionName,
          type: "task",
          title: "Tagged in Lead Internal Note",
          message: `${newMsg.authorName} tagged you: "${newMsg.content.slice(0, 90)}"`,
          linkUrl: `/leads/${id}`,
          severity: "info",
        })),
      });
    }

    return NextResponse.json(
      {
        success: true,
        message: newMsg,
        chatter: {
          ...newMsg,
          createdAt: newMsg.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create chatter message:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
