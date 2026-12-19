import { z } from "zod";
import db from "@/lib/db";
import { hashPassword } from "@/lib/auth-server";
import { CANONICAL_ROLES } from "@/lib/auth/rbac";
import { UserRole } from "@/generated/prisma/index";

const CanonicalRoleSchema = z.enum(CANONICAL_ROLES);
const AdminCreatableRoleSchema = z.enum([
  "SALES_MANAGER",
  "SALES_AGENT",
  "TELECALLER",
  "MARKETING",
  "CHANNEL_PARTNER",
]);

export interface CreateStaffInput {
  name: string;
  email: string;
  password: string;
  role?: string;
  branchId?: string | null;
  address?: string | null;
}

const STAFF_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  deactivatedAt: true,
  branchId: true,
  address: true,
  createdAt: true,
} as const;

/**
 * Retrieves staff members belonging to a company by companyId (active only by default).
 */
export async function getStaffMembersByCompanyId(
  companyId: string,
  options?: { includeInactive?: boolean }
) {
  return await db.user.findMany({
    where: {
      companyId,
      ...(options?.includeInactive ? {} : { isActive: true }),
    },
    select: STAFF_SELECT,
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Retrieves all staff members belonging to a company by slug (SUPER_ADMIN use).
 */
export async function getStaffMembersByCompanySlug(companySlug: string) {
  const normalizedSlug = companySlug.toLowerCase().trim();
  const company = await db.company.findUnique({
    where: { slug: normalizedSlug },
    select: { id: true },
  });

  if (!company) {
    const error = new Error("Company not found.") as Error & { statusCode?: number };
    error.statusCode = 404;
    throw error;
  }

  return await getStaffMembersByCompanyId(company.id);
}

/**
 * Creates a new staff member within a verified companyId.
 * Enforces strict role creation allowlist using canonical RBAC roles:
 * - ADMIN may create non-admin canonical roles (SALES_MANAGER, SALES_AGENT, TELECALLER, MARKETING, CHANNEL_PARTNER)
 * - SUPER_ADMIN may create any of the 6 canonical roles (including ADMIN)
 * - Nobody may create SUPER_ADMIN or legacy/unknown roles through the API
 */
export async function createStaffMemberForCompany(
  companyId: string,
  input: CreateStaffInput,
  actorRole: "SUPER_ADMIN" | "ADMIN"
) {
  const { name, email, password, role, branchId, address } = input;

  if (!companyId || !name || !email || !password) {
    const error = new Error("Missing required fields (name, email, password).") as Error & {
      statusCode?: number;
    };
    error.statusCode = 400;
    throw error;
  }

  const normalizedEmail = email.toLowerCase().trim();

  const requestedRole = role || "SALES_AGENT";
  if (requestedRole === "SUPER_ADMIN") {
    const error = new Error("Forbidden: Cannot create SUPER_ADMIN through the API.") as Error & {
      statusCode?: number;
    };
    error.statusCode = 403;
    throw error;
  }

  let userRole: UserRole;
  if (actorRole === "SUPER_ADMIN") {
    const parsed = CanonicalRoleSchema.safeParse(requestedRole);
    if (!parsed.success) {
      const error = new Error("Forbidden: Invalid role requested.") as Error & {
        statusCode?: number;
      };
      error.statusCode = 403;
      throw error;
    }
    userRole = parsed.data as unknown as UserRole;
  } else {
    const parsed = AdminCreatableRoleSchema.safeParse(requestedRole);
    if (!parsed.success) {
      const error = new Error(
        "Forbidden: Admins can only create non-admin canonical CRM roles."
      ) as Error & {
        statusCode?: number;
      };
      error.statusCode = 403;
      throw error;
    }
    userRole = parsed.data as unknown as UserRole;
  }

  if (branchId) {
    const branch = await db.branch.findFirst({
      where: { id: branchId, companyId },
      select: { id: true },
    });
    if (!branch) {
      const error = new Error("Branch not found in this company.") as Error & {
        statusCode?: number;
      };
      error.statusCode = 400;
      throw error;
    }
  }

  const existingUser = await db.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  if (existingUser) {
    const error = new Error("A user with this email already exists.") as Error & {
      statusCode?: number;
    };
    error.statusCode = 400;
    throw error;
  }

  const hashedPassword = await hashPassword(password);

  return await db.user.create({
    data: {
      companyId,
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: userRole,
      branchId: branchId || null,
      address: address || null,
    },
    select: STAFF_SELECT,
  });
}
