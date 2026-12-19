import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toE164 } from "@/lib/utils/phone-normalize";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  requireAnyPermission,
} from "@/lib/tenant-guard";
import { checkScopedRateLimit } from "@/lib/rate-limit";

const OptOutSchema = z
  .object({
    leadId: z.string().trim().min(1).max(64).optional(),
    phone: z.string().trim().min(7, "Phone number is required").max(20).optional(),
    channel: z.enum(["call", "whatsapp", "sms", "email", "all"]).default("all"),
    reason: z.string().trim().max(500).default("Customer requested opt-out (STOP keyword)"),
  })
  .strict()
  .refine((d) => Boolean(d.leadId || d.phone), {
    message: "leadId or phone is required",
  });

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["compliance:manage", "leads:edit", "leads:create"]);

    const rate = await checkScopedRateLimit({
      scope: "opt_out_create",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 30,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many opt-out requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = OptOutSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let resolvedPhone = data.phone || "";
    if (data.leadId) {
      const lead = await assertLeadInCompany(data.leadId, ctx.companyId);
      resolvedPhone = lead.phoneE164 || lead.mobile;
    }

    const phoneE164 = toE164(resolvedPhone);
    if (!/^\+[1-9]\d{9,14}$/.test(phoneE164)) {
      return NextResponse.json(
        { error: "Invalid phone number. Provide a 10-digit mobile or valid E.164 number." },
        { status: 400 }
      );
    }

    const optOut = await db.$transaction(async (tx) => {
      const created = await tx.optOut.create({
        data: {
          companyId: ctx.companyId,
          phoneE164,
          channels: [data.channel],
          reason: data.reason,
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "opt_out",
          entityId: created.id,
          action: "CREATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: { channel: data.channel, reason: data.reason },
        },
      });

      return created;
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json(
      toJsonSafe({
        success: true,
        message: "Opt-out recorded immediately.",
        optOut: {
          ...optOut,
          phoneE164: canViewFullPhone ? optOut.phoneE164 : maskPhoneNumber(optOut.phoneE164),
        },
      }),
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /v1/opt-outs error:", error);
    return NextResponse.json({ error: "Failed to record opt-out." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["compliance:view", "compliance:manage"]);

    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get("limit") || "100");
    const take = Math.min(Math.max(Number.isFinite(limitParam) ? Math.trunc(limitParam) : 100, 1), 100);

    const optOuts = await db.optOut.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { optedOutAt: "desc" },
      take,
    });
    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json(
      toJsonSafe({
        total: optOuts.length,
        optOuts: optOuts.map((o) => ({
          ...o,
          phoneE164: canViewFullPhone ? o.phoneE164 : maskPhoneNumber(o.phoneE164),
        })),
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /v1/opt-outs error:", error);
    return NextResponse.json({ error: "Failed to fetch opt-outs." }, { status: 500 });
  }
}
