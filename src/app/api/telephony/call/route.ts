import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES } from "@/lib/auth/rbac";
import { checkCompanyDailyCallCap, checkScopedRateLimit } from "@/lib/rate-limit";
import {
  normalizeAndValidateLeadPhone,
  TelephonyService,
} from "@/lib/services/telephony-service";

const clickToCallSchema = z
  .object({
    leadId: z.string().trim().min(1).max(64),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);

    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json(
        { success: false, error: "Invalid request payload." },
        { status: 400 }
      );
    }

    // Explicitly strip any client-supplied phone / company fields so callers cannot inject numbers or tenants
    const sanitizedBody = {
      ...(typeof (rawBody as Record<string, unknown>).leadId !== "undefined"
        ? { leadId: (rawBody as Record<string, unknown>).leadId }
        : {}),
    };
    const unknownKeys = Object.keys(rawBody).filter(
      (k) => !["leadId", "phone", "leadPhone", "toPhone", "agentPhone", "companyId", "companySlug"].includes(k)
    );
    if (unknownKeys.length > 0) {
      return NextResponse.json(
        { success: false, error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const parsed = clickToCallSchema.safeParse(sanitizedBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Valid leadId is required." },
        { status: 400 }
      );
    }

    const hourlyLimit = Number.parseInt(process.env.TELEPHONY_USER_HOURLY_LIMIT || "20", 10) || 20;
    const userRate = await checkScopedRateLimit({
      scope: "telephony_user_call",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: hourlyLimit,
      windowMinutes: 60,
    });
    if (!userRate.allowed) {
      return NextResponse.json(
        { success: false, error: "Hourly outbound call rate limit exceeded for your account." },
        { status: 429 }
      );
    }

    const dailyCap = await checkCompanyDailyCallCap(session.companyId);
    if (!dailyCap.allowed) {
      return NextResponse.json(
        { success: false, error: "Company daily outbound call cap reached." },
        { status: 429 }
      );
    }

    const lead = await db.lead.findFirst({
      where: { id: parsed.data.leadId, companyId: session.companyId },
      select: { id: true, name: true, mobile: true, phoneE164: true },
    });
    if (!lead) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }

    const leadPhoneE164 = normalizeAndValidateLeadPhone(lead.phoneE164 || lead.mobile);
    if (!leadPhoneE164) {
      return NextResponse.json(
        { success: false, error: "Lead does not have a valid callable phone number." },
        { status: 400 }
      );
    }

    const agent = await db.user.findUnique({
      where: { id: session.userId },
      select: { phone: true, name: true },
    });

    const result = await TelephonyService.initiateClickToCall({
      agentPhone: agent?.phone || "",
      leadPhoneE164,
      leadId: lead.id,
      leadName: lead.name,
      companyId: session.companyId,
      agentId: session.userId,
      agentName: agent?.name || session.name,
    });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          code: "code" in result ? result.code : undefined,
          error: result.error,
          checks: "checks" in result ? result.checks : undefined,
        },
        { status: ("statusCode" in result && result.statusCode) || 400 }
      );
    }

    return NextResponse.json(result);
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed to initiate click to call:", error);
    return NextResponse.json(
      { success: false, error: "Failed to initiate click to call" },
      { status: 500 }
    );
  }
}
