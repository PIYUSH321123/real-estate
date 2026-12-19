import { z } from "zod";
import db from "@/lib/db";
import { comparePassword, hashPassword, signJWT } from "@/lib/auth-server";
import {
  ADMIN_SESSION_JWT_EXP,
  COMPANY_SESSION_JWT_EXP,
  PATIENT_SESSION_JWT_EXP,
} from "@/lib/auth/session-config";

export interface SuperAdminAuthResult {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  token: string;
}

export interface CompanyStaffAuthResult {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    companyId: string;
    companySlug: string;
  };
  token: string;
}

export interface PatientAuthResult {
  patient: {
    id: string;
    name: string;
    email: string | null;
    mobile: string;
    companyId: string;
    companySlug: string;
  };
  token: string;
}

/**
 * Authenticates a Super Administrator strictly against PostgreSQL platform users.
 */
export async function authenticateSuperAdmin(input: {
  email: string;
  password: string;
}): Promise<SuperAdminAuthResult> {
  const { email, password } = input;
  const normalizedEmail = email.toLowerCase().trim();

  const platformUser = await db.platformUser.findUnique({
    where: { email: normalizedEmail },
    include: { role: true },
  });

  if (!platformUser) {
    throw new Error("Invalid email or password");
  }

  if (!platformUser.isActive) {
    throw new Error("Account is deactivated");
  }

  if (platformUser.role?.name !== "SUPER_ADMIN") {
    throw new Error("Unauthorized access: admin privileges required");
  }

  const passwordMatch = await comparePassword(password, platformUser.password);
  if (!passwordMatch) {
    throw new Error("Invalid email or password");
  }

  const token = await signJWT(
    {
      userId: platformUser.id,
      email: platformUser.email,
      role: "SUPER_ADMIN",
    },
    ADMIN_SESSION_JWT_EXP
  );

  return {
    user: {
      id: platformUser.id,
      name: platformUser.name,
      email: platformUser.email,
      role: "SUPER_ADMIN",
    },
    token,
  };
}

export const PLATFORM_MODULES = [
  "COMPANIES",
  "PROJECTS",
  "USERS",
  "STAFF",
  "PATIENTS",
  "APPOINTMENTS",
  "BILLING",
  "MARKETING",
  "LEAD_MANAGEMENT",
  "ACTIVITY_MANAGEMENT",
  "INTEGRATIONS",
  "ANALYTICS",
  "SETTINGS",
  "SYSTEM",
] as const;

export const PLATFORM_ACTIONS = ["CREATE", "READ", "UPDATE", "DELETE", "MANAGE", "ALL"] as const;

/**
 * Ensures the SUPER_ADMIN PlatformRole exists and has permissions to access all platform features.
 */
export async function ensureSuperAdminRoleWithPermissions() {
  // 1. Ensure SUPER_ADMIN role exists
  let superAdminRole = await db.platformRole.findFirst({
    where: { name: "SUPER_ADMIN" },
  });

  if (!superAdminRole) {
    superAdminRole = await db.platformRole.create({
      data: {
        name: "SUPER_ADMIN",
        description: "Super Administrator with unrestricted access to all platform features",
      },
    });
  }

  // 2. Define all feature permissions across all modules and actions
  const permissionDefinitions: Array<{ module: string; action: string }> = [];
  for (const mod of PLATFORM_MODULES) {
    for (const act of PLATFORM_ACTIONS) {
      permissionDefinitions.push({ module: mod, action: act });
    }
  }

  // 3. Ensure all PlatformPermission records exist in DB
  const existingPermissions = await db.platformPermission.findMany();
  const existingMap = new Set(existingPermissions.map((p) => `${p.module}:${p.action}`));

  const permissionsToCreate = permissionDefinitions.filter(
    (p) => !existingMap.has(`${p.module}:${p.action}`)
  );

  if (permissionsToCreate.length > 0) {
    await db.platformPermission.createMany({
      data: permissionsToCreate,
      skipDuplicates: true,
    });
  }

  // 4. Fetch all permission records
  const allPermissions = await db.platformPermission.findMany();

  // 5. Link all permissions to the SUPER_ADMIN role
  const existingRolePerms = await db.platformRolePermission.findMany({
    where: { roleId: superAdminRole.id },
  });
  const assignedPermIds = new Set(existingRolePerms.map((rp) => rp.permissionId));

  const rolePermissionsToCreate = allPermissions
    .filter((p) => !assignedPermIds.has(p.id))
    .map((p) => ({
      roleId: superAdminRole!.id,
      permissionId: p.id,
    }));

  if (rolePermissionsToCreate.length > 0) {
    await db.platformRolePermission.createMany({
      data: rolePermissionsToCreate,
      skipDuplicates: true,
    });
  }

  return superAdminRole;
}

/**
 * Registers a new Super Admin platform user and provisions full platform permissions.
 */
export async function registerSuperAdmin(input: {
  name: string;
  email: string;
  password: string;
}) {
  const { name, email, password } = input;
  const normalizedEmail = email.toLowerCase().trim();

  const existingUser = await db.platformUser.findUnique({
    where: { email: normalizedEmail },
  });

  if (existingUser) {
    throw new Error("A user with this email already exists.");
  }

  // Ensure SUPER_ADMIN role exists and has permissions to all features
  const superAdminRole = await ensureSuperAdminRoleWithPermissions();

  const hashedPassword = await hashPassword(password);

  const newUser = await db.platformUser.create({
    data: {
      name,
      email: normalizedEmail,
      password: hashedPassword,
      roleId: superAdminRole.id,
      isActive: true,
    },
  });

  return {
    id: newUser.id,
    name: newUser.name,
    email: newUser.email,
  };
}

