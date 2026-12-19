import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext, parseBudgetToPaise } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { canViewFullPhoneForCompany } from "@/lib/auth/phone-mask-policy";
import { toJsonSafe } from "@/lib/serialize";
import { getServerAppBaseUrl } from "@/lib/env";
import { isPlaceholderValue } from "@/lib/auth/jwt-secret";
import { toE164 } from "@/lib/utils/phone-normalize";
import { evaluateServerCompliance } from "@/lib/services/compliance-server";
import { TelephonyService } from "@/lib/services/telephony-service";
import {
  computeSmartMatchScore,
  SMART_MATCH_FORMULA_TOOLTIP,
  SMART_MATCH_WEIGHTS,
} from "@/lib/services/smart-match-score";
import {
  assertLeadInCompany,
  assertPropertyInCompany,
  ForbiddenError,
  handleTenantGuardError,
  requireAnyPermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";
import { checkScopedRateLimit } from "@/lib/rate-limit";

const PHONE_E164_REGEX = /^\+[1-9]\d{9,14}$/;

const SmartMatchBroadcastSchema = z
  .object({
    propertyId: z.string().trim().min(1, "propertyId is required").max(64),
    leadIds: z.array(z.string().trim().min(1).max(64)).min(1).max(100),
  })
  .strict();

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

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const { searchParams } = new URL(req.url);
    const propertyId = (searchParams.get("propertyId") || "").trim();
    const heatFilter = (searchParams.get("heat") || "all").trim();
    const sortBy = (searchParams.get("sort") || "score").trim();
    const pageParam = Number(searchParams.get("page") || "1");
    const limitParam = Number(searchParams.get("limit") || "10");
    const page = Math.max(1, Number.isFinite(pageParam) ? Math.trunc(pageParam) : 1);
    const limit = Math.min(50, Math.max(1, Number.isFinite(limitParam) ? Math.trunc(limitParam) : 10));

    const canViewAllProps = hasPermission(ctx.userRole, "properties:view_all");
    const leadWhere = scopeByOwnership(ctx, { companyId: ctx.companyId });
    const baseUrlInfo = getServerAppBaseUrl();
    const whatsappConfig = getWhatsAppConfigStatus();

    // Verify property belongs to tenant when explicitly selected
    if (propertyId) {
      await assertPropertyInCompany(propertyId, ctx.companyId);
    }

    const [dbProps, totalLeadsCount] = await Promise.all([
      db.property.findMany({
        where: {
          companyId: ctx.companyId,
          ...(canViewAllProps ? {} : { isShared: true }),
        },
        select: {
          id: true,
          slug: true,
          title: true,
          locality: true,
          city: true,
          bhk: true,
          carpetAreaSqft: true,
          pricePaise: true,
          priceDisplay: true,
          status: true,
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.lead.count({ where: leadWhere }),
    ]);

    const properties = dbProps.map((p) => ({
      id: p.id,
      slug: p.slug || p.id,
      title: p.title,
      locality: p.locality,
      city: p.city,
      bhk: p.bhk,
      sqft: p.carpetAreaSqft ?? 0,
      priceDisplay: p.priceDisplay,
      price: p.pricePaise ? Number(p.pricePaise) / 100 : 0,
      status: p.status,
    }));

    // Auto-alerts honesty: automated WhatsApp milestone workers do not exist in backend yet
    const autoAlerts = {
      activeCount: 0,
      rules: [
        {
          id: "price_drop",
          title: "Price drop",
          status: "Coming soon" as const,
          description:
            "Notify leads who viewed the property when pricing drops by 2% or more.",
        },
        {
          id: "dormant_revival",
          title: "Dormant lead revival",
          status: "Coming soon" as const,
          description:
            "Send matching inventory alerts to leads inactive for 30+ days.",
        },
        {
          id: "possession_update",
          title: "Possession update",
          status: "Coming soon" as const,
          description:
            "Notify interested buyers when OC or RERA milestones are granted.",
        },
      ],
    };

    const selectedRow = propertyId
      ? dbProps.find((p) => p.id === propertyId || p.slug === propertyId) || null
      : null;

    if (!selectedRow) {
      return NextResponse.json(
        toJsonSafe({
          success: true,
          properties,
          totalPropertiesCount: properties.length,
          totalLeadsCount,
          selectedProperty: null,
          brochureUrl: null,
          isLocalhostUrl: baseUrlInfo.isLocalhost,
          whatsappConfig: {
            ...whatsappConfig,
            templateId: "brochure_dispatch",
            templateName: "Property Brochure Dispatch",
          },
          scoringMeta: {
            weights: SMART_MATCH_WEIGHTS,
            formulaTooltip: SMART_MATCH_FORMULA_TOOLTIP,
          },
          autoAlerts,
          matches: [],
          totalMatches: 0,
          page: 1,
          limit,
          totalPages: 1,
        })
      );
    }

    const canViewFullPhone = await canViewFullPhoneForCompany(ctx.companyId, ctx.userRole);

    const [dbLeads, optOuts, dnds, consents] = await Promise.all([
      db.lead.findMany({
        where: {
          ...leadWhere,
          status: { notIn: ["Lost", "Won", "Booked / Won"] },
        },
        select: {
          id: true,
          name: true,
          mobile: true,
          phoneE164: true,
          bhk: true,
          locality: true,
          budgetPaise: true,
          budgetDisplay: true,
          score: true,
          status: true,
          whatsappOptIn: true,
          assignedAgentName: true,
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      db.optOut.findMany({
        where: { companyId: ctx.companyId, channels: { hasSome: ["whatsapp", "all"] } },
        select: { phoneE164: true },
        take: 500,
      }),
      db.dndEntry.findMany({
        where: { companyId: ctx.companyId, isActive: true },
        select: { phoneE164: true },
        take: 500,
      }),
      db.consent.findMany({
        where: {
          companyId: ctx.companyId,
          purpose: "service",
          channels: { hasSome: ["whatsapp", "all"] },
        },
        select: { phoneE164: true },
        take: 500,
      }),
    ]);

    const optOutPhones = new Set(optOuts.map((o) => toE164(o.phoneE164)));
    const dndPhones = new Set(dnds.map((d) => toE164(d.phoneE164)));
    const consentPhones = new Set(consents.map((c) => toE164(c.phoneE164)));

    const slugOrId = selectedRow.slug || selectedRow.id;
    const brochureUrl = baseUrlInfo.baseUrl
      ? `${baseUrlInfo.baseUrl}/properties/${slugOrId}`
      : null;

    const heatRank: Record<string, number> = { Hot: 3, Warm: 2, Cold: 1 };

    const allScored = dbLeads
      .map((l) => {
        const phoneE164 = toE164(l.phoneE164 || l.mobile);
        const scored = computeSmartMatchScore(selectedRow, l);
        const hasWhatsappConsent = consentPhones.has(phoneE164);
        const isOptedOut = optOutPhones.has(phoneE164);
        const isDnd = dndPhones.has(phoneE164);

        const complianceBlockReason = !PHONE_E164_REGEX.test(phoneE164)
          ? "Invalid mobile number"
          : isOptedOut
            ? "Lead opted out of WhatsApp"
            : isDnd
              ? "Number is on DND registry"
              : !hasWhatsappConsent
                ? "No WhatsApp consent on file"
                : null;

        return {
          leadId: l.id,
          name: l.name,
          mobileDisplay: canViewFullPhone ? l.mobile : maskPhoneNumber(l.mobile),
          bhk: l.bhk || "",
          locality: l.locality || "",
          budgetDisplay:
            l.budgetDisplay ||
            (l.budgetPaise ? formatRupeeShort(l.budgetPaise, true) : "—"),
          assignedAgent: l.assignedAgentName || "Unassigned",
          matchScore: scored.matchScore,
          heat: scored.heat,
          reasons: scored.reasons,
          breakdown: scored.breakdown,
          leadBudgetRupees: scored.leadBudgetRupees,
          whatsappEligible: complianceBlockReason === null,
          complianceNote: complianceBlockReason || "Eligible (consent verified)",
        };
      })
      .filter((item) => {
        if (heatFilter !== "all" && item.heat !== heatFilter) return false;
        return item.matchScore >= (heatFilter === "all" ? 50 : 40);
      })
      .sort((a, b) => {
        if (sortBy === "heat") {
          return (heatRank[b.heat] || 0) - (heatRank[a.heat] || 0) || b.matchScore - a.matchScore;
        }
        if (sortBy === "budget") {
          return b.leadBudgetRupees - a.leadBudgetRupees || b.matchScore - a.matchScore;
        }
        return b.matchScore - a.matchScore;
      });

    const totalMatches = allScored.length;
    const totalPages = Math.max(1, Math.ceil(totalMatches / limit));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * limit;
    const paginated = allScored.slice(startIdx, startIdx + limit);

    return NextResponse.json(
      toJsonSafe({
        success: true,
        properties,
        totalPropertiesCount: properties.length,
        totalLeadsCount,
        selectedProperty: {
          id: selectedRow.id,
          slug: slugOrId,
          title: selectedRow.title,
          locality: selectedRow.locality,
          city: selectedRow.city,
          bhk: selectedRow.bhk,
          sqft: selectedRow.carpetAreaSqft ?? 0,
          priceDisplay: selectedRow.priceDisplay,
          price: selectedRow.pricePaise
            ? Number(selectedRow.pricePaise) / 100
            : parseBudgetToPaise(selectedRow.priceDisplay) / 100,
        },
        brochureUrl,
        isLocalhostUrl: baseUrlInfo.isLocalhost,
        whatsappConfig: {
          ...whatsappConfig,
          templateId: "brochure_dispatch",
          templateName: "Property Brochure Dispatch",
        },
        scoringMeta: {
          weights: SMART_MATCH_WEIGHTS,
          formulaTooltip: SMART_MATCH_FORMULA_TOOLTIP,
        },
        autoAlerts,
        matches: paginated,
        allMatchedLeadIds: allScored.map((m) => m.leadId),
        eligibleLeadCount: allScored.filter((m) => m.whatsappEligible).length,
        totalMatches,
        page: safePage,
        limit,
        totalPages,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch smart matches:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch smart matches" },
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
    requireAnyPermission(ctx, ["leads:edit", "campaigns:manage"]);

    const whatsappConfig = getWhatsAppConfigStatus();
    if (!whatsappConfig.configured) {
      return NextResponse.json(
        {
          success: false,
          error: `WhatsApp provider is not configured (missing: ${whatsappConfig.missingKeys.join(", ")}).`,
        },
        { status: 503 }
      );
    }

    const rate = await checkScopedRateLimit({
      scope: "smart_match_broadcast",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 15,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many broadcast requests. Please wait before trying again.",
        },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = SmartMatchBroadcastSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { propertyId } = parsed.data;
    const uniqueLeadIds = Array.from(new Set(parsed.data.leadIds));
    const targetProperty = await assertPropertyInCompany(propertyId, ctx.companyId);

    const canViewAllLeads =
      hasPermission(ctx.userRole, "leads:view_all") ||
      hasPermission(ctx.userRole, "leads:view_team");

    const baseUrlInfo = getServerAppBaseUrl();
    const slugOrId = targetProperty.slug || targetProperty.id;
    const brochureLink = baseUrlInfo.baseUrl
      ? `${baseUrlInfo.baseUrl}/properties/${slugOrId}`
      : `/properties/${slugOrId}`;

    const sentLeadIds: string[] = [];
    const skipped: Array<{ leadId: string; leadName: string; reason: string }> = [];

    for (const id of uniqueLeadIds) {
      const lead = await assertLeadInCompany(id, ctx.companyId);

      // Enforce ownership for agent-level roles
      if (
        !canViewAllLeads &&
        lead.assignedTherapistId !== ctx.userId &&
        (lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
      ) {
        throw new ForbiddenError("You can only message leads assigned to you.");
      }

      const phoneE164 = toE164(lead.phoneE164 || lead.mobile);
      if (!PHONE_E164_REGEX.test(phoneE164)) {
        skipped.push({
          leadId: lead.id,
          leadName: lead.name,
          reason: "Invalid phone number",
        });
        continue;
      }

      // Evaluate full compliance gate (Consent, OptOut, DND, frequency, calling window) + ComplianceLog
      const compliance = await evaluateServerCompliance({
        companyId: ctx.companyId,
        phoneE164,
        contactId: lead.contactId || undefined,
        contactName: lead.name,
        leadId: lead.id,
        channel: "whatsapp",
        purpose: "service",
        triggeredBy: "smart_match_broadcast",
        dltTemplateId: "brochure_dispatch",
        persistLog: true,
      });

      if (compliance.decision !== "Allowed") {
        skipped.push({
          leadId: lead.id,
          leadName: lead.name,
          reason: compliance.reason,
        });
        continue;
      }

      const renderedMessage = `Hello ${lead.name}, based on your home search we matched ${targetProperty.title} (${targetProperty.locality}, ${targetProperty.bhk}, ${targetProperty.priceDisplay}). View brochure: ${brochureLink}`;

      const dispatchRes = await TelephonyService.sendWhatsAppTemplate({
        companyId: ctx.companyId,
        leadId: lead.id,
        leadName: lead.name,
        leadPhoneE164: phoneE164,
        agentName: ctx.userName,
        templateId: "brochure_dispatch",
        renderedMessage,
      });

      if (!dispatchRes.success) {
        skipped.push({
          leadId: lead.id,
          leadName: lead.name,
          reason: dispatchRes.error || "Provider delivery failed",
        });
        continue;
      }

      await db.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "whatsapp",
          title: "Smart Match Brochure Dispatched",
          description: `Dispatched template brochure_dispatch for "${targetProperty.title}".`,
          operator: ctx.userName,
        },
      });

      sentLeadIds.push(lead.id);
    }

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "smart_match",
        entityId: targetProperty.id,
        action: "BROADCAST",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          propertyTitle: targetProperty.title,
          templateId: "brochure_dispatch",
          requestedCount: uniqueLeadIds.length,
          sentCount: sentLeadIds.length,
          skippedCount: skipped.length,
          sentLeadIds,
          skippedReasons: skipped.map((s) => ({ leadId: s.leadId, reason: s.reason })),
        },
      },
    });

    return NextResponse.json({
      success: true,
      sentCount: sentLeadIds.length,
      skippedCount: skipped.length,
      sentLeadIds,
      skipped,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to dispatch smart match broadcast:", error);
    return NextResponse.json(
      { success: false, error: "Failed to dispatch smart match messages" },
      { status: 500 }
    );
  }
}
