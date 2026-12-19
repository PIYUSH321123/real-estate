import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth/admin-guard";
import { handleAuthError } from "@/lib/auth/guards";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { createCompanySchema } from "@/lib/validations/company";
import { createCompany } from "@/services/company.service";

const strictCreateCompanySchema = createCompanySchema.strict();

const VerifyPartnerCompanySchema = z
  .object({
    companyId: z.string().trim().min(1).max(64),
    verified: z.boolean(),
  })
  .strict();

/**
 * Next.js Route Handler for POST /api/companies (SUPER_ADMIN only)
 */
export async function POST(request: NextRequest) {
  try {
    await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    const validationResult = strictCreateCompanySchema.safeParse(body);

    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Validation failed",
          errors: validationResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const newCompany = await createCompany(validationResult.data);

    return NextResponse.json(
      {
        success: true,
        message: "Company created successfully",
        data: newCompany,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;

    const errObj =
      typeof error === "object" && error !== null
        ? (error as { statusCode?: number; message?: string; errors?: unknown })
        : {};
    if (errObj.statusCode === 400) {
      return NextResponse.json(
        {
          success: false,
          message: errObj.message || "Validation failed",
          errors: errObj.errors,
        },
        { status: 400 }
      );
    }

    console.error("Error creating company via API route:", error);
    return NextResponse.json(
      {
        success: false,
        message: "An unexpected error occurred while creating the company.",
      },
      { status: 500 }
    );
  }
}

/**
 * Platform-only SUPER_ADMIN endpoint to verify or revoke a partner agency's RERA verification flag.
 * Tenant admins cannot call this endpoint (`requireSuperAdmin` reads `admin_session` only).
 */
export async function PATCH(request: NextRequest) {
  try {
    const adminSession = await requireSuperAdmin();

    const rate = await checkScopedRateLimit({
      scope: "super_admin_verify_company",
      key: adminSession.userId,
      maxAttempts: 30,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many verification updates. Please wait." },
        { status: 429 }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = VerifyPartnerCompanySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Validation failed", errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { companyId, verified } = parsed.data;
    const company = await db.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        reraId: true,
        accessConfig: { select: { agencyProfile: true } },
      },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Company not found" }, { status: 404 });
    }

    const profileObj =
      company.accessConfig?.agencyProfile &&
      typeof company.accessConfig.agencyProfile === "object" &&
      !Array.isArray(company.accessConfig.agencyProfile)
        ? (company.accessConfig.agencyProfile as Record<string, unknown>)
        : {};
    const savedRera =
      (company.reraId && company.reraId.trim()) ||
      (typeof profileObj.reraNumber === "string" ? profileObj.reraNumber.trim() : "");

    if (verified && !savedRera) {
      return NextResponse.json(
        {
          success: false,
          message: "Company must save a valid RERA registration number before verification.",
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const updated = await db.company.update({
      where: { id: companyId },
      data: {
        ...(verified && !company.reraId && savedRera ? { reraId: savedRera } : {}),
        verifiedAt: verified ? now : null,
        verifiedById: verified ? adminSession.userId : null,
      },
      select: {
        id: true,
        reraId: true,
        verifiedAt: true,
        verifiedById: true,
      },
    });

    await db.auditLog.create({
      data: {
        companyId: company.id,
        entityType: "CompanyVerification",
        entityId: company.id,
        action: verified ? "PLATFORM_VERIFIED" : "PLATFORM_VERIFICATION_REVOKED",
        actorId: adminSession.userId,
        actorName: adminSession.name,
        actorRole: adminSession.role,
        changes: { verified, reraSaved: Boolean(savedRera) },
      },
    });

    return NextResponse.json({
      success: true,
      verification: updated,
    });
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed updating partner verification:", error);
    return NextResponse.json(
      { success: false, message: "Failed to update verification status" },
      { status: 500 }
    );
  }
}
