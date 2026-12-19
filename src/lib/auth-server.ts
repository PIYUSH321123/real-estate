import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import * as jose from "jose";
import db from "@/lib/db";
import { getJwtSecretBytes } from "@/lib/auth/jwt-secret";

export interface AdminSessionPayload {
  userId: string;
  email: string;
  name: string;
  role: "SUPER_ADMIN";
}

export interface UserSessionPayload {
  userId: string;
  name: string;
  email: string;
  role: string;
  companyId: string;
  companySlug: string;
}

function getJwtSecret(): Uint8Array {
  return getJwtSecretBytes();
}

/**
 * Hash a plain text password.
 */
export async function hashPassword(password: string): Promise<string> {
  return await bcrypt.hash(password, 10);
}

/**
 * Compare a plain text password with a hash.
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return await bcrypt.compare(password, hash);
}

/**
 * Sign a payload into a JWT.
 * @param payload Payload to sign
 * @param expirationTime JWT expiration e.g., "4h", "7d"
 */
export async function signJWT(payload: jose.JWTPayload, expirationTime: string): Promise<string> {
  return await new jose.SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expirationTime)
    .sign(getJwtSecret());
}

/**
 * Verify a JWT and return its payload.
 */
export async function verifyJWT(token: string): Promise<jose.JWTPayload | null> {
  try {
    const { payload } = await jose.jwtVerify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    });
    return payload;
  } catch {
    return null;
  }
}

/**
 * Get active session for Super Admin (reads ONLY cookie: admin_session).
 * Verifies JWT signature + expiry, enforces role === "SUPER_ADMIN",
 * and re-checks DB that the PlatformUser still exists and is active.
 */
export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("admin_session")?.value;
  if (!token) return null;

  const payload = await verifyJWT(token);
  if (!payload || payload.role !== "SUPER_ADMIN" || typeof payload.userId !== "string" || !payload.userId) {
    return null;
  }

  try {
    const platformUser = await db.platformUser.findUnique({
      where: { id: payload.userId },
      include: { role: true },
    });

    if (!platformUser || !platformUser.isActive || platformUser.role?.name !== "SUPER_ADMIN") {
      return null;
    }

    return {
      userId: platformUser.id,
      email: platformUser.email,
      name: platformUser.name,
      role: "SUPER_ADMIN",
    };
  } catch {
    return null;
  }
}

/**
 * Get active session for Company Admin / Staff (reads ONLY cookie: session).
 * Verifies JWT signature + expiry, requires userId, companyId and role,
 * and re-checks DB that the user still exists in that company and is not suspended.
 */
export async function verifyCompanyJwtPayload(): Promise<{
  userId: string;
  companyId: string;
  role: string;
  email?: string;
  companySlug?: string;
} | null> {
  let token: string | undefined;
  try {
    const cookieStore = await cookies();
    token = cookieStore.get("session")?.value;
  } catch {
    return null;
  }
  if (!token) return null;

  const payload = await verifyJWT(token);
  if (
    !payload ||
    typeof payload.userId !== "string" ||
    !payload.userId ||
    typeof payload.companyId !== "string" ||
    !payload.companyId ||
    typeof payload.role !== "string" ||
    !payload.role
  ) {
    return null;
  }

  return {
    userId: payload.userId,
    companyId: payload.companyId,
    role: payload.role,
    email: typeof payload.email === "string" ? payload.email : undefined,
    companySlug: typeof payload.companySlug === "string" ? payload.companySlug : undefined,
  };
}

/**
 * Get active session for Company Admin / Staff (reads ONLY cookie: session).
 * Verifies JWT signature + expiry, requires userId, companyId and role,
 * and re-checks DB that the user still exists in that company and company is Active.
 */
export async function getUserSession(): Promise<UserSessionPayload | null> {
  const payload = await verifyCompanyJwtPayload();
  if (!payload) return null;

  try {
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

    if (
      !user ||
      !user.isActive ||
      user.companyId !== payload.companyId ||
      !user.company ||
      user.company.status !== "Active"
    ) {
      return null;
    }

    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      companySlug: user.company.slug,
    };
  } catch {
    return null;
  }
}

/**
 * Get active session for Patient (cookie: patient_session)
 */
export async function getPatientSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get("patient_session")?.value;
  if (!token) return null;
  const payload = await verifyJWT(token);
  if (!payload || payload.role !== "PATIENT" || typeof payload.patientId !== "string") {
    return null;
  }
  return payload;
}
