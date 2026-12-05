import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import db from "@/lib/db";
import { comparePassword, getUserSession, signJWT } from "@/lib/auth-server";

function isHttpsRequest(req: NextRequest): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim() === "https";
  }
  return req.nextUrl.protocol === "https:";
}

/**
 * GET /api/auth/agent-session
 * Validates the HTTP-only `session` JWT cookie so client layouts can hydrate verified user state.
 */
export async function GET() {
  const payload = await getUserSession();
  if (!payload || !payload.userId) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: String(payload.userId),
      name: String(payload.name || payload.email || ""),
      email: String(payload.email || ""),
      role: String(payload.role || "SALES_AGENT"),
      companyId: payload.companyId ? String(payload.companyId) : undefined,
      companySlug: payload.companySlug ? String(payload.companySlug) : undefined,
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

    if (dbUser.company?.status === "Suspended") {
      return NextResponse.json(
        { success: false, error: "This organization workspace is suspended." },
        { status: 403 }
      );
    }

    const passwordMatches = await comparePassword(password, dbUser.password);
    if (!passwordMatches) {
      return NextResponse.json(
        { success: false, error: "Invalid email or password." },
        { status: 401 }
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
      "7d"
    );

    const cookieStore = await cookies();
    cookieStore.set("session", token, {
      httpOnly: true,
      secure: isHttpsRequest(req),
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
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