/**
 * Authenticates a Company Admin or Staff user for a specific company tenant.
 */
export async function authenticateCompanyStaff(input: {
  email: string;
  password: string;
  companySlug: string;
}): Promise<CompanyStaffAuthResult> {
  const { email, password, companySlug } = input;
  const normalizedSlug = companySlug.toLowerCase().trim();
  const normalizedEmail = email.toLowerCase().trim();

  const company = await db.company.findUnique({
    where: { slug: normalizedSlug },
  });

  if (!company) {
    throw new Error("Clinic not found");
  }

  const user = await db.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user || user.companyId !== company.id) {
    throw new Error("Invalid email or password");
  }

  const passwordMatch = await comparePassword(password, user.password);
  if (!passwordMatch) {
    throw new Error("Invalid email or password");
  }

  if (!user.isActive) {
    const err = new Error(
      "Your account has been deactivated. Contact your workspace administrator."
    ) as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 403;
    err.code = "USER_DEACTIVATED";
    throw err;
  }

  if (company.status !== "Active") {
    const err = new Error("This organization workspace is suspended or inactive.") as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 403;
    err.code = "COMPANY_SUSPENDED";
    throw err;
  }

  const token = await signJWT(
    {
      userId: user.id,
      email: user.email,
      role: user.role,
      companyId: company.id,
      companySlug: company.slug,
    },
    COMPANY_SESSION_JWT_EXP
  );

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: company.id,
      companySlug: company.slug,
    },
    token,
  };
}

/**
 * Authenticates a Patient by email or mobile for a specific company tenant.
 */
export async function authenticatePatient(input: {
  emailOrMobile: string;
  password: string;
  companySlug: string;
}): Promise<PatientAuthResult> {
  const { emailOrMobile, password, companySlug } = input;
  const normalizedSlug = companySlug.toLowerCase().trim();
  const normalizedInput = emailOrMobile.trim();

  const company = await db.company.findUnique({
    where: { slug: normalizedSlug },
  });

  if (!company) {
    throw new Error("Clinic not found");
  }

  if (company.status !== "Active") {
    const err = new Error("This organization workspace is suspended or inactive.") as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 403;
    err.code = "COMPANY_SUSPENDED";
    throw err;
  }

  const patient = await db.patient.findFirst({
    where: {
      companyId: company.id,
      OR: [
        { email: normalizedInput.toLowerCase() },
        { mobile: normalizedInput },
      ],
    },
  });

  if (!patient) {
    throw new Error("Invalid email/mobile or password");
  }

  // Only bcrypt hashes are accepted; legacy plaintext passwords are rejected (forced password reset required).
  const isBcryptHash =
    patient.password.startsWith("$2a$") ||
    patient.password.startsWith("$2b$") ||
    patient.password.startsWith("$2y$");
  const passwordMatch = isBcryptHash
    ? await comparePassword(password, patient.password)
    : false;

  if (!passwordMatch) {
    throw new Error("Invalid email/mobile or password");
  }

  const token = await signJWT(
    {
      patientId: patient.id,
      name: patient.name,
      email: patient.email,
      mobile: patient.mobile,
      companyId: company.id,
      companySlug: company.slug,
      role: "PATIENT",
    },
    PATIENT_SESSION_JWT_EXP
  );

  return {
    patient: {
      id: patient.id,
      name: patient.name,
      email: patient.email,
      mobile: patient.mobile,
      companyId: company.id,
      companySlug: company.slug,
    },
    token,
  };
}

import { CANONICAL_ROLES } from "@/lib/auth/rbac";

const CanonicalRoleInputSchema = z.enum(CANONICAL_ROLES);

/**
 * Reassigns a user's role with multi-tenant boundary checks.
 */
export async function assignStaffRole(input: {
  targetUserId: string;
  newRole: (typeof CANONICAL_ROLES)[number];
  actorAdminSession: { role: string } | null;
  actorUserSession: { role: string; companyId: string } | null;
}) {
  const { targetUserId, newRole, actorAdminSession, actorUserSession } = input;
  const parsedRole = CanonicalRoleInputSchema.safeParse(newRole);
  if (!parsedRole.success) {
    throw new Error("Invalid role: must be one of the 6 canonical CRM roles");
  }

  let authorized = false;
  let actingCompanyId: string | null = null;

  if (actorAdminSession && actorAdminSession.role === "SUPER_ADMIN") {
    authorized = true;
  } else if (actorUserSession && actorUserSession.role === "ADMIN") {
    authorized = true;
    actingCompanyId = actorUserSession.companyId;
  }

  if (!authorized) {
    throw new Error("Unauthorized: Administrator privileges required");
  }

  const targetUser = await db.user.findUnique({
    where: { id: targetUserId },
  });

  if (!targetUser) {
    throw new Error("Target user not found");
  }

  if (actingCompanyId && targetUser.companyId !== actingCompanyId) {
    throw new Error("Forbidden: Cannot assign role to a user of a different company");
  }

  const updatedUser = await db.user.update({
    where: { id: targetUserId },
    data: { role: parsedRole.data },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      companyId: true,
    },
  });

  return updatedUser;
}
