import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth/admin-guard";
import { handleAuthError } from "@/lib/auth/guards";
import { createCompanySchema } from "@/lib/validations/company";
import { createCompany } from "@/services/company.service";

const strictCreateCompanySchema = createCompanySchema.strict();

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
