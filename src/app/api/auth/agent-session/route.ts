import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import db from "@/lib/db";
import { comparePassword, getUserSession, signJWT } from "@/lib/auth-server";
import {
  COMPANY_SESSION_DURATION_SECONDS,
  COMPANY_SESSION_JWT_EXP,
} from "@/lib/auth/session-config";
import { checkLoginRateLimit, getActionClientIp } from "@/lib/rate-limit";

/**
 * GET /api/auth/agent-session
 * Validates the HTTP-only `session` JWT cookie so client layouts can hydrate verified user state.
 */
export async function GET() {
  const user = await getUserSession();
  if (!user) {
    const res = NextResponse.json({ authenticated: false }, { status: 401 });
    res.cookies.delete("session");
    return res;
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: user.userId,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      companySlug: user.companySlug,
    },
  });
}

/**
 * POST /api/auth/agent-session
 * Strictly authenticates staff credentials against PostgreSQL (zero preset or offline bypasses).
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password } = body as {
      email?: string;
      password?: string;
    };

    if (!email || !email.trim() || !password) {
      return NextResponse.json(
        { success: false, error: "Work email and password are required." },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase().trim();
    const ipAddress = await getActionClientIp();
    const rate = await checkLoginRateLimit({
      scope: "company_login",
      identifier: normalizedEmail,
      ipAddress,
      maxAttempts: 5,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many login attempts. Please wait 10 minutes and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds || 600) },
        }
      );
    }

    const dbUser = await db.user.findUnique({
      where: { email: normalizedEmail },
      include: { company: { select: { id: true, slug: true, status: true } } },
    });

    if (!dbUser || !dbUser.password) {
      return NextResponse.json(
        { success: false, error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const passwordMatches = await comparePassword(password, dbUser.password);
    if (!passwordMatches) {
      return NextResponse.json(
        { success: false, error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!dbUser.isActive) {
      return NextResponse.json(
        {
          success: false,
          code: "USER_DEACTIVATED",
          error: "Your account has been deactivated. Contact your workspace administrator.",
        },
        { status: 403 }
      );
    }

    if (dbUser.company?.status !== "Active") {
      return NextResponse.json(
        {
          success: false,
          code: "COMPANY_SUSPENDED",
          error: "This organization workspace is suspended or inactive.",
        },
        { status: 403 }
      );
    }

    const token = await signJWT(
      {
        userId: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role: dbUser.role,
        companyId: dbUser.companyId,
        companySlug: dbUser.company.slug,
      },
      COMPANY_SESSION_JWT_EXP
    );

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
      user: {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role: dbUser.role,
        companyId: dbUser.companyId,
        companySlug: dbUser.company.slug,
      },
    });
  } catch (error: unknown) {
    console.error("[Agent Session Auth Error]:", error);
    return NextResponse.json(
      { success: false, error: "Authentication service unavailable." },
      { status: 500 }
    );
  }
}
