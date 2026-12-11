import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { authenticateCompanyStaff } from "@/services/auth.service";
import { COMPANY_SESSION_DURATION_SECONDS } from "@/lib/auth/session-config";
import { checkLoginRateLimit, getActionClientIp } from "@/lib/rate-limit";

const loginBodySchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(1),
    companySlug: z.string().regex(/^[a-z0-9-]{2,63}$/),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginBodySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Email, password, and valid company slug are required" },
        { status: 400 }
      );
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
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds || 600) },
        }
      );
    }

    const { user, token } = await authenticateCompanyStaff(parsed.data);

    const cookieStore = await cookies();
    cookieStore.set("session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COMPANY_SESSION_DURATION_SECONDS,
    });

    return NextResponse.json({
      success: true,
      user,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (message === "Clinic not found" || message === "Invalid email or password") {
      return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
    }
    if (code === "COMPANY_SUSPENDED" || message === "Account is deactivated") {
      return NextResponse.json(
        { error: "This organization workspace is suspended or inactive.", code: "COMPANY_SUSPENDED" },
        { status: 403 }
      );
    }
    console.error("Error in company login route:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
