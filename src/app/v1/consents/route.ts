import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toE164 } from "@/lib/utils/phone-normalize";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  requireAnyPermission,
} from "@/lib/tenant-guard";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { toJsonSafe } from "@/lib/serialize";

const ConsentSchema = z
  .object({
    leadId: z.string().trim().min(1).max(64).optional(),
    phone: z.string().trim().min(7, "Phone number is required").max(20).optional(),
    channel: z.enum(["call", "whatsapp", "sms", "email"]).default("call"),
    purpose: z.enum(["service", "promotional"]).default("service"),
    proof: z
      .object({
        text_version: z.string().max(32).default("v3"),
        url: z.string().max(500).optional(),
        ip: z.string().max(64).optional(),
      })
      .strict()
      .optional(),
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

    const rawBody = await req.json();
    const parsed = ConsentSchema.safeParse(rawBody);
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

    const consent = await db.consent.create({
      data: {
        companyId: ctx.companyId,
        phoneE164,
        channels: [data.channel],
        purpose: data.purpose,
        textVersion: data.proof?.text_version || "v3",
        url: data.proof?.url || null,
        ip: data.proof?.ip || null,
      },
    });

    if (data.leadId && data.channel === "whatsapp") {
      await db.lead.updateMany({
        where: { id: data.leadId, companyId: ctx.companyId },
        data: { whatsappOptIn: true },
      });
    }

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json(
      toJsonSafe({
        success: true,
        message: "Consent record registered successfully.",
        consent: {
          ...consent,
          phoneE164: canViewFullPhone ? consent.phoneE164 : maskPhoneNumber(consent.phoneE164),
        },
      }),
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /v1/consents error:", error);
    return NextResponse.json({ error: "Failed to record consent." }, { status: 500 });
  }
}

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["compliance:view", "compliance:manage"]);

    const consents = await db.consent.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { capturedAt: "desc" },
      take: 100,
    });
    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json(
      toJsonSafe({
        total: consents.length,
        consents: consents.map((c) => ({
          ...c,
          phoneE164: canViewFullPhone ? c.phoneE164 : maskPhoneNumber(c.phoneE164),
        })),
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /v1/consents error:", error);
    return NextResponse.json({ error: "Failed to fetch consents." }, { status: 500 });
  }
}
