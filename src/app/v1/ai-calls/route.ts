import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { evaluateServerCompliance } from "@/lib/services/compliance-server";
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

function getDevHourOverride(): number | undefined {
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
  return undefined;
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

    const [lead, contact] = await Promise.all([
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
    ]);

    const evaluation = await evaluateServerCompliance({
      companyId: ctx.companyId,
      phoneE164,
      contactId: contact?.id || lead?.contactId || "",
      contactName: data.contactName || lead?.name || contact?.name || phoneE164,
      leadId: lead?.id,
      channel: data.channel,
      purpose: data.purpose,
      triggeredBy: data.triggeredBy,
      overrideIstHour: getDevHourOverride(),
      persistLog: true,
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
