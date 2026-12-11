"use server";

import { cookies } from "next/headers";
import { staffLoginSchema, type StaffLoginInput } from "@/lib/validations/auth";
import { authenticateCompanyStaff } from "@/services/auth.service";
import { COMPANY_SESSION_DURATION_SECONDS } from "@/lib/auth/session-config";
import { checkLoginRateLimit, getActionClientIp } from "@/lib/rate-limit";

export async function loginStaff(input: StaffLoginInput) {
  try {
    const parsed = staffLoginSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message };
    }

    const ipAddress = await getActionClientIp();
    const rate = await checkLoginRateLimit({
      scope: "company_login",
      identifier: `${parsed.data.companySlug}:${parsed.data.email}`,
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

    const { user, token } = await authenticateCompanyStaff({
      email: parsed.data.email,
      password: parsed.data.password,
      companySlug: parsed.data.companySlug,
    });

    const cookieStore = await cookies();
    cookieStore.set("session", token, {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: COMPANY_SESSION_DURATION_SECONDS,
    });

    return { success: true, user };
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
    console.error("Staff login error:", error);
    return { success: false, error: "An unexpected error occurred." };
  }
}

export async function logoutStaff() {
  try {
    const cookieStore = await cookies();
    cookieStore.set("session", "", {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 0,
    });
  } catch (e) {
    console.error("Staff logout failed:", e);
  }
  return { success: true };
}
