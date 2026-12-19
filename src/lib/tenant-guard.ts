import { NextResponse } from "next/server";
import db from "@/lib/db";
import type { CrmSessionContext } from "@/lib/crm-db";
import { hasPermission, type Permission } from "@/lib/auth/rbac";
import { AuthError } from "@/lib/auth/guards";

export class NotFoundError extends Error {
  statusCode = 404 as const;
  constructor(message = "Resource not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

export class ForbiddenError extends Error {
  statusCode = 403 as const;
  code?: string;
  constructor(message = "Forbidden", code?: string) {
    super(message);
    this.name = "ForbiddenError";
    this.code = code;
  }
}

/**
 * Verifies a Lead exists inside `companyId`.
 * Throws 404 NotFoundError (never 403) so cross-tenant ID existence never leaks.
 */
export async function assertLeadInCompany(leadId: string, companyId: string) {
  if (!leadId || !companyId) {
    throw new NotFoundError("Lead not found");
  }
  const lead = await db.lead.findFirst({
    where: { id: leadId, companyId },
  });
  if (!lead) {
    throw new NotFoundError("Lead not found");
  }
  return lead;
}

/**
 * Verifies a Property exists inside `companyId`.
 * Throws 404 NotFoundError if missing.
 */
export async function assertPropertyInCompany(propertyId: string, companyId: string) {
  if (!propertyId || !companyId) {
    throw new NotFoundError("Property not found");
  }
  const property = await db.property.findFirst({
    where: { id: propertyId, companyId },
  });
  if (!property) {
    throw new NotFoundError("Property not found");
  }
  return property;
}

/**
 * Verifies a User exists inside `companyId`.
 * Throws 404 NotFoundError if missing.
 */
export async function assertUserInCompany(
  userId: string,
  companyId: string,
  options?: { allowInactive?: boolean }
) {
  if (!userId || !companyId) {
    throw new NotFoundError("User not found");
  }
  const user = await db.user.findFirst({
    where: { id: userId, companyId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      companyId: true,
      company: { select: { id: true, status: true } },
    },
  });
  if (!user || user.company.status !== "Active") {
    throw new NotFoundError("User not found");
  }
  if (!options?.allowInactive && !user.isActive) {
    throw new NotFoundError("Target user is deactivated or unavailable");
  }
  return user;
}

/**
 * Verifies a Deal exists inside `companyId`.
 * Throws 404 NotFoundError if missing.
 */
export async function assertDealInCompany(dealId: string, companyId: string) {
  if (!dealId || !companyId) {
    throw new NotFoundError("Deal not found");
  }
  const deal = await db.deal.findFirst({
    where: { id: dealId, companyId },
  });
  if (!deal) {
    throw new NotFoundError("Deal not found");
  }
  return deal;
}

/**
 * Enforces that the session role possesses `key`, throwing ForbiddenError (403) otherwise.
 */
export function requirePermission(ctx: CrmSessionContext, key: Permission): void {
  if (!hasPermission(ctx.userRole, key)) {
    throw new ForbiddenError("Forbidden: insufficient permissions");
  }
}

/**
 * Enforces that the session role possesses at least one of `keys`.
 */
export function requireAnyPermission(ctx: CrmSessionContext, keys: Permission[]): void {
  const allowed = keys.some((k) => hasPermission(ctx.userRole, k));
  if (!allowed) {
    throw new ForbiddenError("Forbidden: insufficient permissions");
  }
}

/**
 * Scopes a Prisma `where` object to `ctx.companyId` and, for roles without
 * view-all/view-team permission, restricts to records owned/assigned to `ctx`.
 */
export function scopeByOwnership<T extends Record<string, unknown>>(
  ctx: CrmSessionContext,
  baseWhere: T,
  options?: {
    viewAllPermissions?: Permission[];
    ownerIdField?: string;
    ownerNameField?: string;
  }
): T & { companyId: string } {
  const viewAllPerms = options?.viewAllPermissions || ["leads:view_all", "leads:view_team"];
  const canViewAll = viewAllPerms.some((p) => hasPermission(ctx.userRole, p));

  if (canViewAll) {
    return {
      ...baseWhere,
      companyId: ctx.companyId,
    };
  }

  const hasOwnOwnerId = Boolean(options && "ownerIdField" in options);
  const hasOwnOwnerName = Boolean(options && "ownerNameField" in options);
  const ownerIdField = hasOwnOwnerId ? options?.ownerIdField : "assignedTherapistId";
  const ownerNameField = hasOwnOwnerName ? options?.ownerNameField : "assignedAgentName";

  const ownershipClauses: Record<string, unknown>[] = [];
  if (ownerIdField) {
    ownershipClauses.push({ [ownerIdField]: ctx.userId });
  }
  if (ownerNameField) {
    ownershipClauses.push({ [ownerNameField]: { equals: ctx.userName, mode: "insensitive" } });
  }

  const existingAnd = Array.isArray(baseWhere.AND)
    ? baseWhere.AND
    : baseWhere.AND
    ? [baseWhere.AND]
    : [];

  return {
    ...baseWhere,
    companyId: ctx.companyId,
    AND: [...existingAnd, { OR: ownershipClauses }],
  };
}

/**
 * Maps NotFoundError / ForbiddenError / AuthError to consistent JSON responses.
 */
export function handleTenantGuardError(error: unknown): NextResponse | null {
  if (error instanceof NotFoundError) {
    return NextResponse.json({ success: false, error: error.message }, { status: 404 });
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json(
      {
        success: false,
        error: error.message,
        ...(error.code ? { code: error.code } : {}),
      },
      { status: 403 }
    );
  }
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
  return null;
}
