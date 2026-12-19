import { NextResponse } from "next/server";
import db from "@/lib/db";
import { verifyCompanyJwtPayload, type UserSessionPayload } from "@/lib/auth-server";

export class AuthError extends Error {
  statusCode: 401 | 403;
  code?: string;

  constructor(message: "UNAUTHORIZED" | "FORBIDDEN" | string, statusCode: 401 | 403, code?: string) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Requires an authenticated company user session (`session` cookie) for an Active workspace.
 * Throws AuthError(401) if no valid session exists, or AuthError(403, "COMPANY_SUSPENDED")
 * if the organization is suspended/inactive.
 */
export async function requireUser(): Promise<UserSessionPayload> {
  const payload = await verifyCompanyJwtPayload();
  if (!payload) {
    throw new AuthError("UNAUTHORIZED", 401);
  }

  const user = await db.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      companyId: true,
      company: {
        select: {
          id: true,
          slug: true,
          status: true,
        },
      },
    },
  });

  if (!user || user.companyId !== payload.companyId || !user.company) {
    throw new AuthError("UNAUTHORIZED", 401);
  }

  if (!user.isActive) {
    throw new AuthError(
      "Your account has been deactivated. Contact your workspace administrator.",
      403,
      "USER_DEACTIVATED"
    );
  }

  if (user.company.status !== "Active") {
    throw new AuthError(
      "This organization workspace is suspended or inactive.",
      403,
      "COMPANY_SUSPENDED"
    );
  }

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    companyId: user.companyId,
    companySlug: user.company.slug,
  };
}

/**
 * Requires an authenticated company user whose role is included in `roles`.
 * Throws AuthError(401) if unauthenticated, or AuthError(403) if wrong role / suspended company.
 */
export async function requireRole(...roles: string[]): Promise<UserSessionPayload> {
  const session = await requireUser();
  if (!roles.includes(session.role)) {
    throw new AuthError("FORBIDDEN", 403);
  }
  return session;
}

/**
 * Maps AuthError / UNAUTHORIZED / FORBIDDEN errors to JSON NextResponses.
 * Returns null if `error` is not an authentication/authorization error.
 */
export function handleAuthError(error: unknown): NextResponse | null {
  if (error instanceof AuthError) {
    return NextResponse.json(
      {
        success: false,
        error:
          error.code === "COMPANY_SUSPENDED"
            ? error.message
            : error.statusCode === 401
            ? "Unauthorized"
            : "Forbidden",
        ...(error.code ? { code: error.code } : {}),
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof Error) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    if (error.message === "FORBIDDEN") {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }
  }

  return null;
}
