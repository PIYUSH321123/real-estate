import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { canViewFullPhoneForCompany } from "@/lib/auth/phone-mask-policy";
import { isPlaceholderValue } from "@/lib/auth/jwt-secret";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { toJsonSafe } from "@/lib/serialize";
import { formatInrCompact } from "@/lib/utils/money-format";
import {
  ALLOWED_LOAN_STAGES,
  calculateLoanBreakdown,
  LOAN_LIMITS,
} from "@/lib/utils/loan-math";
import { evaluateServerCompliance } from "@/lib/services/compliance-server";
import {
  normalizeAndValidateLeadPhone,
  TelephonyService,
} from "@/lib/services/telephony-service";
import {
  assertLeadInCompany,
  ForbiddenError,
  handleTenantGuardError,
  requireAnyPermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

const CreateApplicationSchema = z
  .object({
    action: z.literal("create_application").optional(),
    leadId: z.string().trim().min(1).max(64).optional(),
    clientName: z.string().trim().min(2, "Buyer name must be at least 2 characters").max(120).optional(),
    propertyTitle: z.string().trim().max(200).optional(),
    loanAmountInr: z
      .number()
      .positive("Loan amount must be positive")
      .max(LOAN_LIMITS.LOAN_AMOUNT_MAX_INR, "Loan amount exceeds limit")
      .optional(),
    loanAmount: z.string().trim().min(1).max(64).optional(),
    bankPartner: z.string().trim().min(2, "Bank partner is required").max(120),
    interestRate: z
      .number()
      .min(LOAN_LIMITS.INTEREST_RATE_PCT.min)
      .max(LOAN_LIMITS.INTEREST_RATE_PCT.max)
      .optional()
      .default(8.5),
    tenureYears: z
      .number()
      .int()
      .min(LOAN_LIMITS.TENURE_YEARS.min)
      .max(LOAN_LIMITS.TENURE_YEARS.max)
      .optional()
      .default(20),
    emiDisplay: z.string().trim().max(64).optional(),
    stage: z.enum(ALLOWED_LOAN_STAGES).optional().default("Docs Collected"),
    appliedDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
      .optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

const SendQuoteSchema = z
  .object({
    action: z.literal("send_quote"),
    leadId: z.string().trim().min(1, "Select a CRM lead first").max(64),
    lenderName: z.string().trim().max(120).optional(),
    propertyTitle: z.string().trim().max(200).optional(),
    propertyPriceInr: z
      .number()
      .positive("Property price must be positive")
      .max(LOAN_LIMITS.PROPERTY_PRICE_MAX_INR),
    downPaymentPercent: z
      .number()
      .min(LOAN_LIMITS.DOWN_PAYMENT_PCT.min)
      .max(LOAN_LIMITS.DOWN_PAYMENT_PCT.max),
    tenureYears: z
      .number()
      .int()
      .min(LOAN_LIMITS.TENURE_YEARS.min)
      .max(LOAN_LIMITS.TENURE_YEARS.max),
    interestRatePct: z
      .number()
      .min(LOAN_LIMITS.INTEREST_RATE_PCT.min)
      .max(LOAN_LIMITS.INTEREST_RATE_PCT.max),
  })
  .strict();

const UpsertRateSchema = z
  .object({
    action: z.literal("upsert_rate"),
    id: z.string().trim().min(1).max(64).optional(),
    lenderName: z
      .string()
      .trim()
      .min(2, "Lender name must be at least 2 characters")
      .max(100),
    interestRatePct: z
      .number()
      .min(LOAN_LIMITS.INTEREST_RATE_PCT.min, "Rate must be between 1% and 20%")
      .max(LOAN_LIMITS.INTEREST_RATE_PCT.max, "Rate must be between 1% and 20%"),
    processingFeePct: z
      .number()
      .min(0, "Processing fee cannot be negative")
      .max(10, "Processing fee cannot exceed 10%")
      .nullable()
      .optional(),
    effectiveFrom: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format")
      .optional(),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

const PostLoanSchema = z.union([SendQuoteSchema, UpsertRateSchema, CreateApplicationSchema]);

const PatchLoanStageSchema = z
  .object({
    action: z.literal("update_stage").optional(),
    id: z.string().trim().min(1).max(64),
    stage: z.enum(ALLOWED_LOAN_STAGES),
  })
  .strict();

const ToggleRateSchema = z
  .object({
    action: z.literal("toggle_rate"),
    id: z.string().trim().min(1).max(64),
    isActive: z.boolean(),
  })
  .strict();

const PatchLoanSchema = z.union([ToggleRateSchema, PatchLoanStageSchema]);

function getWhatsAppConfigStatus(): {
  configured: boolean;
  missingKeys: string[];
} {
  const required = [
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "TWILIO_WHATSAPP_NUMBER",
  ] as const;

  const missingKeys = required.filter((k) => {
    const val = process.env[k]?.trim();
    return !val || isPlaceholderValue(val);
  });

  return {
    configured: missingKeys.length === 0,
    missingKeys,
  };
}

function isPrismaMissingTableError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2021"
  );
}

function parseValidatedAppliedDate(dateStr?: string): Date | null {
  if (!dateStr) return new Date();
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const maxAllowed = new Date(Date.now() + 24 * 3600 * 1000);
  if (parsed.getTime() > maxAllowed.getTime()) return null;
  return parsed;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, [
      "deals:view_all",
      "deals:view_team",
      "deals:view_own",
      "leads:view_all",
      "leads:view_team",
      "leads:view_own",
    ]);

    const { searchParams } = new URL(req.url);
    const leadId = (searchParams.get("leadId") || "").trim();

    const loanWhere = scopeByOwnership(
      ctx,
      { companyId: ctx.companyId },
      { viewAllPermissions: ["deals:view_all", "deals:view_team"], ownerNameField: "agentName" }
    );
    const leadWhere = scopeByOwnership(ctx, { companyId: ctx.companyId });
    const canViewAllProps = hasPermission(ctx.userRole, "properties:view_all");
    const canViewFullPhone = await canViewFullPhoneForCompany(ctx.companyId, ctx.userRole);

    let ratesMigrationPending = false;
    let rawRates: Array<{
      id: string;
      lenderName: string;
      interestRatePct: unknown;
      processingFeePct: unknown;
      effectiveFrom: Date;
      isActive: boolean;
      updatedById: string | null;
      updatedAt: Date;
    }> = [];

    const bankRatesPromise = db.partnerBankRate
      .findMany({
        where: { companyId: ctx.companyId },
        orderBy: [{ isActive: "desc" }, { interestRatePct: "asc" }, { lenderName: "asc" }],
        take: 50,
      })
      .catch((err) => {
        if (isPrismaMissingTableError(err)) {
          ratesMigrationPending = true;
          return [];
        }
        throw err;
      });

    const [loans, bankRatesRows, leads, properties, requestedLead] = await Promise.all([
      db.loanApplication.findMany({
        where: loanWhere,
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          leadId: true,
          clientName: true,
          propertyTitle: true,
          bankName: true,
          loanAmount: true,
          interestRate: true,
          tenureYears: true,
          emiDisplay: true,
          stage: true,
          agentName: true,
          notes: true,
          createdAt: true,
          lead: {
            select: {
              mobile: true,
              phone: true,
              phoneE164: true,
            },
          },
        },
      }),
      bankRatesPromise,
      db.lead.findMany({
        where: leadWhere,
        orderBy: { updatedAt: "desc" },
        take: 100,
        select: {
          id: true,
          name: true,
          locality: true,
          bhk: true,
          budgetDisplay: true,
          status: true,
          mobile: true,
          phone: true,
          phoneE164: true,
          whatsappOptIn: true,
        },
      }),
      db.property.findMany({
        where: {
          companyId: ctx.companyId,
          ...(canViewAllProps ? {} : { isShared: true }),
        },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          title: true,
          locality: true,
          bhk: true,
          pricePaise: true,
          priceDisplay: true,
        },
      }),
      leadId ? assertLeadInCompany(leadId, ctx.companyId) : Promise.resolve(null),
    ]);

    rawRates = bankRatesRows;
    const bankRates = rawRates.map((r) => {
      const ratePct = Number(toJsonSafe(r.interestRatePct));
      const feePct =
        r.processingFeePct !== null && r.processingFeePct !== undefined
          ? Number(toJsonSafe(r.processingFeePct))
          : null;
      return {
        id: r.id,
        lenderName: r.lenderName,
        interestRatePct: Number.isFinite(ratePct) ? ratePct : 0,
        processingFeePct: feePct !== null && Number.isFinite(feePct) ? feePct : null,
        effectiveFrom: r.effectiveFrom.toISOString(),
        isActive: r.isActive,
        updatedAt: r.updatedAt.toISOString(),
      };
    });

    const latestRateTimestamp =
      rawRates.length > 0
        ? new Date(
            Math.max(...rawRates.map((r) => Math.max(r.updatedAt.getTime(), r.effectiveFrom.getTime())))
          ).toISOString()
        : null;

    const whatsappConfig = getWhatsAppConfigStatus();
    const isAdmin = ctx.userRole.toUpperCase() === "ADMIN";

    return NextResponse.json(
      toJsonSafe({
        success: true,
        loans: loans.map((l) => {
          const rawPhone = l.lead?.phoneE164 || l.lead?.phone || l.lead?.mobile || "";
          const maskedOrVisible = rawPhone
            ? canViewFullPhone
              ? rawPhone
              : maskPhoneNumber(rawPhone)
            : "";
          return {
            id: l.id,
            leadId: l.leadId || undefined,
            clientName: l.clientName,
            leadMobile: maskedOrVisible,
            propertyTitle: l.propertyTitle || undefined,
            bankName: l.bankName,
            loanAmount: l.loanAmount,
            interestRate: l.interestRate,
            tenureYears: l.tenureYears,
            emiDisplay: l.emiDisplay || undefined,
            stage: l.stage,
            agentName: l.agentName || undefined,
            notes: l.notes || undefined,
            createdAt: l.createdAt.toISOString(),
          };
        }),
        bankRates,
        ratesUpdatedAt: latestRateTimestamp,
        ratesMigrationPending,
        leads: leads.map((l) => {
          const rawPhone = l.phoneE164 || l.phone || l.mobile || "";
          const validE164 = normalizeAndValidateLeadPhone(rawPhone);
          return {
            id: l.id,
            name: l.name,
            locality: l.locality || "",
            bhk: l.bhk || "",
            budgetDisplay: l.budgetDisplay || "",
            status: l.status,
            phoneDisplay: rawPhone
              ? canViewFullPhone
                ? rawPhone
                : maskPhoneNumber(rawPhone)
              : "",
            hasValidPhone: Boolean(validE164),
            whatsappOptIn: Boolean(l.whatsappOptIn),
          };
        }),
        properties: properties.map((p) => ({
          id: p.id,
          title: p.title,
          locality: p.locality,
          bhk: p.bhk,
          priceInr: p.pricePaise ? Math.round(Number(p.pricePaise) / 100) : 0,
          priceDisplay: p.priceDisplay,
        })),
        whatsappConfig,
        viewer: {
          role: ctx.userRole,
          isAdmin,
          canEditRates: isAdmin,
          canUpdateStage:
            hasPermission(ctx.userRole, "deals:edit") ||
            hasPermission(ctx.userRole, "deals:create"),
          canSendQuote:
            hasPermission(ctx.userRole, "leads:edit") ||
            hasPermission(ctx.userRole, "deals:create") ||
            hasPermission(ctx.userRole, "deals:view_own"),
          canCreateApplication:
            hasPermission(ctx.userRole, "deals:create") ||
            hasPermission(ctx.userRole, "deals:view_all") ||
            hasPermission(ctx.userRole, "deals:view_own"),
        },
        leadContext: requestedLead
          ? {
              id: requestedLead.id,
              name: requestedLead.name,
              mobile: canViewFullPhone
                ? requestedLead.mobile
                : maskPhoneNumber(requestedLead.mobile),
              budgetDisplay: requestedLead.budgetDisplay,
              bhk: requestedLead.bhk,
              locality: requestedLead.locality,
            }
          : null,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch loan hub data:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch loan applications" },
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

    const rawBody = await req.json().catch(() => null);
    const parsed = PostLoanSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    // 1. ADMIN-ONLY: Upsert PartnerBankRate
    if (payload.action === "upsert_rate") {
      if (ctx.userRole.toUpperCase() !== "ADMIN") {
        return NextResponse.json(
          { success: false, error: "Forbidden: Admin role required to edit partner bank rates" },
          { status: 403 }
        );
      }

      const rateLimit = await checkScopedRateLimit({
        scope: "loans_rates_admin",
        key: `${ctx.companyId}:${ctx.userId}`,
        maxAttempts: 30,
        windowMinutes: 10,
      });
      if (!rateLimit.allowed) {
        return NextResponse.json(
          { success: false, error: "Too many rate updates. Please wait a moment." },
          { status: 429 }
        );
      }

      const effectiveDate = payload.effectiveFrom
        ? new Date(`${payload.effectiveFrom}T00:00:00.000Z`)
        : new Date();
      if (Number.isNaN(effectiveDate.getTime())) {
        return NextResponse.json(
          { success: false, error: "Invalid effective date" },
          { status: 400 }
        );
      }

      let savedRate;
      if (payload.id) {
        const existing = await db.partnerBankRate.findFirst({
          where: { id: payload.id, companyId: ctx.companyId },
        });
        if (!existing) {
          return NextResponse.json(
            { success: false, error: "Bank rate record not found" },
            { status: 404 }
          );
        }
        savedRate = await db.partnerBankRate.update({
          where: { id: existing.id },
          data: {
            lenderName: payload.lenderName,
            interestRatePct: payload.interestRatePct,
            processingFeePct: payload.processingFeePct ?? null,
            effectiveFrom: effectiveDate,
            isActive: payload.isActive,
            updatedById: ctx.userId,
          },
        });
      } else {
        savedRate = await db.partnerBankRate.upsert({
          where: {
            companyId_lenderName: {
              companyId: ctx.companyId,
              lenderName: payload.lenderName,
            },
          },
          create: {
            companyId: ctx.companyId,
            lenderName: payload.lenderName,
            interestRatePct: payload.interestRatePct,
            processingFeePct: payload.processingFeePct ?? null,
            effectiveFrom: effectiveDate,
            isActive: payload.isActive,
            updatedById: ctx.userId,
          },
          update: {
            interestRatePct: payload.interestRatePct,
            processingFeePct: payload.processingFeePct ?? null,
            effectiveFrom: effectiveDate,
            isActive: payload.isActive,
            updatedById: ctx.userId,
          },
        });
      }

      await db.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "PartnerBankRate",
          entityId: savedRate.id,
          action: payload.id ? "updated" : "created",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            lenderName: savedRate.lenderName,
            interestRatePct: payload.interestRatePct,
            processingFeePct: payload.processingFeePct ?? null,
            isActive: savedRate.isActive,
          },
        },
      });

      return NextResponse.json(
        toJsonSafe({
          success: true,
          rate: {
            id: savedRate.id,
            lenderName: savedRate.lenderName,
            interestRatePct: Number(toJsonSafe(savedRate.interestRatePct)),
            processingFeePct:
              savedRate.processingFeePct !== null
                ? Number(toJsonSafe(savedRate.processingFeePct))
                : null,
            effectiveFrom: savedRate.effectiveFrom.toISOString(),
            isActive: savedRate.isActive,
            updatedAt: savedRate.updatedAt.toISOString(),
          },
        })
      );
    }

    // 2. GUARDED WHATSAPP LOAN QUOTE DISPATCH (NO LEAD STAGE MUTATION)
    if (payload.action === "send_quote") {
      requireAnyPermission(ctx, ["leads:edit", "deals:create", "deals:view_own"]);

      const rateLimit = await checkScopedRateLimit({
        scope: "loans_send_quote",
        key: `${ctx.companyId}:${ctx.userId}`,
        maxAttempts: 20,
        windowMinutes: 10,
      });
      if (!rateLimit.allowed) {
        return NextResponse.json(
          {
            success: false,
            error: "Too many quote dispatch requests. Please wait before trying again.",
          },
          { status: 429 }
        );
      }

      const whatsappConfig = getWhatsAppConfigStatus();
      if (!whatsappConfig.configured) {
        return NextResponse.json(
          {
            success: false,
            sentCount: 0,
            skippedCount: 1,
            skipReasons: [
              `WhatsApp provider is not configured (missing: ${whatsappConfig.missingKeys.join(", ")}).`,
            ],
            error: `WhatsApp provider is not configured (missing: ${whatsappConfig.missingKeys.join(", ")}).`,
          },
          { status: 503 }
        );
      }

      const lead = await assertLeadInCompany(payload.leadId, ctx.companyId);
      const canViewAllLeads =
        hasPermission(ctx.userRole, "leads:view_all") ||
        hasPermission(ctx.userRole, "leads:view_team");
      if (
        !canViewAllLeads &&
        lead.assignedTherapistId !== ctx.userId &&
        (lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
      ) {
        throw new ForbiddenError("You can only send quotes to leads assigned to you.");
      }

      const phoneE164 = normalizeAndValidateLeadPhone(
        lead.phoneE164 || lead.phone || lead.mobile
      );
      if (!phoneE164) {
        const reason = "Selected lead does not have a valid phone number on file.";
        await db.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "LoanQuote",
            entityId: lead.id,
            action: "quote_skipped",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: { skippedCount: 1, reason },
          },
        });
        return NextResponse.json(
          {
            success: false,
            sentCount: 0,
            skippedCount: 1,
            skipReasons: [reason],
            error: reason,
          },
          { status: 422 }
        );
      }

      // Enforce full compliance gate (Consent, OptOut, DND, frequency, calling window)
      const compliance = await evaluateServerCompliance({
        companyId: ctx.companyId,
        phoneE164,
        contactId: lead.contactId || undefined,
        contactName: lead.name,
        leadId: lead.id,
        channel: "whatsapp",
        purpose: "service",
        triggeredBy: "loan_quote",
        dltTemplateId: "loan_emi_quote",
        persistLog: true,
      });

      if (compliance.decision !== "Allowed") {
        await db.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "LoanQuote",
            entityId: lead.id,
            action: "quote_blocked_compliance",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: {
              skippedCount: 1,
              decision: compliance.decision,
              reason: compliance.reason,
            },
          },
        });
        return NextResponse.json(
          {
            success: false,
            sentCount: 0,
            skippedCount: 1,
            skipReasons: [compliance.reason],
            error: compliance.reason,
          },
          { status: 422 }
        );
      }

      // Compute EMI breakdown authoritatively on server
      const breakdown = calculateLoanBreakdown(
        payload.propertyPriceInr,
        payload.downPaymentPercent,
        payload.tenureYears,
        payload.interestRatePct
      );

      const lenderLabel = payload.lenderName ? `${payload.lenderName} (${payload.interestRatePct}% p.a.)` : `${payload.interestRatePct}% p.a.`;
      const propertyLabel = payload.propertyTitle || "your shortlisted property";
      const renderedMessage = [
        `Hello ${lead.name},`,
        ``,
        `Here is your indicative Home Loan EMI Quote for ${propertyLabel}:`,
        `• Property Value: ${formatInrCompact(payload.propertyPriceInr, { isPaise: false })}`,
        `• Down Payment (${payload.downPaymentPercent}%): ${formatInrCompact(breakdown.downPaymentAmount, { isPaise: false })}`,
        `• Loan Principal: ${formatInrCompact(breakdown.loanPrincipal, { isPaise: false })}`,
        `• Interest Rate: ${lenderLabel} for ${payload.tenureYears} yrs`,
        `• Estimated Monthly EMI: ₹${breakdown.monthlyEmi.toLocaleString("en-IN")}/mo`,
        ``,
        `Indicative figures only. Final sanction and rates depend on the bank.`,
      ].join("\n");

      const dispatchRes = await TelephonyService.sendWhatsAppTemplate({
        companyId: ctx.companyId,
        leadId: lead.id,
        leadName: lead.name,
        leadPhoneE164: phoneE164,
        agentName: ctx.userName,
        templateId: "loan_emi_quote",
        renderedMessage,
      });

      if (!dispatchRes.success) {
        const reason = dispatchRes.error || "WhatsApp provider failed to send quote.";
        await db.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "LoanQuote",
            entityId: lead.id,
            action: "quote_failed",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: { skippedCount: 1, reason },
          },
        });
        return NextResponse.json(
          {
            success: false,
            sentCount: 0,
            skippedCount: 1,
            skipReasons: [reason],
            error: reason,
          },
          { status: dispatchRes.statusCode || 502 }
        );
      }

      // Write timeline activity WITHOUT mutating lead.status
      await db.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "whatsapp",
          title: "Loan Quote Dispatched",
          description: `Dispatched indicative EMI quote (₹${breakdown.monthlyEmi.toLocaleString("en-IN")}/mo @ ${payload.interestRatePct}% for ${payload.tenureYears}y${payload.lenderName ? ` · ${payload.lenderName}` : ""}) via WhatsApp. Pipeline stage unchanged.`,
          operator: ctx.userName,
        },
      });

      await db.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "LoanQuote",
          entityId: lead.id,
          action: "quote_dispatched",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            lenderName: payload.lenderName || "Custom Benchmark",
            interestRatePct: payload.interestRatePct,
            tenureYears: payload.tenureYears,
            estimatedEmiInr: breakdown.monthlyEmi,
            sentCount: 1,
            skippedCount: 0,
            leadStageMutated: false,
          },
        },
      });

      return NextResponse.json({
        success: true,
        sentCount: 1,
        skippedCount: 0,
        skipReasons: [],
        estimatedEmi: breakdown.monthlyEmi,
      });
    }

    // 3. CREATE HOME LOAN APPLICATION
    requireAnyPermission(ctx, ["deals:create", "deals:view_all", "deals:view_own"]);

    const rateLimit = await checkScopedRateLimit({
      scope: "loans_create_application",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 30,
      windowMinutes: 10,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many loan application submissions. Please wait." },
        { status: 429 }
      );
    }

    const appliedDate = parseValidatedAppliedDate(payload.appliedDate);
    if (!appliedDate) {
      return NextResponse.json(
        { success: false, error: "Applied date must be a valid non-future date." },
        { status: 400 }
      );
    }

    const lead = payload.leadId
      ? await assertLeadInCompany(payload.leadId, ctx.companyId)
      : null;

    if (lead) {
      const canViewAllLeads =
        hasPermission(ctx.userRole, "leads:view_all") ||
        hasPermission(ctx.userRole, "leads:view_team");
      if (
        !canViewAllLeads &&
        lead.assignedTherapistId !== ctx.userId &&
        (lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
      ) {
        throw new ForbiddenError("You can only log applications for leads assigned to you.");
      }
    }

    const resolvedClientName = lead ? lead.name : payload.clientName?.trim();
    if (!resolvedClientName) {
      return NextResponse.json(
        { success: false, error: "Select a CRM lead or enter a walk-in buyer name." },
        { status: 400 }
      );
    }

    let formattedAmount = payload.loanAmount?.trim() || "";
    if (typeof payload.loanAmountInr === "number" && payload.loanAmountInr > 0) {
      formattedAmount = formatInrCompact(payload.loanAmountInr, { isPaise: false });
    }
    if (!formattedAmount) {
      return NextResponse.json(
        { success: false, error: "Valid loan amount is required." },
        { status: 400 }
      );
    }

    const created = await db.loanApplication.create({
      data: {
        companyId: ctx.companyId,
        leadId: lead?.id || null,
        clientName: resolvedClientName,
        propertyTitle: payload.propertyTitle || null,
        bankName: payload.bankPartner,
        loanAmount: formattedAmount,
        interestRate: payload.interestRate,
        tenureYears: payload.tenureYears,
        emiDisplay: payload.emiDisplay || null,
        stage: payload.stage,
        agentName: ctx.userName,
        notes: payload.notes || null,
        createdAt: appliedDate,
      },
    });

    if (lead) {
      await db.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "note",
          title: "Loan Application Initiated",
          description: `Logged ${formattedAmount} home loan application with ${payload.bankPartner} (${payload.stage}).`,
          operator: ctx.userName,
        },
      });
    }

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "LoanApplication",
        entityId: created.id,
        action: "created",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          leadId: lead?.id || null,
          isWalkIn: !lead,
          bankName: created.bankName,
          stage: created.stage,
          appliedDate: appliedDate.toISOString().slice(0, 10),
        },
      },
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        loan: {
          id: created.id,
          leadId: created.leadId || undefined,
          clientName: created.clientName,
          propertyTitle: created.propertyTitle || undefined,
          bankName: created.bankName,
          loanAmount: created.loanAmount,
          interestRate: created.interestRate,
          tenureYears: created.tenureYears,
          emiDisplay: created.emiDisplay || undefined,
          stage: created.stage,
          createdAt: created.createdAt.toISOString(),
        },
      }),
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed in POST /api/loans:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process loan request" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchLoanSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.action === "toggle_rate") {
      if (ctx.userRole.toUpperCase() !== "ADMIN") {
        return NextResponse.json(
          { error: "Forbidden: Admin role required" },
          { status: 403 }
        );
      }

      const rateLimit = await checkScopedRateLimit({
        scope: "loans_rates_admin",
        key: `${ctx.companyId}:${ctx.userId}`,
        maxAttempts: 30,
        windowMinutes: 10,
      });
      if (!rateLimit.allowed) {
        return NextResponse.json({ error: "Too many requests" }, { status: 429 });
      }

      const { id, isActive } = parsed.data;
      const updated = await db.partnerBankRate.updateMany({
        where: { id, companyId: ctx.companyId },
        data: { isActive, updatedById: ctx.userId },
      });
      if (updated.count === 0) {
        return NextResponse.json({ error: "Bank rate not found" }, { status: 404 });
      }

      await db.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "PartnerBankRate",
          entityId: id,
          action: isActive ? "activated" : "deactivated",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: { isActive },
        },
      });

      return NextResponse.json({ success: true });
    }

    requireAnyPermission(ctx, ["deals:edit", "deals:create"]);

    const rateLimit = await checkScopedRateLimit({
      scope: "loans_stage_patch",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 40,
      windowMinutes: 10,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { id, stage } = parsed.data;
    const ownershipWhere = scopeByOwnership(
      ctx,
      { id, companyId: ctx.companyId },
      { viewAllPermissions: ["deals:view_all", "deals:view_team"], ownerNameField: "agentName" }
    );

    const existing = await db.loanApplication.findFirst({
      where: ownershipWhere,
      select: { id: true, stage: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Loan application not found" }, { status: 404 });
    }

    await db.loanApplication.updateMany({
      where: { id: existing.id, companyId: ctx.companyId },
      data: { stage },
    });

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "LoanApplication",
        entityId: existing.id,
        action: "stage_updated",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          previousStage: existing.stage,
          nextStage: stage,
        },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update loan record:", error);
    return NextResponse.json({ error: "Failed to update loan" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (ctx.userRole.toUpperCase() !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Admin role required to delete partner bank rates" },
        { status: 403 }
      );
    }

    const rateLimit = await checkScopedRateLimit({
      scope: "loans_rates_admin",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 30,
      windowMinutes: 10,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const rateId = (searchParams.get("rateId") || "").trim();
    if (!rateId || rateId.length > 64) {
      return NextResponse.json({ error: "Valid rateId query parameter required" }, { status: 400 });
    }

    const deleted = await db.partnerBankRate.deleteMany({
      where: { id: rateId, companyId: ctx.companyId },
    });
    if (deleted.count === 0) {
      return NextResponse.json({ error: "Bank rate not found" }, { status: 404 });
    }

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "PartnerBankRate",
        entityId: rateId,
        action: "deleted",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: { deleted: true },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to delete bank rate:", error);
    return NextResponse.json({ error: "Failed to delete bank rate" }, { status: 500 });
  }
}
