import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { ComplianceGateService, getIstDate } from "@/lib/services/compliance-gate";
import { toE164 } from "@/lib/utils/phone-normalize";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  NotFoundError,
  requirePermission,
} from "@/lib/tenant-guard";

const AiCallSchema = z
  .object({
    leadId: z.string().min(1).max(64).optional(),
    contactId: z.string().min(1).max(64).optional(),
    contactName: z.string().max(120).optional(),
    phone: z.string().min(7, "Phone number is required").max(32),
    purpose: z.enum(["service", "promotional"]).optional().default("service"),
    channel: z.literal("call").optional().default("call"),
    triggeredBy: z.string().max(120).optional().default("AI Voice Assistant"),
  })
  .strict();

function getServerIstHour(now: Date = new Date()): number {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_TEST_HOUR_OVERRIDE !== undefined &&
    process.env.ALLOW_TEST_HOUR_OVERRIDE !== ""
  ) {
    const parsedOverride = Number(process.env.ALLOW_TEST_HOUR_OVERRIDE);
    if (Number.isInteger(parsedOverride) && parsedOverride >= 0 && parsedOverride <= 23) {
      return parsedOverride;
    }
  }
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    hour12: false,
  }).format(now);
  const hour = Number(hourStr);
  return Number.isFinite(hour) ? hour % 24 : getIstDate(now).hours;
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "ai_calls:evaluate");

    const rawBody = await req.json();
    const parsed = AiCallSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.leadId) {
      await assertLeadInCompany(data.leadId, ctx.companyId);
    }
    if (data.contactId) {
      const contactExists = await db.contact.findFirst({
        where: { id: data.contactId, companyId: ctx.companyId },
        select: { id: true },
      });
      if (!contactExists) {
        throw new NotFoundError("Contact not found");
      }
    }

    const phoneE164 = toE164(data.phone);
    const serverIstHour = getServerIstHour();

    const [lead, contact, dbConsents, dbOptOuts, dbLogs] = await Promise.all([
      data.leadId
        ? db.lead.findFirst({ where: { id: data.leadId, companyId: ctx.companyId } })
        : db.lead.findFirst({
            where: {
              companyId: ctx.companyId,
              OR: [{ phoneE164 }, { phone: phoneE164 }, { mobile: phoneE164 }],
            },
          }),
      data.contactId
        ? db.contact.findFirst({ where: { id: data.contactId, companyId: ctx.companyId } })
        : db.contact.findFirst({ where: { companyId: ctx.companyId, phoneE164 } }),
      db.consent.findMany({
        where: { companyId: ctx.companyId, phoneE164 },
        orderBy: { capturedAt: "desc" },
        take: 25,
      }),
      db.optOut.findMany({
        where: { companyId: ctx.companyId, phoneE164 },
        orderBy: { optedOutAt: "desc" },
        take: 25,
      }),
      db.complianceLog.findMany({
        where: { companyId: ctx.companyId, phoneE164 },
        orderBy: { evaluatedAt: "desc" },
        take: 25,
      }),
    ]);

    const consents = dbConsents.map((c) => ({
      id: c.id,
      contactId: contact?.id || "",
      phone_e164: c.phoneE164,
      channel: ((c.channels && c.channels[0]) as "call" | "whatsapp" | "sms" | "email") || "call",
      purpose: (c.purpose as "service" | "promotional") || "service",
      source: "database",
      status: "active" as const,
      proof: {
        text_version: c.textVersion,
        url: c.url || "",
        ip: c.ip || "",
        timestamp: c.capturedAt.toISOString(),
      },
      createdAt: c.capturedAt.toISOString(),
    }));

    const optOuts = dbOptOuts.map((o) => ({
      id: o.id,
      phone_e164: o.phoneE164,
      channel: (o.channels[0] as "call" | "whatsapp" | "sms" | "email" | "all") || "all",
      scope: "tenant" as const,
      reason: o.reason || "STOP",
      createdAt: o.optedOutAt.toISOString(),
    }));

    const recentLogs = dbLogs.map((l) => {
      const isMsg = l.channel === "whatsapp" || l.channel === "sms";
      const logType: "AI call · service" | "WhatsApp · service" = isMsg
        ? "WhatsApp · service"
        : "AI call · service";
      return {
        id: l.id,
        subject: (isMsg ? "message" : "call") as "message" | "call",
        contactId: contact?.id || "",
        contactName: l.phoneE164,
        contactPhone: l.phoneE164,
        type: logType,
        checks: {
          consent: { passed: true, details: "Logged" },
          optOut: { passed: true, details: "Logged" },
          dnd: { passed: true, details: "Logged" },
          timeWindow: { passed: true, details: "Logged", istTime: "00:00" },
          frequencyCap: { passed: true, details: "Logged", callsToday: 0, callsThisWeek: 0 },
          spamRisk: { passed: true, details: "Logged", answerRatePct: 0, blockRatePct: 0 },
        },
        decision: (l.decision as "Allowed" | "Blocked" | "Deferred") || "Blocked",
        reason: l.reason || "",
        numberSeries: "140 (promotional)" as const,
        triggeredBy: l.ruleTriggered || "system",
        createdAt: l.evaluatedAt.toISOString(),
      };
    });

    const evaluation = ComplianceGateService.evaluate({
      contactId: contact?.id || lead?.contactId || "",
      contactName: data.contactName || lead?.name || contact?.name || phoneE164,
      phone: phoneE164,
      leadId: lead?.id,
      channel: data.channel,
      purpose: data.purpose,
      triggeredBy: data.triggeredBy,
      overrideIstHour: serverIstHour,
      consents,
      optOuts,
      recentLogs,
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
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /v1/ai-calls error:", error);
    return NextResponse.json({ error: "Failed to evaluate AI call." }, { status: 500 });
  }
}
