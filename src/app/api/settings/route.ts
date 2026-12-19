import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import { getEnvReadinessReport, getServerAppBaseUrl } from "@/lib/env";
import { isPlaceholderValue } from "@/lib/auth/jwt-secret";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import {
  AgencyProfileData,
  AgencyProfileSchema,
  DEFAULT_AGENCY_PROFILE,
} from "@/lib/validation/agency-profile";
import {
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
} from "@/lib/tenant-guard";

const ModulesSchema = z
  .object({
    marketing: z.boolean().optional(),
    appointments: z.boolean().optional(),
    billing: z.boolean().optional(),
    patientManagement: z.boolean().optional(),
    leadManagement: z.boolean().optional(),
    activityManagement: z.boolean().optional(),
  })
  .strict();

const PatchSettingsSchema = z
  .object({
    profile: AgencyProfileSchema,
    modules: ModulesSchema.optional(),
  })
  .strict();

function hasLiveEnvValue(key: string): boolean {
  const val = process.env[key]?.trim();
  return Boolean(val && !isPlaceholderValue(val));
}

function buildValidatedProfile(
  rawProfile: Prisma.JsonValue | null | undefined,
  company: {
    name: string;
    reraId: string | null;
    phone: string | null;
    email: string | null;
  }
): AgencyProfileData {
  if (rawProfile && typeof rawProfile === "object" && !Array.isArray(rawProfile)) {
    const parsed = AgencyProfileSchema.safeParse(rawProfile);
    if (parsed.success) {
      return {
        ...parsed.data,
        legalName: parsed.data.legalName || company.name,
        reraNumber: parsed.data.reraNumber || (company.reraId || ""),
        phone: parsed.data.phone || (company.phone || ""),
        email: parsed.data.email || (company.email || ""),
      };
    }
  }

  const fallbackCandidate = {
    ...DEFAULT_AGENCY_PROFILE,
    legalName: company.name || "Agency",
    reraNumber: company.reraId || "",
    phone: company.phone || "",
    email: company.email || "",
  };
  const checked = AgencyProfileSchema.safeParse(fallbackCandidate);
  if (checked.success) return checked.data;

  return {
    ...DEFAULT_AGENCY_PROFILE,
    legalName: company.name || "Agency",
  };
}

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, [
      "leads:view_all",
      "leads:view_team",
      "leads:view_own",
      "users:view_all",
    ]);

    const [company, accessConfig, activeSeatsCount, activeMembers, dbIntegrations] =
      await Promise.all([
        db.company.findUnique({
          where: { id: ctx.companyId },
          select: {
            id: true,
            name: true,
            slug: true,
            email: true,
            phone: true,
            reraId: true,
            status: true,
            subscriptionRenewalDate: true,
            subscriptionPlan: {
              select: {
                id: true,
                name: true,
                price: true,
                description: true,
              },
            },
          },
        }),
        db.companyAccessConfig.findUnique({
          where: { companyId: ctx.companyId },
          select: {
            marketing: true,
            appointments: true,
            billing: true,
            patientManagement: true,
            leadManagement: true,
            activityManagement: true,
            agencyProfile: true,
          },
        }),
        db.user.count({
          where: { companyId: ctx.companyId, isActive: true },
        }),
        db.user.findMany({
          where: { companyId: ctx.companyId, isActive: true },
          select: { id: true, name: true, role: true },
          orderBy: { createdAt: "asc" },
          take: 50,
        }),
        db.integration.findMany({
          where: { companyId: ctx.companyId },
          select: {
            provider: true,
            name: true,
            isEnabled: true,
            updatedAt: true,
          },
        }),
      ]);

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    const profile = buildValidatedProfile(accessConfig?.agencyProfile, company);
    const readiness = getEnvReadinessReport();
    const baseUrlInfo = getServerAppBaseUrl();

    // Twilio Telephony boolean status (never expose secret values)
    const accountSidPresent = hasLiveEnvValue("TWILIO_ACCOUNT_SID");
    const authTokenPresent = hasLiveEnvValue("TWILIO_AUTH_TOKEN");
    const phoneNumberPresent = hasLiveEnvValue("TWILIO_PHONE_NUMBER");
    const apiKeyPresent =
      hasLiveEnvValue("TWILIO_API_KEY_SID") || hasLiveEnvValue("TWILIO_API_KEY");
    const apiSecretPresent =
      hasLiveEnvValue("TWILIO_API_KEY_SECRET") || hasLiveEnvValue("TWILIO_API_SECRET");
    const twimlAppPresent = hasLiveEnvValue("TWILIO_TWIML_APP_SID");
    const whatsappNumberPresent = hasLiveEnvValue("TWILIO_WHATSAPP_NUMBER");
    const appUrlPresent =
      hasLiveEnvValue("NEXT_PUBLIC_APP_URL") || hasLiveEnvValue("APP_BASE_URL");

    const voiceConfigured =
      readiness.subsystems.twilioVoice.configured ||
      (accountSidPresent && authTokenPresent && phoneNumberPresent && appUrlPresent);
    const softphoneConfigured = readiness.subsystems.twilioSoftphone.configured;
    const dltSmsConfigured = readiness.subsystems.twilioDltSms.configured;

    const missingTelephonyItems = Array.from(
      new Set([
        ...readiness.subsystems.twilioVoice.missingKeys,
        ...readiness.subsystems.twilioSoftphone.missingKeys,
        ...(whatsappNumberPresent ? [] : ["TWILIO_WHATSAPP_NUMBER"]),
        ...readiness.subsystems.twilioDltSms.missingKeys,
      ])
    );

    const anyTelephonyPresent =
      accountSidPresent ||
      authTokenPresent ||
      phoneNumberPresent ||
      apiKeyPresent ||
      apiSecretPresent ||
      twimlAppPresent ||
      whatsappNumberPresent;

    const telephonyStatus: "connected" | "partial" | "not_connected" =
      voiceConfigured && softphoneConfigured
        ? "connected"
        : anyTelephonyPresent
          ? "partial"
          : "not_connected";

    const metaDbRow = dbIntegrations.find((row) =>
      String(row.provider).toUpperCase().includes("META")
    );
    const metaConnected =
      Boolean(metaDbRow?.isEnabled) && readiness.subsystems.metaAds.configured;
    const whatsappConnected = voiceConfigured && whatsappNumberPresent;

    const integrationsList = [
      {
        key: "whatsapp_cloud",
        name: "WhatsApp Cloud / Twilio Sender",
        status: whatsappConnected ? ("Connected" as const) : ("Not configured" as const),
        detail: whatsappConnected
          ? "Twilio credentials & WhatsApp sender configured"
          : "Missing TWILIO_WHATSAPP_NUMBER or Twilio voice credentials",
      },
      {
        key: "meta_ads",
        name: "Meta Lead Ads OAuth",
        status: metaConnected
          ? ("Connected" as const)
          : readiness.subsystems.metaAds.configured
            ? ("Not configured" as const)
            : ("Not configured" as const),
        detail: metaConnected
          ? "OAuth app configured and tenant integration enabled"
          : readiness.subsystems.metaAds.missingKeys.length > 0
            ? `Missing env: ${readiness.subsystems.metaAds.missingKeys.join(", ")}`
            : "Connect Meta account under Lead Sources",
        callbackUrl: baseUrlInfo.baseUrl
          ? `${baseUrlInfo.baseUrl}/api/integrations/meta/callback`
          : "",
        isLocalhostUrl: baseUrlInfo.isLocalhost,
      },
      {
        key: "portals",
        name: "99acres & MagicBricks Sync",
        status: "Planned" as const,
        detail: "Direct portal API connectors are not yet available",
      },
      {
        key: "gcal_maps",
        name: "Google Calendar & Maps API",
        status: "Planned" as const,
        detail: "Site visit calendar sync & route optimization not yet integrated",
      },
    ];

    const connectedCount = integrationsList.filter(
      (item) => item.status === "Connected"
    ).length;

    return NextResponse.json(
      toJsonSafe({
        success: true,
        company: {
          id: company.id,
          slug: company.slug,
          status: company.status,
        },
        profile,
        modules: accessConfig
          ? {
              marketing: accessConfig.marketing,
              appointments: accessConfig.appointments,
              billing: accessConfig.billing,
              patientManagement: accessConfig.patientManagement,
              leadManagement: accessConfig.leadManagement,
              activityManagement: accessConfig.activityManagement,
            }
          : {
              marketing: false,
              appointments: false,
              billing: false,
              patientManagement: false,
              leadManagement: true,
              activityManagement: true,
            },
        integrationsSummary: {
          connectedCount,
          totalCount: integrationsList.length,
          items: integrationsList,
          whatsappTemplateVerified: false,
        },
        telephony: {
          status: telephonyStatus,
          voiceConfigured,
          softphoneConfigured,
          dltSmsConfigured,
          whatsappConfigured: whatsappNumberPresent,
          checks: {
            TWILIO_ACCOUNT_SID: accountSidPresent,
            TWILIO_AUTH_TOKEN: authTokenPresent,
            TWILIO_PHONE_NUMBER: phoneNumberPresent,
            TWILIO_API_KEY_SID: apiKeyPresent,
            TWILIO_API_KEY_SECRET: apiSecretPresent,
            TWILIO_TWIML_APP_SID: twimlAppPresent,
            TWILIO_WHATSAPP_NUMBER: whatsappNumberPresent,
            TWILIO_DLT_ENTITY_ID: hasLiveEnvValue("TWILIO_DLT_ENTITY_ID"),
            TWILIO_DLT_SENDER_ID: hasLiveEnvValue("TWILIO_DLT_SENDER_ID"),
          },
          missingItems: missingTelephonyItems,
        },
        subscription: {
          workspaceStatus: company.status,
          planName: company.subscriptionPlan?.name || null,
          planPriceInr:
            typeof company.subscriptionPlan?.price === "number"
              ? company.subscriptionPlan.price
              : null,
          planDescription: company.subscriptionPlan?.description || null,
          renewalDate: company.subscriptionRenewalDate
            ? company.subscriptionRenewalDate.toISOString()
            : null,
          activeSeatsCount,
          members: activeMembers,
        },
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /api/settings error");
    return NextResponse.json({ error: "Failed to load settings." }, { status: 500 });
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
        { error: "Forbidden: Only workspace administrators may modify agency settings." },
        { status: 403 }
      );
    }
    requirePermission(ctx, "users:manage");

    const rate = await checkScopedRateLimit({
      scope: "settings_update",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many settings updates. Please wait before trying again." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchSettingsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { profile, modules } = parsed.data;

    const result = await db.$transaction(async (tx) => {
      const updatedCompany = await tx.company.update({
        where: { id: ctx.companyId },
        data: {
          name: profile.legalName,
          reraId: profile.reraNumber || null,
          phone: profile.phone || null,
          email: profile.email || null,
        },
        select: {
          id: true,
          slug: true,
          status: true,
          name: true,
          reraId: true,
          phone: true,
          email: true,
        },
      });

      await tx.companyAccessConfig.upsert({
        where: { companyId: ctx.companyId },
        update: {
          agencyProfile: profile as unknown as Prisma.InputJsonValue,
          ...(modules || {}),
        },
        create: {
          companyId: ctx.companyId,
          agencyProfile: profile as unknown as Prisma.InputJsonValue,
          ...(modules || {}),
        },
      });

      // Record non-sensitive metadata only (never log GSTIN, phone, email, address, RERA ID, or broker name values)
      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "settings",
          entityId: ctx.companyId,
          action: "UPDATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            updatedSections: ["agencyProfile", ...(modules ? ["modules"] : [])],
            hasReraNumber: Boolean(profile.reraNumber),
            hasGstin: Boolean(profile.gstin),
            autoWatermarkRera: profile.autoWatermarkRera,
            defaultLanguage: profile.defaultLanguage,
          },
        },
      });

      return updatedCompany;
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        company: {
          id: result.id,
          slug: result.slug,
          status: result.status,
        },
        profile,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("PATCH /api/settings error");
    return NextResponse.json({ error: "Failed to save settings." }, { status: 500 });
  }
}
