"use server";

import { z } from "zod";
import { getAdminSession } from "@/lib/auth-server";
import { requireSuperAdmin } from "@/lib/auth/admin-guard";
import { requireUser } from "@/lib/auth/guards";
import { createCompanySchema, type CreateCompanyInput } from "@/lib/validations/company";
import {
  createCompany,
  getCompanyBySlug,
  getCompaniesList,
} from "@/services/company.service";
import type { CompanyConfig } from "@/lib/companies";

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; errors?: Record<string, string[]> };

const strictCreateCompanySchema = createCompanySchema.strict();
const slugSchema = z.string().trim().regex(/^[a-z0-9-]{2,63}$/);

/**
 * Server Action to create a company (SUPER_ADMIN only).
 */
export async function createCompanyAction(
  input: CreateCompanyInput
): Promise<ActionResult<unknown>> {
  try {
    await requireSuperAdmin();
  } catch {
    return { success: false, error: "Unauthorized" };
  }

  try {
    const validationResult = strictCreateCompanySchema.safeParse(input);

    if (!validationResult.success) {
      const errors = validationResult.error.flatten().fieldErrors;
      const formattedErrors: Record<string, string[]> = {};

      for (const [key, value] of Object.entries(errors)) {
        if (value) {
          formattedErrors[key] = value;
        }
      }

      return {
        success: false,
        error: "Validation failed. Please correct the errors and try again.",
        errors: formattedErrors,
      };
    }

    const company = await createCompany(validationResult.data);

    return {
      success: true,
      data: company,
    };
  } catch (error: unknown) {
    const errObj =
      typeof error === "object" && error !== null
        ? (error as { statusCode?: number; message?: string; errors?: Record<string, string[]> })
        : {};
    if (errObj.statusCode === 400) {
      return {
        success: false,
        error: errObj.message || "Validation failed.",
        errors: errObj.errors,
      };
    }
    console.error("Error in createCompanyAction server action:", error);
    return {
      success: false,
      error: "An unexpected error occurred while creating the company. Please try again.",
    };
  }
}

export async function checkCompanyExistsAction(slug: string): Promise<boolean> {
  try {
    await requireSuperAdmin();
  } catch {
    return false;
  }

  const parsed = slugSchema.safeParse((slug || "").toLowerCase().trim());
  if (!parsed.success) return false;

  try {
    const company = await getCompanyBySlug(parsed.data);
    return company !== null;
  } catch (error) {
    console.error("Error in checkCompanyExistsAction:", error);
    return false;
  }
}

export async function getCompanyBySlugAction(slug: string): Promise<CompanyConfig | null> {
  const parsed = slugSchema.safeParse((slug || "").toLowerCase().trim());
  if (!parsed.success) return null;

  const adminSession = await getAdminSession();
  if (!adminSession) {
    try {
      const userSession = await requireUser();
      if (userSession.companySlug !== parsed.data) {
        return null;
      }
    } catch {
      return null;
    }
  }

  try {
    const company = await getCompanyBySlug(parsed.data);
    return company as CompanyConfig | null;
  } catch (error) {
    console.error("Error in getCompanyBySlugAction:", error);
    return null;
  }
}

export async function getCompaniesListAction() {
  await requireSuperAdmin();
  return await getCompaniesList();
}
