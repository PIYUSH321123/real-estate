import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { toJsonSafe } from "@/lib/serialize";
import { evaluateServerCompliance } from "@/lib/services/compliance-server";
import { toE164 } from "@/lib/utils/phone-normalize";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

const SendWhatsAppSchema = z
  .object({
    leadId: z.string().min(1).max(64).optional(),
    phone: z.string().max(32).optional(),
    contactName: z.string().max(120).optional(),
    message: z.string().min(1, "message is required").max(4000),
    attachmentType: z.string().max(64).optional(),
    attachmentTitle: z.string().max(200).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const { searchParams } = new URL(req.url);
    const leadId = searchParams.get("leadId");
    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    const canViewAll =
      hasPermission(ctx.userRole, "leads:view_all") ||
      hasPermission(ctx.userRole, "leads:view_team");

    if (leadId) {
      const lead = await assertLeadInCompany(leadId, ctx.companyId);
      const [messages, activities] = await Promise.all([
        db.whatsAppMessage.findMany({
          where: { companyId: ctx.companyId, leadId: lead.id },
          orderBy: { createdAt: "asc" },
          take: 100,
        }),
        db.leadActivity.findMany({
          where: { leadId: lead.id, type: { in: ["whatsapp", "form"] } },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
      ]);
      return NextResponse.json(
        toJsonSafe({
          success: true,
          lead: {
            ...lead,
            mobile: canViewFullPhone ? lead.mobile : maskPhoneNumber(lead.mobile),
            phone: canViewFullPhone ? lead.phone : lead.phone ? maskPhoneNumber(lead.phone) : null,
            phoneE164: canViewFullPhone ? lead.phoneE164 : lead.phoneE164 ? maskPhoneNumber(lead.phoneE164) : null,
          },
          messages: messages.map((m) => ({
            ...m,
            phone: canViewFullPhone ? m.phone : maskPhoneNumber(m.phone),
          })),
          activities,
        })
      );
    }

    const leadWhere = scopeByOwnership(
      ctx,
      { companyId: ctx.companyId },
      {
        viewAllPermissions: ["leads:view_all", "leads:view_team"],
        ownerIdField: "assignedTherapistId",
        ownerNameField: "assignedAgentName",
      }
    );
    const leads = await db.lead.findMany({
      where: leadWhere,
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    const visibleLeadIds = leads.map((l) => l.id);

    const messages = await db.whatsAppMessage.findMany({
      where: canViewAll
        ? { companyId: ctx.companyId }
        : { companyId: ctx.companyId, leadId: { in: visibleLeadIds } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({
      success: true,
      threadsCount: leads.length,
      leads: leads.map((l) => ({
        id: l.id,
        name: l.name,
        mobile: canViewFullPhone ? l.mobile : maskPhoneNumber(l.mobile),
        locality: l.locality || "",
        bhk: l.bhk || "",
        budget: l.budgetDisplay || "",
        status: l.status,
      })),
      messages: messages.map((m) => ({
        ...m,
        phone: canViewFullPhone ? m.phone : maskPhoneNumber(m.phone),
      })),
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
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
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const rawBody = await req.json();
    const parsed = SendWhatsAppSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { leadId, phone, contactName, message, attachmentType, attachmentTitle } = parsed.data;
    const lead = leadId ? await assertLeadInCompany(leadId, ctx.companyId) : null;
    const targetPhoneRaw = lead?.phoneE164 || lead?.mobile || phone || "";
    const targetPhoneE164 = targetPhoneRaw ? toE164(targetPhoneRaw) : "";

    if (!targetPhoneE164) {
      return NextResponse.json(
        { success: false, error: "A valid phone number or lead with phone is required." },
        { status: 400 }
      );
    }

    const compliance = await evaluateServerCompliance({
      companyId: ctx.companyId,
      phoneE164: targetPhoneE164,
      contactId: lead?.contactId || lead?.id,
      contactName: contactName || lead?.name || "Client",
      leadId: lead?.id,
      channel: "whatsapp",
      purpose: "service",
      triggeredBy: "WhatsApp Inbox",
    });

    if (!compliance.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: compliance.decision === "Deferred" ? "COMPLIANCE_DEFERRED" : "COMPLIANCE_BLOCKED",
          error: compliance.reason,
          checks: compliance.checks,
        },
        { status: 403 }
      );
    }

    const saved = await db.whatsAppMessage.create({
      data: {
        companyId: ctx.companyId,
        leadId: lead?.id || null,
        contactName: contactName || lead?.name || "Client",
        phone: phone || lead?.mobile || "",
        sender: "agent",
        content: attachmentTitle ? `${message} [Attachment: ${attachmentTitle}]` : message,
        messageType: attachmentType || "text",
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

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json(
      {
        success: true,
        message: {
          ...saved,
          phone: canViewFullPhone ? saved.phone : maskPhoneNumber(saved.phone),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to send WhatsApp message:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send WhatsApp message" },
      { status: 500 }
    );
  }
}
