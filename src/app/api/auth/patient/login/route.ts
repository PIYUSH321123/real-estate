import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { authenticatePatient } from "@/services/auth.service";
import { PATIENT_SESSION_DURATION_SECONDS } from "@/lib/auth/session-config";
import { checkLoginRateLimit, getActionClientIp } from "@/lib/rate-limit";

const patientLoginBodySchema = z
  .object({
    emailOrMobile: z.string().trim().min(1).max(160),
    password: z.string().min(1).max(128),
    companySlug: z.string().regex(/^[a-z0-9-]{2,63}$/),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = patientLoginBodySchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Email/Mobile, password, and valid company slug are required" },
        { status: 400 }
      );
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
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds || 600) },
        }
      );
    }

    const { patient, token } = await authenticatePatient(parsed.data);

    const cookieStore = await cookies();
    cookieStore.set("patient_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: PATIENT_SESSION_DURATION_SECONDS,
    });

    return NextResponse.json({
      success: true,
      patient,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (message === "Clinic not found" || message === "Invalid email/mobile or password") {
      return NextResponse.json({ error: "Incorrect email/mobile or password." }, { status: 401 });
    }
    if (code === "COMPANY_SUSPENDED") {
      return NextResponse.json(
        { error: "This organization workspace is suspended or inactive.", code: "COMPANY_SUSPENDED" },
        { status: 403 }
      );
    }
    console.error("Error in patient login route:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
