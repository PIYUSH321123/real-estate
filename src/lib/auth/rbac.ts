import { CANONICAL_USER_ROLES, UserRole } from "@/types/real-estate";

export const CANONICAL_ROLES = CANONICAL_USER_ROLES;

export function isCanonicalRole(role: unknown): role is UserRole {
  return typeof role === "string" && (CANONICAL_ROLES as readonly string[]).includes(role);
}

export type Permission =
  // 1. Leads
  | "leads:view_all"
  | "leads:view_team"
  | "leads:view_own"
  | "leads:view_unassigned"
  | "leads:create"
  | "leads:edit"
  | "leads:delete"
  | "leads:reassign"
  | "leads:export"
  // 2. Phone Numbers
  | "phone:view_full"
  | "phone:view_masked_only"
  // 3. Properties
  | "properties:view_all"
  | "properties:view_shared_only"
  | "properties:create"
  | "properties:edit"
  | "properties:delete"
  // 4. Site Visits
  | "site_visits:view_all"
  | "site_visits:view_team"
  | "site_visits:view_own"
  | "site_visits:book"
  | "site_visits:edit"
  | "site_visits:delete"
  // 5. Deals
  | "deals:view_all"
  | "deals:view_team"
  | "deals:view_own"
  | "deals:create"
  | "deals:edit"
  | "deals:delete"
  | "deals:approve"
  // 6. Commission
  | "commission:view_all"
  | "commission:view_team"
  | "commission:view_own"
  | "commission:edit"
  | "commissions:manage"
  // 7. Campaigns
  | "campaigns:view"
  | "campaigns:manage"
  // 8. AI Call Scripts & AI Calls
  | "ai_scripts:view"
  | "ai_scripts:draft"
  | "ai_scripts:publish"
  | "ai_calls:evaluate"
  // 9. Automations & Tasks
  | "automations:view"
  | "automations:manage_all"
  | "automations:manage_team"
  | "tasks:view_all"
  | "tasks:view_own"
  | "tasks:create"
  // 10. Compliance
  | "compliance:view"
  | "compliance:manage"
  // 11. Reports
  | "reports:view_all"
  | "reports:view_team"
  | "reports:view_own"
  | "reports:view_marketing"
  | "team_reports:view"
  | "team_reports:manage"
  // 12. Users & Roles
  | "users:view_all"
  | "users:view_team"
  | "users:manage"
  // 13. Billing & Backup & Notifications
  | "billing:manage"
  | "data_backup:export"
  | "data_backup:import"
  | "notifications:view";

const ADMIN_PERMISSIONS: Permission[] = [
  "leads:view_all",
  "leads:create",
  "leads:edit",
  "leads:delete",
  "leads:reassign",
  "leads:export",
  "phone:view_full",
  "properties:view_all",
  "properties:create",
  "properties:edit",
  "properties:delete",
  "site_visits:view_all",
  "site_visits:book",
  "site_visits:edit",
  "site_visits:delete",
  "deals:view_all",
  "deals:create",
  "deals:edit",
  "deals:delete",
  "deals:approve",
  "commission:view_all",
  "commission:edit",
  "commissions:manage",
  "campaigns:view",
  "campaigns:manage",
  "ai_scripts:view",
  "ai_scripts:publish",
  "ai_calls:evaluate",
  "automations:view",
  "automations:manage_all",
  "tasks:view_all",
  "tasks:create",
  "compliance:view",
  "compliance:manage",
  "reports:view_all",
  "team_reports:view",
  "team_reports:manage",
  "users:view_all",
  "users:manage",
  "billing:manage",
  "data_backup:export",
  "data_backup:import",
  "notifications:view",
];

const AGENT_PERMISSIONS: Permission[] = [
  "leads:view_own",
  "leads:create",
  "leads:edit",
  "phone:view_masked_only",
  "properties:view_all",
  "properties:create",
  "properties:edit",
  "site_visits:view_own",
  "site_visits:book",
  "site_visits:edit",
  "deals:view_own",
  "deals:create",
  "deals:edit",
  "commission:view_own",
  "tasks:view_own",
  "tasks:create",
  "reports:view_own",
  "team_reports:view",
  "notifications:view",
];

