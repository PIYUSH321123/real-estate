import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";
import { ComplianceGateService } from "@/lib/services/compliance-gate";
import { toE164 } from "@/lib/utils/phone-normalize";

const AiCallSchema = z.object({
  leadId: z.string().optional(),
  contactId: z.string().optional(),
  contactName: z.string().optional(),
  phone: z.string().min(7, "Phone number is required"),
  purpose: z.enum(["service", "promotional"]).optional().default("service"),
  channel: z.literal("call").optional().default("call"),
  triggeredBy: z.string().optional().default("AI Voice Assistant"),
  overrideIstHour: z.number().int().min(0).max(23).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rawBody = await req.json();
    const parsed = AiCallSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const phoneE164 = toE164(data.phone);
    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);

    const lead =
      (data.leadId ? bootstrap.leads.find((l) => l.id === data.leadId) : undefined) ||
      bootstrap.leads.find((l) => toE164(l.mobile) === phoneE164);

    const contact =
      bootstrap.contacts.find((c) => toE164(c.phone) === phoneE164) ||
      (data.contactId ? bootstrap.contacts.find((c) => c.id === data.contactId) : undefined);

    const evaluation = ComplianceGateService.evaluate({
      contactId: contact?.id || lead?.contactId || "",
      contactName: data.contactName || lead?.name || contact?.name || phoneE164,
      phone: phoneE164,
      leadId: lead?.id,
      channel: data.channel,
      purpose: data.purpose,
      triggeredBy: data.triggeredBy,
      overrideIstHour: data.overrideIstHour,
      consents: bootstrap.consents,
      optOuts: bootstrap.optOuts,
      recentLogs: bootstrap.complianceLogs,
      leadPastCalls: [],
    });

    await db.complianceLog.create({
      data: {
        companyId: ctx.companyId,
        phoneE164,
        channel: data.channel,
        decision: evaluation.decision,
        reason: evaluation.reason,
        ruleTriggered: data.triggeredBy,
      },
    });

    if (evaluation.decision === "Allowed" && lead) {
      await db.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "call",
          title: `AI Voice Call Initiated (${evaluation.numberSeries || "1600"})`,
          description: evaluation.reason,
          operator: data.triggeredBy,
        },
      });
    }

    return NextResponse.json({
      success: evaluation.decision === "Allowed",
      decision: evaluation.decision,
      reason: evaluation.reason,
      numberSeries: evaluation.numberSeries,
      checks: evaluation.checks,
    });
  } catch (error) {
    console.error("POST /v1/ai-calls error:", error);
    return NextResponse.json({ error: "Failed to evaluate AI call." }, { status: 500 });
  }
}
