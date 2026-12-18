import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES } from "@/lib/auth/rbac";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import {
  normalizeAndValidateLeadPhone,
  TelephonyService,
  WHATSAPP_APPROVED_TEMPLATES,
  type ApprovedWhatsAppTemplateId,
} from "@/lib/services/telephony-service";
import { evaluateServerCompliance } from "@/lib/services/compliance-server";

const whatsappTemplateSchema = z
  .object({
    leadId: z.string().trim().min(1).max(64),
    templateId: z.enum([
      "brochure_dispatch",
      "site_visit_confirmation",
      "follow_up_reminder",
      "callback_confirmation",
    ]),
    templateParams: z
      .object({
        projectName: z.string().trim().min(1).max(120).optional(),
        slot: z.string().trim().min(1).max(80).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    const body = await req.json().catch(() => null);
    const parsed = whatsappTemplateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Valid leadId and approved templateId are required." },
        { status: 400 }
      );
    }

    const hourlyLimit = Number.parseInt(process.env.TELEPHONY_USER_HOURLY_LIMIT || "20", 10) || 20;
    const userRate = await checkScopedRateLimit({
      scope: "telephony_user_whatsapp",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: hourlyLimit,
      windowMinutes: 60,
    });
    if (!userRate.allowed) {
      return NextResponse.json(
        { success: false, error: "Hourly WhatsApp rate limit exceeded for your account." },
        { status: 429 }
      );
    }

    const dailyCap = Number.parseInt(process.env.TELEPHONY_COMPANY_DAILY_CAP || "100", 10) || 100;
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const companyTodayCount = await db.whatsAppMessage.count({
      where: { companyId: session.companyId, createdAt: { gte: startOfDay } },
    });
    if (companyTodayCount >= dailyCap) {
      return NextResponse.json(
        { success: false, error: "Company daily WhatsApp cap reached." },
        { status: 429 }
      );
    }

    const lead = await db.lead.findFirst({
      where: { id: parsed.data.leadId, companyId: session.companyId },
      select: {
        id: true,
        name: true,
        mobile: true,
        phoneE164: true,
        locality: true,
        bhk: true,
        whatsappOptIn: true,
      },
    });
    if (!lead) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }

    const leadPhoneE164 = normalizeAndValidateLeadPhone(lead.phoneE164 || lead.mobile);
    if (!leadPhoneE164) {
      return NextResponse.json(
        { success: false, error: "Lead does not have a valid WhatsApp phone number." },
        { status: 400 }
      );
    }

    // Enforce opt-in consent, opt-out list, and full server compliance gate (Consent + DND + window)
    if (lead.whatsappOptIn !== true) {
      return NextResponse.json(
        { success: false, error: "Lead has not opted in to WhatsApp messages." },
        { status: 403 }
      );
    }

    const compliance = await evaluateServerCompliance({
      companyId: session.companyId,
      phoneE164: leadPhoneE164,
      contactId: lead.id,
      contactName: lead.name,
      leadId: lead.id,
      channel: "whatsapp",
      purpose: "service",
      triggeredBy: `WhatsApp Template (${parsed.data.templateId})`,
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

    const templateId: ApprovedWhatsAppTemplateId = parsed.data.templateId;
    const projectName =
      parsed.data.templateParams?.projectName ||
      [lead.bhk, lead.locality].filter(Boolean).join(" in ") ||
      "our listed properties";
    const renderedMessage = WHATSAPP_APPROVED_TEMPLATES[templateId]({
      leadName: lead.name,
      projectName,
      slot: parsed.data.templateParams?.slot,
    });

    const result = await TelephonyService.sendWhatsAppTemplate({
      leadId: lead.id,
      leadName: lead.name,
      leadPhoneE164,
      companyId: session.companyId,
      agentName: session.name,
      templateId,
      renderedMessage,
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: ("statusCode" in result && result.statusCode) || 400 }
      );
    }

    return NextResponse.json(result);
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed to dispatch WhatsApp:", error);
    return NextResponse.json(
      { success: false, error: "Failed to dispatch WhatsApp" },
      { status: 500 }
    );
  }
}
