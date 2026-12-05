import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const leadId = searchParams.get("leadId");

    if (leadId) {
      const [lead, messages, activities] = await Promise.all([
        db.lead.findFirst({ where: { id: leadId, companyId: ctx.companyId } }),
        db.whatsAppMessage.findMany({
          where: { companyId: ctx.companyId, leadId },
          orderBy: { createdAt: "asc" },
        }),
        db.leadActivity.findMany({
          where: { leadId, type: { in: ["whatsapp", "form"] } },
          orderBy: { createdAt: "desc" },
        }),
      ]);
      return NextResponse.json({ success: true, lead, messages, activities });
    }

    const [leads, messages] = await Promise.all([
      db.lead.findMany({ where: { companyId: ctx.companyId }, orderBy: { updatedAt: "desc" } }),
      db.whatsAppMessage.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "asc" } }),
    ]);

    return NextResponse.json({
      success: true,
      threadsCount: leads.length,
      leads: leads.map((l) => ({
        id: l.id,
        name: l.name,
        mobile: l.mobile,
        locality: l.locality || "",
        bhk: l.bhk || "",
        budget: l.budgetDisplay || "",
        status: l.status,
      })),
      messages,
    });
  } catch (error) {
    console.error("Failed to fetch WhatsApp conversations:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch WhatsApp conversations" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    const { leadId, phone, contactName, message, attachmentType, attachmentTitle } = body;

    if (!message) {
      return NextResponse.json(
        { success: false, error: "message is required" },
        { status: 400 }
      );
    }

    const lead = leadId
      ? await db.lead.findFirst({ where: { id: String(leadId), companyId: ctx.companyId } })
      : null;

    const saved = await db.whatsAppMessage.create({
      data: {
        companyId: ctx.companyId,
        leadId: lead?.id || null,
        contactName: String(contactName || lead?.name || "Client"),
        phone: String(phone || lead?.mobile || ""),
        sender: "agent",
        content: attachmentTitle ? `${message} [Attachment: ${attachmentTitle}]` : String(message),
        messageType: attachmentType ? String(attachmentType) : "text",
        status: "sent",
      },
    });

    if (lead) {
      await db.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "whatsapp",
          title: attachmentType ? `WhatsApp ${attachmentType} Dispatched` : "WhatsApp Message Sent",
          description: saved.content,
          operator: ctx.userName,
        },
      });
    }

    return NextResponse.json({ success: true, message: saved }, { status: 201 });
  } catch (error) {
    console.error("Failed to send WhatsApp message:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send WhatsApp message" },
      { status: 500 }
    );
  }
}
