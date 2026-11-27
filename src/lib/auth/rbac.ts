import { Lead, SiteVisit, FollowUpTask, UserRole, TeamMember, Property, Deal } from "@/types/real-estate";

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
  // 7. Campaigns
  | "campaigns:view"
  | "campaigns:manage"
  // 8. AI Call Scripts
  | "ai_scripts:view"
  | "ai_scripts:draft"
  | "ai_scripts:publish"
  // 9. Automations
  | "automations:view"
  | "automations:manage_all"
  | "automations:manage_team"
  // 10. Compliance
  | "compliance:view"
  | "compliance:manage"
  // 11. Reports
  | "reports:view_all"
  | "reports:view_team"
  | "reports:view_own"
  | "reports:view_marketing"
  // 12. Users & Roles
  | "users:view_all"
  | "users:view_team"
  | "users:manage"
  // 13. Billing
  | "billing:manage";

/**
 * PropPilot Canonical Role -> Permission Map (Page 6 Specification)
 */
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  ADMIN: [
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
    "campaigns:view",
    "campaigns:manage",
    "ai_scripts:view",
    "ai_scripts:publish",
    "automations:view",
    "automations:manage_all",
    "compliance:view",
    "compliance:manage",
    "reports:view_all",
    "users:view_all",
    "users:manage",
    "billing:manage",
  ],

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
    "automations:view",
    "automations:manage_team",
    "compliance:view",
    "reports:view_team",
    "users:view_team",
  ],

  SALES_AGENT: [
    "leads:view_own",
    "leads:create",
    "leads:edit",
    "phone:view_full",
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
    "reports:view_own",
  ],

  TELECALLER: [
    "leads:view_own",
    "leads:view_unassigned",
    "leads:create",
    "leads:edit",
    "phone:view_full",
    "properties:view_all",
    "site_visits:book",
    "commission:view_own",
    "ai_scripts:view",
    "reports:view_own",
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
    "automations:view",
    "compliance:view",
    "reports:view_marketing",
  ],

  CHANNEL_PARTNER: [
    "leads:view_own",
    "leads:create",
    "phone:view_masked_only",
    "properties:view_shared_only",
    "site_visits:view_own",
    "deals:view_own",
    "commission:view_own",
    "reports:view_own",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes(permission);
}

/**
 * PropPilot Phone Masking Engine (Page 6 Rule 2):
 * Mask phone numbers for Marketing and Channel Partners at API layer.
 * Example: "+91 98901 45210" -> "+91 98XXX XX210"
 */
export function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return "";
  const cleaned = phone.trim();
  if (cleaned.length <= 6) return "******";

  // E.164 +919890145210 format
  if (cleaned.startsWith("+91")) {
    const digits = cleaned.slice(3).replace(/\D/g, "");
    if (digits.length === 10) {
      return `+91 ${digits.slice(0, 2)}XXX XX${digits.slice(-3)}`;
    }
  }

  // General format: Keep first 2 and last 3 digits
  const visibleStart = cleaned.slice(0, Math.min(4, cleaned.length));
  const visibleEnd = cleaned.slice(-3);
  return `${visibleStart}*****${visibleEnd}`;
}

/**
 * Evaluates whether phone numbers must be masked for the given role.
 * Owner and Manager: always full.
 * Agent & Telecaller: full for own assigned records, masked for others.
 * Marketing & Channel Partner: strictly masked across the board.
 */
export function shouldMaskPhone(role: UserRole, isOwnLead: boolean = false): boolean {
  if (role === "ADMIN" || role === "SALES_MANAGER") {
    return false;
  }
  if (role === "SALES_AGENT" || role === "TELECALLER") {
    return !isOwnLead;
  }
  // Marketing and Channel Partner: always masked (Page 6 Rule 2)
  return true;
}

/**
 * Lead export eligibility (Page 6 Rule: Owner only, with OTP).
 */
export function canExportLeads(role: UserRole): boolean {
  return role === "ADMIN";
}

/**
 * Filter data by user role and identity (Row-Level Security helper).
 */
export function filterByRoleScope<T extends { assignedAgent?: string; agentName?: string }>(
  items: T[],
  role: UserRole,
  currentUserName: string
): T[] {
  if (role === "ADMIN") {
    return items;
  }
  if (role === "SALES_MANAGER") {
    // Sales Manager sees team leads
    return items;
  }
  if (role === "TELECALLER") {
    // Pre-sales sees own leads + unassigned leads
    return items.filter((item) => {
      const owner = (item.assignedAgent || item.agentName || "").toLowerCase().trim();
      const user = currentUserName.toLowerCase().trim();
      return owner === user || !owner || owner.includes("unassigned");
    });
  }
  if (role === "MARKETING") {
    // Marketing sees all leads (for audience selection)
    return items;
  }
  // SALES_AGENT and CHANNEL_PARTNER see only records assigned to themselves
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
 * Module access determination for sidebar navigation (Page 6 Role Matrix).
 */
export function canAccessSidebarModule(role: UserRole, moduleId: string): boolean {
  switch (moduleId) {
    case "compliance":
      return role === "ADMIN" || role === "SALES_MANAGER" || role === "MARKETING";
    case "billing":
    case "data-backup":
      return role === "ADMIN";
    case "ai-voice":
      return role === "ADMIN" || role === "SALES_MANAGER" || role === "TELECALLER" || role === "MARKETING";
    case "campaigns":
    case "marketing":
    case "lead-sources":
      return role === "ADMIN" || role === "SALES_MANAGER" || role === "MARKETING";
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
      return role === "ADMIN" || role === "SALES_MANAGER";
    default:
      return true;
  }
}
