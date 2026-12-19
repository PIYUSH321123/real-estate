import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import { encryptSecret } from "@/lib/crypto";
import { maskPhoneNumber } from "@/lib/auth/rbac";
import { toE164 } from "@/lib/utils/phone-normalize";
import {
  handleTenantGuardError,
  NotFoundError,
  requireAnyPermission,
  requirePermission,
} from "@/lib/tenant-guard";
import { checkScopedRateLimit } from "@/lib/rate-limit";

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const UPI_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/;
const UTR_REGEX = /^[A-Za-z0-9/_-]{4,64}$/;
const PHONE_E164_REGEX = /^\+[1-9]\d{9,14}$/;

const SAFE_REFERRAL_SELECT = {
  id: true,
  companyId: true,
  referrerName: true,
  relation: true,
  mobileMasked: true,
  panMasked: true,
  upiMasked: true,
  consentGranted: true,
  consentAt: true,
  leadsSent: true,
  closedDeals: true,
  rewardAmount: true,
  rewardStatus: true,
  paymentReference: true,
  settledAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface IncentiveTier {
  label: string;
  amountDisplay: string;
}

export interface ReferralProgramConfig {
  isConfigured: boolean;
  minAmountInr: number | null;
  maxAmountInr: number | null;
  tiers: IncentiveTier[];
  guidelineText: string | null;
  societyProgramText: string | null;
}

const UNCONFIGURED_REFERRAL_CONFIG: ReferralProgramConfig = {
  isConfigured: false,
  minAmountInr: null,
  maxAmountInr: null,
  tiers: [],
  guidelineText: null,
  societyProgramText: null,
};

function maskPan(pan: string): string {
  const normalized = pan.trim().toUpperCase();
  if (normalized.length !== 10) return "**********";
  return `${normalized.slice(0, 2)}*****${normalized.slice(7)}`;
}

function maskUpi(upi: string): string {
  const at = upi.indexOf("@");
  if (at <= 0) return "***";
  const handle = upi.slice(0, at);
  const provider = upi.slice(at);
  const visible = handle.length <= 2 ? handle.slice(0, 1) : handle.slice(0, 2);
  return `${visible}***${provider}`;
}

function parseRewardRupees(rewardAmount: string): number {
  if (!rewardAmount || rewardAmount.includes("%")) return 0;
  const num = Number.parseFloat(rewardAmount.replace(/[^0-9.]/g, ""));
  return Number.isFinite(num) && num > 0 ? num : 0;
}

const ReferralTierSchema = z
  .object({
    label: z.string().trim().min(2).max(80),
    amountDisplay: z.string().trim().min(1).max(40),
  })
  .strict();

const UpdateReferralConfigSchema = z
  .object({
    action: z.literal("update_config"),
    minAmountInr: z.number().int().min(0).max(10_000_000).nullable().optional(),
    maxAmountInr: z.number().int().min(0).max(10_000_000).nullable().optional(),
    tiers: z.array(ReferralTierSchema).min(1).max(6),
    guidelineText: z.string().trim().min(5).max(500),
    societyProgramText: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.minAmountInr == null ||
      v.maxAmountInr == null ||
      v.minAmountInr <= v.maxAmountInr,
    { message: "Minimum amount cannot exceed maximum amount." }
  );

const CreateReferralSchema = z
  .object({
    referrerName: z.string().trim().min(2, "Full name is required (min 2 chars)").max(120),
    relation: z.string().trim().min(2).max(80).default("Past Buyer"),
    mobile: z.string().trim().min(7, "Valid mobile number is required").max(20),
    pan: z
      .string()
      .trim()
      .max(16)
      .optional()
      .default("")
      .refine((v) => v === "" || PAN_REGEX.test(v.toUpperCase()), {
        message: "PAN must match 10-character format (e.g., ABCDE1234F).",
      }),
    upiId: z
      .string()
      .trim()
      .max(100)
      .optional()
      .default("")
      .refine((v) => v === "" || UPI_REGEX.test(v), {
        message: "UPI ID must match name@bank format (e.g., rahul@okaxis).",
      }),
    consentGranted: z.literal(true, {
      message: "Referrer consent confirmation is required.",
    }),
    rewardAmount: z.string().trim().min(1).max(64).default("₹0"),
  })
  .strict();

const SettleOneSchema = z
  .object({
    action: z.literal("settle_one").optional(),
    id: z.string().trim().min(1).max(64),
    paymentReference: z
      .string()
      .trim()
      .min(4, "Payment reference / UTR must be at least 4 characters.")
      .max(64)
      .refine((v) => UTR_REGEX.test(v), {
        message: "Payment reference / UTR may contain letters, numbers, '/', '-' or '_'.",
      }),
  })
  .strict();

const SettleAllItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    paymentReference: z
      .string()
      .trim()
      .min(4, "UTR / payment reference is required for every settled payout.")
      .max(64)
      .refine((v) => UTR_REGEX.test(v), {
        message: "Payment reference / UTR contains invalid characters.",
      }),
  })
  .strict();

