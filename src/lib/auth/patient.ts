"use server";

import { cookies } from "next/headers";
import { patientLoginSchema, type PatientLoginInput } from "@/lib/validations/auth";
import { authenticatePatient } from "@/services/auth.service";
import { PATIENT_SESSION_DURATION_SECONDS } from "@/lib/auth/session-config";
import { checkLoginRateLimit, getActionClientIp } from "@/lib/rate-limit";

export async function loginPatient(input: PatientLoginInput) {
  try {
    const parsed = patientLoginSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message };
    }

    const ipAddress = await getActionClientIp();
    const rate = await checkLoginRateLimit({
      scope: "patient_login",
      identifier: `${parsed.data.companySlug}:${parsed.data.emailOrMobile}`,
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

    const { patient, token } = await authenticatePatient({
      emailOrMobile: parsed.data.emailOrMobile,
      password: parsed.data.password,
      companySlug: parsed.data.companySlug,
    });

    const cookieStore = await cookies();
    cookieStore.set("patient_session", token, {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: PATIENT_SESSION_DURATION_SECONDS,
    });

    return { success: true, patient };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (message === "Clinic not found" || message === "Invalid email/mobile or password") {
      return { success: false, error: "Incorrect email/mobile or password." };
    }
    if (code === "COMPANY_SUSPENDED") {
      return { success: false, error: "This organization workspace is suspended or inactive." };
    }
    console.error("Patient login error:", error);
    return { success: false, error: "An unexpected error occurred." };
  }
}

export async function logoutPatient() {
  try {
    const cookieStore = await cookies();
    cookieStore.set("patient_session", "", {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 0,
    });
  } catch (e) {
    console.error("Patient logout failed:", e);
  }
  return { success: true };
}