/**
 * PropPilot Canonical Role -> Permission Map (Least Privilege)
 */
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  ADMIN: ADMIN_PERMISSIONS,

  SALES_MANAGER: [
    "leads:view_team",
    "leads:create",
    "leads:edit",
    "leads:reassign",
    "phone:view_full",
    "properties:view_all",
    "properties:create",
    "properties:edit",
    "site_visits:view_team",
    "site_visits:book",
    "site_visits:edit",
    "deals:view_team",
    "deals:create",
    "deals:edit",
    "deals:approve",
    "commission:view_team",
    "campaigns:view",
    "ai_scripts:view",
    "ai_calls:evaluate",
    "automations:view",
    "automations:manage_team",
    "tasks:view_all",
    "tasks:create",
    "compliance:view",
    "reports:view_team",
    "team_reports:view",
    "team_reports:manage",
    "users:view_team",
    "notifications:view",
  ],

  SALES_AGENT: AGENT_PERMISSIONS,

  TELECALLER: [
    "leads:view_own",
    "leads:view_unassigned",
    "leads:create",
    "leads:edit",
    "phone:view_masked_only",
    "properties:view_all",
    "site_visits:book",
    "commission:view_own",
    "ai_scripts:view",
    "ai_calls:evaluate",
    "tasks:view_own",
    "tasks:create",
    "reports:view_own",
    "notifications:view",
  ],

  MARKETING: [
    "leads:view_all",
    "leads:create",
    "phone:view_masked_only",
    "properties:view_all",
    "campaigns:view",
    "campaigns:manage",
    "ai_scripts:view",
    "ai_scripts:draft",
    "ai_calls:evaluate",
    "automations:view",
    "compliance:view",
    "reports:view_marketing",
    "notifications:view",
  ],

  CHANNEL_PARTNER: [
    "leads:view_own",
    "leads:create",
    "phone:view_masked_only",
    "properties:view_shared_only",
    "site_visits:view_own",
    "deals:view_own",
    "notifications:view",
  ],
};

export function hasPermission(role: UserRole | string, permission: Permission): boolean {
  if (!isCanonicalRole(role)) {
    return false;
  }
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes(permission);
}

/**
 * PropPilot Phone Masking Engine:
 * Example: "+91 98901 45210" -> "+91 98XXX XX210"
 */
export function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return "";
  const cleaned = phone.trim();
  if (cleaned.length <= 6) return "******";

  if (cleaned.startsWith("+91")) {
    const digits = cleaned.slice(3).replace(/\D/g, "");
    if (digits.length === 10) {
      return `+91 ${digits.slice(0, 2)}XXX XX${digits.slice(-3)}`;
    }
  }

  const visibleStart = cleaned.slice(0, Math.min(4, cleaned.length));
  const visibleEnd = cleaned.slice(-3);
  return `${visibleStart}*****${visibleEnd}`;
}

/**
 * Evaluates whether phone numbers must be masked for the given role.
 */
export function shouldMaskPhone(role: UserRole | string, isOwnLead: boolean = false): boolean {
  if (!isCanonicalRole(role)) {
    return true;
  }
  if (hasPermission(role, "phone:view_full")) {
    return false;
  }
  if (role === "SALES_AGENT" || role === "TELECALLER") {
    return !isOwnLead;
  }
  return true;
}

/**
 * Lead export eligibility (Owner / Company Admin only).
 */
export function canExportLeads(role: UserRole): boolean {
  return hasPermission(role, "data_backup:export");
}

/**
 * Filter data by user role and identity (Row-Level Security helper).
 */
export function filterByRoleScope<T extends { assignedAgent?: string; agentName?: string }>(
  items: T[],
  role: UserRole | string,
  currentUserName: string
): T[] {
  if (!isCanonicalRole(role)) {
    return [];
  }
  if (role === "ADMIN" || role === "SALES_MANAGER") {
    return items;
  }
  if (role === "TELECALLER") {
    return items.filter((item) => {
      const owner = (item.assignedAgent || item.agentName || "").toLowerCase().trim();
      const user = currentUserName.toLowerCase().trim();
      return owner === user || !owner || owner.includes("unassigned");
    });
  }
  if (role === "MARKETING") {
    return items;
  }
  return items.filter((item) => {
    const owner = item.assignedAgent || item.agentName;
    return owner?.toLowerCase().trim() === currentUserName.toLowerCase().trim();
  });
}

/**
 * Filter properties by role (Channel Partner sees only shared listings).
 */
export function filterPropertiesByRole<T extends { isShared?: boolean }>(
  properties: T[],
  role: UserRole
): T[] {
  if (role === "CHANNEL_PARTNER") {
    return properties.filter((p) => p.isShared === true);
  }
  return properties;
}

/**
 * Module access determination for sidebar navigation.
 */
export function canAccessSidebarModule(role: UserRole | string, moduleId: string): boolean {
  if (!isCanonicalRole(role)) {
    return false;
  }
  const isAdmin = role === "ADMIN";
  switch (moduleId) {
    case "compliance":
      return isAdmin || role === "SALES_MANAGER" || role === "MARKETING";
    case "billing":
    case "data-backup":
      return isAdmin;
    case "ai-voice":
      return isAdmin || role === "SALES_MANAGER" || role === "TELECALLER" || role === "MARKETING";
    case "campaigns":
    case "marketing":
    case "lead-sources":
      return isAdmin || role === "SALES_MANAGER" || role === "MARKETING";
    case "site-visits":
      return role !== "MARKETING";
    case "calls":
      return role !== "MARKETING" && role !== "CHANNEL_PARTNER";
    case "whatsapp":
      return role !== "CHANNEL_PARTNER";
    case "loan-emi":
    case "commissions":
      return role !== "CHANNEL_PARTNER";
    case "co-broking":
      return true;
    case "team-reports":
    case "activity-management":
      return isAdmin || role === "SALES_MANAGER";
    default:
      return true;
  }
}
