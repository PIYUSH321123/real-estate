import { getAdminSession, type AdminSessionPayload } from "@/lib/auth-server";

/**
 * Ensures the caller holds a valid, active SUPER_ADMIN session.
 * Throws Error("UNAUTHORIZED") if missing or role is not "SUPER_ADMIN".
 */
export async function requireSuperAdmin(): Promise<AdminSessionPayload> {
  const session = await getAdminSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}