const SettleAllSchema = z
  .object({
    action: z.literal("settle_all"),
    settlements: z.array(SettleAllItemSchema).min(1).max(100),
  })
  .strict();

const PatchReferralSchema = z.union([
  UpdateReferralConfigSchema,
  SettleAllSchema,
  SettleOneSchema,
]);

function parseStoredConfig(raw: Prisma.JsonValue | null | undefined): ReferralProgramConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return UNCONFIGURED_REFERRAL_CONFIG;
  }
  const obj = raw as Record<string, unknown>;
  const rawTiers = Array.isArray(obj.tiers) ? obj.tiers : [];
  const tiers: IncentiveTier[] = rawTiers
    .filter(
      (item): item is { label: string; amountDisplay: string } =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).label === "string" &&
        typeof (item as Record<string, unknown>).amountDisplay === "string"
    )
    .slice(0, 6)
    .map((item) => ({
      label: item.label.trim(),
      amountDisplay: item.amountDisplay.trim(),
    }));

  const guidelineText =
    typeof obj.guidelineText === "string" && obj.guidelineText.trim().length > 0
      ? obj.guidelineText.trim()
      : null;

  if (tiers.length === 0 && !guidelineText) {
    return UNCONFIGURED_REFERRAL_CONFIG;
  }

  return {
    isConfigured: true,
    minAmountInr:
      typeof obj.minAmountInr === "number" && Number.isFinite(obj.minAmountInr)
        ? obj.minAmountInr
        : null,
    maxAmountInr:
      typeof obj.maxAmountInr === "number" && Number.isFinite(obj.maxAmountInr)
        ? obj.maxAmountInr
        : null,
    tiers,
    guidelineText,
    societyProgramText:
      typeof obj.societyProgramText === "string" && obj.societyProgramText.trim().length > 0
        ? obj.societyProgramText.trim()
        : null,
  };
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const statusFilter = searchParams.get("status") || "all";
    const relationFilter = searchParams.get("relation") || "all";
    const limitParam = Number(searchParams.get("limit") || "10");
    const pageParam = Number(searchParams.get("page") || "1");
    const limit = Math.min(Math.max(Number.isFinite(limitParam) ? Math.trunc(limitParam) : 10, 1), 100);
    const page = Math.max(Number.isFinite(pageParam) ? Math.trunc(pageParam) : 1, 1);

    const [allRows, accessConfig] = await Promise.all([
      db.referral.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { createdAt: "desc" },
        take: 500,
        select: {
          ...SAFE_REFERRAL_SELECT,
          leads: {
            where: { companyId: ctx.companyId },
            select: {
              id: true,
              deals: {
                where: {
                  companyId: ctx.companyId,
                  status: { notIn: ["Cancelled", "Draft", "CANCELLED", "DRAFT"] },
                },
                select: { id: true },
              },
            },
          },
        },
      }),
      db.companyAccessConfig.findUnique({
        where: { companyId: ctx.companyId },
        select: { referralConfig: true },
      }),
    ]);

    // Compute real attribution metrics from Lead & Deal rows
    const enriched = allRows.map(({ leads, ...r }) => {
      const leadsSent = leads.length;
      const closedDeals = leads.reduce((sum, l) => sum + l.deals.length, 0);
      const rewardStatus: "Paid" | "Due" | "No reward yet" =
        r.rewardStatus === "Paid"
          ? "Paid"
          : r.rewardStatus === "Due" || closedDeals > 0
            ? "Due"
            : "No reward yet";

      return {
        ...r,
        leadsSent,
        closedDeals,
        rewardStatus,
      };
    });

    // Global tenant KPIs across all enrolled referrers (independent of active table page/filter)
    const totalPartners = enriched.length;
    const totalReferredLeads = enriched.reduce((sum, r) => sum + r.leadsSent, 0);
    const totalClosedDeals = enriched.reduce((sum, r) => sum + r.closedDeals, 0);
    const dueReferralsAll = enriched.filter((r) => r.rewardStatus === "Due");
    const totalRewardsDueInr = dueReferralsAll.reduce(
      (sum, r) => sum + parseRewardRupees(r.rewardAmount),
      0
    );

    const filtered = enriched.filter((r) => {
      if (statusFilter !== "all" && r.rewardStatus !== statusFilter) return false;
      if (relationFilter !== "all" && r.relation !== relationFilter) return false;
      if (search) {
        const hay = `${r.referrerName} ${r.relation} ${r.mobileMasked || ""} ${r.paymentReference || ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * limit;
    const paginatedReferrals = filtered.slice(startIdx, startIdx + limit);

    return NextResponse.json(
      toJsonSafe({
        success: true,
        referrals: paginatedReferrals,
        total,
        page: safePage,
        limit,
        totalPages,
        summary: {
          totalPartners,
          totalReferredLeads,
          totalClosedDeals,
          dueCount: dueReferralsAll.length,
          totalRewardsDueInr,
          dueReferrers: dueReferralsAll.map((r) => ({
            id: r.id,
            referrerName: r.referrerName,
            rewardAmount: r.rewardAmount,
            upiMasked: r.upiMasked,
            panMasked: r.panMasked,
          })),
        },
        incentiveConfig: parseStoredConfig(accessConfig?.referralConfig),
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /api/referrals error:", error);
    return NextResponse.json({ error: "Failed to fetch referrals." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:create", "deals:create"]);

    const rate = await checkScopedRateLimit({
      scope: "referrals_enroll",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many referral enrollment requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateReferralSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const phoneE164 = toE164(parsed.data.mobile);
    if (!PHONE_E164_REGEX.test(phoneE164)) {
      return NextResponse.json(
        { error: "Enter a valid mobile number with country code (e.g. +919822012345)." },
        { status: 400 }
      );
    }

    // Tenant-scoped duplicate phone check
    const existingByPhone = await db.referral.findFirst({
      where: { companyId: ctx.companyId, phoneE164 },
      select: { id: true },
    });
    if (existingByPhone) {
      return NextResponse.json(
        { error: "A referral partner with this phone number is already enrolled." },
        { status: 409 }
      );
    }

    const panClean = parsed.data.pan ? parsed.data.pan.trim().toUpperCase() : "";
    const upiClean = parsed.data.upiId ? parsed.data.upiId.trim().toLowerCase() : "";

    let panEncrypted: string | null = null;
    let panMasked: string | null = null;
    let upiEncrypted: string | null = null;
    let upiMasked: string | null = null;

    if (panClean || upiClean) {
      try {
        if (panClean) {
          panEncrypted = encryptSecret(panClean);
          panMasked = maskPan(panClean);
        }
        if (upiClean) {
          upiEncrypted = encryptSecret(upiClean);
          upiMasked = maskUpi(upiClean);
        }
      } catch (encError) {
        console.error("Referral sensitive field encryption failed:", encError);
        return NextResponse.json(
          { error: "Sensitive field encryption key is not configured on the server." },
          { status: 503 }
        );
      }
    }

    const mobileMasked = maskPhoneNumber(phoneE164);

    const referral = await db.$transaction(async (tx) => {
      const created = await tx.referral.create({
        data: {
          companyId: ctx.companyId,
          referrerName: parsed.data.referrerName,
          relation: parsed.data.relation,
          phoneE164,
          mobileMasked,
          panEncrypted,
          panMasked,
          upiEncrypted,
          upiMasked,
          consentGranted: true,
          consentAt: new Date(),
          leadsSent: 0,
          closedDeals: 0,
          rewardAmount: parsed.data.rewardAmount,
          rewardStatus: "No reward yet",
        },
        select: SAFE_REFERRAL_SELECT,
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "referral",
          entityId: created.id,
          action: "CREATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            referrerName: created.referrerName,
            relation: created.relation,
            consentGranted: true,
            hasPan: Boolean(panMasked),
            hasUpi: Boolean(upiMasked),
          },
        },
      });

      return created;
    });

    return NextResponse.json(toJsonSafe({ success: true, referral }), { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /api/referrals error:", error);
    return NextResponse.json({ error: "Failed to enroll referral partner." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (ctx.userRole.toUpperCase() !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only workspace administrators may perform referral payouts or policy updates." },
        { status: 403 }
      );
    }
    requirePermission(ctx, "commissions:manage");

    const rate = await checkScopedRateLimit({
      scope: "referrals_admin",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 15,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many payout or configuration actions. Please wait before trying again." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchReferralSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    // 1. Update tenant-configurable incentive rules in existing CompanyAccessConfig model
    if ("action" in parsed.data && parsed.data.action === "update_config") {
      const cfgPayload = {
        minAmountInr: parsed.data.minAmountInr ?? null,
        maxAmountInr: parsed.data.maxAmountInr ?? null,
        tiers: parsed.data.tiers,
        guidelineText: parsed.data.guidelineText,
        societyProgramText: parsed.data.societyProgramText || null,
      };

      await db.$transaction(async (tx) => {
        await tx.companyAccessConfig.upsert({
          where: { companyId: ctx.companyId },
          update: { referralConfig: cfgPayload as Prisma.InputJsonValue },
          create: {
            companyId: ctx.companyId,
            referralConfig: cfgPayload as Prisma.InputJsonValue,
          },
        });

        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "referral_config",
            entityId: ctx.companyId,
            action: "UPDATE",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: cfgPayload,
          },
        });
      });

      return NextResponse.json(
        toJsonSafe({
          success: true,
          incentiveConfig: parseStoredConfig(cfgPayload as unknown as Prisma.JsonValue),
        })
      );
    }

    // 2. All-or-nothing transactional batch settlement (idempotent / double-click safe)
    if ("action" in parsed.data && parsed.data.action === "settle_all") {
      const uniqueIds = Array.from(new Set(parsed.data.settlements.map((s) => s.id)));
      const refMap = new Map(parsed.data.settlements.map((s) => [s.id, s.paymentReference]));

      const settled = await db.$transaction(async (tx) => {
        const candidates = await tx.referral.findMany({
          where: { companyId: ctx.companyId, id: { in: uniqueIds } },
          select: {
            id: true,
            referrerName: true,
            rewardAmount: true,
            rewardStatus: true,
            leads: {
              where: { companyId: ctx.companyId },
              select: {
                id: true,
                deals: {
                  where: {
                    companyId: ctx.companyId,
                    status: { notIn: ["Cancelled", "Draft", "CANCELLED", "DRAFT"] },
                  },
                  select: { id: true },
                },
              },
            },
          },
        });

        if (candidates.length !== uniqueIds.length) {
          throw new NotFoundError("One or more referrals were not found.");
        }

        const dueItems = candidates.filter((c) => {
          if (c.rewardStatus === "Paid") return false;
          const closedDeals = c.leads.reduce((acc, l) => acc + l.deals.length, 0);
          return c.rewardStatus === "Due" || closedDeals > 0;
        });

        if (dueItems.length === 0) {
          return {
            settledCount: 0,
            alreadySettled: true,
            settledIds: [] as string[],
            totalAmountInr: 0,
          };
        }

        const now = new Date();
        const settledLogRows: Array<{
          id: string;
          referrerName: string;
          rewardAmount: string;
          paymentReference: string;
        }> = [];
        let totalAmountInr = 0;

        for (const item of dueItems) {
          const paymentReference = refMap.get(item.id);
          if (!paymentReference) {
            throw new Error(`Missing payment reference for ${item.referrerName}`);
          }
          const leadsSent = item.leads.length;
          const closedDeals = item.leads.reduce((acc, l) => acc + l.deals.length, 0);

          const res = await tx.referral.updateMany({
            where: {
              id: item.id,
              companyId: ctx.companyId,
              rewardStatus: { not: "Paid" },
            },
            data: {
              rewardStatus: "Paid",
              paymentReference,
              settledAt: now,
              settledById: ctx.userId,
              leadsSent,
              closedDeals,
            },
          });

          if (res.count !== 1) {
            throw new Error("Concurrent payout modification detected; rolled back cleanly.");
          }

          totalAmountInr += parseRewardRupees(item.rewardAmount);
          settledLogRows.push({
            id: item.id,
            referrerName: item.referrerName,
            rewardAmount: item.rewardAmount,
            paymentReference,
          });
        }

        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "referral",
            entityId: ctx.companyId,
            action: "SETTLE_ALL",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: {
              settledCount: settledLogRows.length,
              totalAmountInr,
              settlements: settledLogRows,
            },
          },
        });

        return {
          settledCount: settledLogRows.length,
          alreadySettled: false,
          settledIds: settledLogRows.map((r) => r.id),
          totalAmountInr,
        };
      });

      return NextResponse.json(toJsonSafe({ success: true, ...settled }));
    }

    // 3. Single settlement (idempotent / double-click safe with mandatory UTR/ref)
    const single = parsed.data as z.infer<typeof SettleOneSchema>;
    const settledOne = await db.$transaction(async (tx) => {
      const existing = await tx.referral.findFirst({
        where: { id: single.id, companyId: ctx.companyId },
        select: {
          ...SAFE_REFERRAL_SELECT,
          leads: {
            where: { companyId: ctx.companyId },
            select: {
              id: true,
              deals: {
                where: {
                  companyId: ctx.companyId,
                  status: { notIn: ["Cancelled", "Draft", "CANCELLED", "DRAFT"] },
                },
                select: { id: true },
              },
            },
          },
        },
      });

      if (!existing) {
        throw new NotFoundError("Referral not found");
      }

      const leadsSent = existing.leads.length;
      const closedDeals = existing.leads.reduce((acc, l) => acc + l.deals.length, 0);

      if (existing.rewardStatus === "Paid") {
        const { leads: _ignored, ...safeExisting } = existing;
        void _ignored;
        return {
          alreadySettled: true,
          referral: { ...safeExisting, leadsSent, closedDeals },
        };
      }

      if (existing.rewardStatus !== "Due" && closedDeals === 0) {
        return { invalidState: true as const };
      }

      const now = new Date();
      const res = await tx.referral.updateMany({
        where: {
          id: single.id,
          companyId: ctx.companyId,
          rewardStatus: { not: "Paid" },
        },
        data: {
          rewardStatus: "Paid",
          paymentReference: single.paymentReference,
          settledAt: now,
          settledById: ctx.userId,
          leadsSent,
          closedDeals,
        },
      });

      if (res.count === 0) {
        const freshPaid = await tx.referral.findFirst({
          where: { id: single.id, companyId: ctx.companyId },
          select: SAFE_REFERRAL_SELECT,
        });
        return {
          alreadySettled: true,
          referral: freshPaid ? { ...freshPaid, leadsSent, closedDeals } : null,
        };
      }

      const fresh = await tx.referral.findFirst({
        where: { id: single.id, companyId: ctx.companyId },
        select: SAFE_REFERRAL_SELECT,
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "referral",
          entityId: single.id,
          action: "SETTLE_ONE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            referrerName: existing.referrerName,
            rewardAmount: existing.rewardAmount,
            paymentReference: single.paymentReference,
          },
        },
      });

      return {
        alreadySettled: false,
        referral: fresh ? { ...fresh, leadsSent, closedDeals } : null,
      };
    });

    if ("invalidState" in settledOne && settledOne.invalidState) {
      return NextResponse.json(
        { error: "This referral partner does not have a pending reward due yet." },
        { status: 400 }
      );
    }

    return NextResponse.json(toJsonSafe({ success: true, ...settledOne }));
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("PATCH /api/referrals error:", error);
    return NextResponse.json({ error: "Failed to update referral." }, { status: 500 });
  }
}
