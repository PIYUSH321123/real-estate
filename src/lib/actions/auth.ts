"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import {
  companyLoginSchema,
  adminLoginSchema,
  type CompanyLoginInput,
  type AdminLoginInput,
} from "@/lib/validations/auth";
import {
  authenticateSuperAdmin,
  authenticateCompanyStaff,
} from "@/services/auth.service";
import {
  ADMIN_SESSION_DURATION_SECONDS,
  COMPANY_SESSION_DURATION_SECONDS,
} from "@/lib/auth/session-config";
import { checkLoginRateLimit, getActionClientIp } from "@/lib/rate-limit";

type ActionResult =
  | { success: true }
  | { success: false; error: string };

const companySlugSchema = z.string().regex(/^[a-z0-9-]{2,63}$/);

/**
 * Server Action for Company Admin and Staff login
 */
export async function signInCompanyStaff(
  companySlug: string,
  input: CompanyLoginInput
): Promise<ActionResult> {
  try {
    const slugParsed = companySlugSchema.safeParse(companySlug);
    const parsed = companyLoginSchema.safeParse(input);
    if (!slugParsed.success || !parsed.success) {
      return { success: false, error: "Please check your email and password." };
    }

    const ipAddress = await getActionClientIp();
    const rate = await checkLoginRateLimit({
      scope: "company_login",
      identifier: `${slugParsed.data}:${parsed.data.email}`,
      ipAddress,
      maxAttempts: 5,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return {
        success: false,
        error: "Too many login attempts. Please wait 10 minutes and try again.",
      };
    }

    const { token } = await authenticateCompanyStaff({
      email: parsed.data.email,
      password: parsed.data.password,
      companySlug: slugParsed.data,
    });

    const cookieStore = await cookies();
    cookieStore.set("session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COMPANY_SESSION_DURATION_SECONDS,
    });

    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (message === "Clinic not found" || message === "Invalid email or password") {
      return { success: false, error: "Incorrect email or password." };
    }
    if (code === "COMPANY_SUSPENDED" || message === "Account is deactivated") {
      return { success: false, error: "This organization workspace is suspended or inactive." };
    }
    console.error("Error in signInCompanyStaff Server Action:", error);
    return { success: false, error: "Something went wrong. Please try again." };
  }
}

/**
 * Server Action for Super Admin login
 */
export async function signInSuperAdmin(input: AdminLoginInput): Promise<ActionResult> {
  try {
    const parsed = adminLoginSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Please check every field and try again." };
    }

    const ipAddress = await getActionClientIp();
    const rate = await checkLoginRateLimit({
      scope: "super_admin_login",
      identifier: parsed.data.email,
      ipAddress,
      maxAttempts: 3,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return {
        success: false,
        error: "Too many login attempts. Please wait 10 minutes and try again.",
      };
    }

    const { token } = await authenticateSuperAdmin({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    const cookieStore = await cookies();
    cookieStore.set("admin_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: ADMIN_SESSION_DURATION_SECONDS,
    });

    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Account is deactivated") {
      return { success: false, error: "Account is deactivated" };
    }
    if (
      message === "Invalid email or password" ||
      message.includes("admin privileges required")
    ) {
      return { success: false, error: "Incorrect email or password." };
    }
    console.error("Error in signInSuperAdmin Server Action:", error);
    return { success: false, error: "Something went wrong. Please try again." };
  }
}
