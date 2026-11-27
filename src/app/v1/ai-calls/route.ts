import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { gharsetuStore } from "@/lib/mock/store";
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

/**
 * POST /v1/ai-calls
 * Evaluates TRAI / DPDP compliance gate rules before placing an AI call.
 * Checks:
 * 1. Opt-out status
 * 2. Consent proof with text version v3
 * 3. 09:00 - 21:00 IST time window (returns Deferred if outside)
 * 4. Frequency cap (max 2/day, 6/week; 4h cool-off)
 * 5. DND registry scrub
 * 6. Spam-risk health
 *
 * If allowed, assigns the appropriate number series and creates an outbound call activity.
 * An immutable compliance log record is written for every evaluation.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const parsed = AiCallSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const phoneE164 = toE164(data.phone);

    // Resolve lead and contact metadata
    let lead = data.leadId ? gharsetuStore.leads.find((l) => l.id === data.leadId) : undefined;
    if (!lead) {
      lead = gharsetuStore.leads.find((l) => toE164(l.mobile) === phoneE164);
    }

    const contact =
      lead?.contact ||
      gharsetuStore.findContactByPhone(phoneE164) ||
      (data.contactId ? gharsetuStore.contacts.find((c) => c.id === data.contactId) : undefined);

    const contactId = contact?.id || lead?.contactId || `anon-${Date.now()}`;
    const contactName = data.contactName || contact?.name || lead?.name || "Client";

    const evaluation = gharsetuStore.evaluateCompliance({
      contactId,
      contactName,
      phone: phoneE164,
      leadId: lead?.id,
      channel: "call",
      purpose: data.purpose,
      triggeredBy: data.triggeredBy,
      overrideIstHour: data.overrideIstHour,
    });

    if (evaluation.decision === "Blocked") {
      return NextResponse.json(
        {
          success: false,
          decision: "Blocked",
          reason: evaluation.reason,
          log: evaluation.log,
          checks: evaluation.checks,
          numberSeries: evaluation.numberSeries,
          message: `Outbound AI call blocked by Compliance Gate: ${evaluation.reason}`,
        },
        { status: 403 }
      );
    }

    if (evaluation.decision === "Deferred") {
      return NextResponse.json(
        {
          success: false,
          decision: "Deferred",
          reason: evaluation.reason,
          log: evaluation.log,
          checks: evaluation.checks,
          numberSeries: evaluation.numberSeries,
          message: "Outbound call deferred: outside permitted 09:00–21:00 IST calling window. Queued for next active window.",
        },
        { status: 422 }
      );
    }

    // Call Allowed: simulate outbound call dispatch & log activity
    if (lead) {
      gharsetuStore.addActivity({
        leadId: lead.id,
        type: "call",
        title: `AI Call via ${evaluation.numberSeries}`,
        description: `Compliance gate passed. Connected via ${evaluation.numberSeries}. TRAI consent v3 verified.`,
        createdByName: data.triggeredBy,
      });
    }

    return NextResponse.json(
      {
        success: true,
        decision: "Allowed",
        reason: evaluation.reason,
        numberSeries: evaluation.numberSeries,
        log: evaluation.log,
        checks: evaluation.checks,
        message: "Compliance gate cleared. Call dispatched successfully.",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /v1/ai-calls error:", error);
    return NextResponse.json(
      { error: "Internal server error during compliance gate evaluation." },
      { status: 500 }
    );
  }
}
