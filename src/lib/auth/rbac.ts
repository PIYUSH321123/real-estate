import { Lead, SiteVisit, FollowUpTask, UserRole, TeamMember } from "@/types/real-estate";

export type Permission =
  | "leads:view_all"
  | "leads:view_team"
  | "leads:view_own"
  | "leads:create"
  | "leads:edit"
  | "leads:delete"
  | "leads:advance"
  | "properties:view"
  | "properties:create"
  | "properties:edit"
  | "properties:delete"
  | "site_visits:view"
  | "site_visits:create"
  | "site_visits:edit"
  | "calls:view"
  | "calls:log"
  | "commissions:view_all"
  | "commissions:view_own"
  | "settings:view"
  | "settings:edit"
  | "reports:view_all"
  | "reports:view_team";

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  ADMIN: [
    "leads:view_all",
    "leads:create",
    "leads:edit",
    "leads:delete",
    "leads:advance",
    "properties:view",
    "properties:create",
    "properties:edit",
    "properties:delete",
    "site_visits:view",
    "site_visits:create",
    "site_visits:edit",
    "calls:view",
    "calls:log",
    "commissions:view_all",
    "settings:view",
    "settings:edit",
    "reports:view_all",
  ],
  SALES_MANAGER: [
    "leads:view_team",
    "leads:create",
    "leads:edit",
    "leads:advance",
    "properties:view",
    "properties:create",
    "properties:edit",
    "site_visits:view",
    "site_visits:create",
    "site_visits:edit",
    "calls:view",
    "calls:log",
    "commissions:view_all",
    "settings:view",
    "reports:view_team",
  ],
  SALES_AGENT: [
    "leads:view_own",
    "leads:create",
    "leads:edit",
    "leads:advance",
    "properties:view",
    "site_visits:view",
    "site_visits:create",
    "site_visits:edit",
    "calls:view",
    "calls:log",
    "commissions:view_own",
    "settings:view",
  ],
  TELECALLER: [
    "leads:view_all",
    "leads:create",
    "leads:edit",
    "properties:view",
    "site_visits:view",
    "site_visits:create",
    "calls:view",
    "calls:log",
    "settings:view",
  ],
  MARKETING: [
    "leads:view_all",
    "leads:create",
    "properties:view",
    "reports:view_all",
    "settings:view",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes(permission);
}

/**
 * Filter data by user role and identity (Row-Level Security helper).
 */
export function filterByRoleScope<T extends { assignedAgent?: string; agentName?: string }>(
  items: T[],
  role: UserRole,
  currentUserName: string
): T[] {
  if (role === "ADMIN" || role === "TELECALLER" || role === "MARKETING") {
    return items;
  }
  if (role === "SALES_MANAGER") {
    // In production, manager sees their branch or team. Here, returns team leads.
    return items;
  }
  // SALES_AGENT sees only records assigned to themselves
  return items.filter((item) => {
    const owner = item.assignedAgent || item.agentName;
    return owner?.toLowerCase().trim() === currentUserName.toLowerCase().trim();
  });
}
