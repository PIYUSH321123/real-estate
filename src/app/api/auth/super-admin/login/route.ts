import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { authenticateSuperAdmin } from "@/services/auth.service";
import { ADMIN_SESSION_DURATION_SECONDS } from "@/lib/auth/session-config";
import { checkLoginRateLimit, getActionClientIp } from "@/lib/rate-limit";

const adminLoginBodySchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(1),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = adminLoginBodySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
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
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds || 600) },
        }
      );
    }

    const { user, token } = await authenticateSuperAdmin(parsed.data);

    const cookieStore = await cookies();
    cookieStore.set("admin_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: ADMIN_SESSION_DURATION_SECONDS,
    });

    return NextResponse.json({
      success: true,
      user,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Account is deactivated") {
      return NextResponse.json({ error: "Account is deactivated" }, { status: 403 });
    }
    if (message === "Invalid email or password" || message.includes("admin privileges required")) {
      return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
    }
    console.error("Error in super admin login:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
