import { NextRequest, NextResponse } from "next/server";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";
import { handleTenantGuardError } from "@/lib/tenant-guard";
import {
  filterByRoleScope,
  filterPropertiesByRole,
  hasPermission,
  maskPhoneNumber,
} from "@/lib/auth/rbac";
import { canViewFullPhoneForCompany } from "@/lib/auth/phone-mask-policy";
import { normalizePhone } from "@/lib/utils/phone-normalize";
import { UserRole } from "@/types/real-estate";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "50", 10) || 50;
    const limit = Math.min(100, Math.max(1, rawLimit));

    const role = ctx.userRole as UserRole;
    const data = await loadFullCrmBootstrap(ctx.companyId, {
      limit,
      includeActivityDetails: false,
    });
    const canViewFullPhone = await canViewFullPhoneForCompany(ctx.companyId, role);
    const isOwnLead = (agentName?: string | null) =>
      Boolean(
        agentName &&
          ctx.userName &&
          agentName.trim().toLowerCase() === ctx.userName.trim().toLowerCase()
      );

    const canViewLeads =
      hasPermission(role, "leads:view_all") ||
      hasPermission(role, "leads:view_team") ||
      hasPermission(role, "leads:view_own");

    const rawScopedLeads = canViewLeads
      ? filterByRoleScope(data.leads, role, ctx.userName)
      : [];

    const visibleLeadIds = new Set(rawScopedLeads.map((l) => l.id));
    const visibleLeadPhones = new Set(rawScopedLeads.map((l) => normalizePhone(l.mobile)));

    const scopedLeads = rawScopedLeads.map((lead) => ({
      ...lead,
      mobile: !canViewFullPhone ? maskPhoneNumber(lead.mobile) : lead.mobile,
    }));

    const scopedContacts = canViewLeads
      ? data.contacts
          .filter(
            (c) =>
              hasPermission(role, "leads:view_all") ||
              visibleLeadPhones.has(c.normalizedPhone)
          )
          .map((c) => ({
            ...c,
            phone: canViewFullPhone ? c.phone : maskPhoneNumber(c.phone),
            normalizedPhone: canViewFullPhone ? c.normalizedPhone : maskPhoneNumber(c.phone),
          }))
      : [];

    const canViewProperties =
      hasPermission(role, "properties:view_all") ||
      hasPermission(role, "properties:view_shared_only");
    const scopedProperties = canViewProperties ? filterPropertiesByRole(data.properties, role) : [];

    const canViewVisits =
      hasPermission(role, "site_visits:view_all") ||
      hasPermission(role, "site_visits:view_team") ||
      hasPermission(role, "site_visits:view_own");
    const scopedSiteVisits = canViewVisits
      ? filterByRoleScope(data.siteVisits, role, ctx.userName).map((v) => ({
          ...v,
          leadMobile: canViewFullPhone ? v.leadMobile : maskPhoneNumber(v.leadMobile || ""),
        }))
      : [];

    const canViewDeals =
      hasPermission(role, "deals:view_all") ||
      hasPermission(role, "deals:view_team") ||
      hasPermission(role, "deals:view_own");
    const scopedDeals = canViewDeals ? filterByRoleScope(data.deals, role, ctx.userName) : [];
    const visibleDealTitles = new Set(scopedDeals.map((d) => d.propertyTitle));

    const canViewTasks =
      hasPermission(role, "tasks:view_all") || hasPermission(role, "tasks:view_own");
    const scopedFollowUps = canViewTasks
      ? filterByRoleScope(data.followUps, role, ctx.userName).map((t) => ({
          ...t,
          leadMobile: canViewFullPhone ? t.leadMobile : maskPhoneNumber(t.leadMobile || ""),
        }))
      : [];

    const scopedNotifications = data.notifications.filter(
      (n) =>
        n.userId === ctx.userId ||
        (!n.userId &&
          (n.userName || "").trim().toLowerCase() === ctx.userName.trim().toLowerCase())
    );

    const canViewCompliance = hasPermission(role, "compliance:view");
    const canViewUsers =
      hasPermission(role, "users:view_all") || hasPermission(role, "users:manage");

    return NextResponse.json({
      currentUser: {
        id: ctx.userId,
        name: ctx.userName,
        email: ctx.userEmail,
        role: ctx.userRole,
        companyId: ctx.companyId,
        companySlug: ctx.companySlug,
      },
      contacts: scopedContacts,
      leads: scopedLeads,
      activities: canViewLeads
        ? (data.activities || []).filter((a) => visibleLeadIds.has(a.leadId))
        : [],
      auditLogs: hasPermission(role, "users:manage") ? data.auditLogs : [],
      properties: scopedProperties,
      followUps: scopedFollowUps,
      siteVisits: scopedSiteVisits,
      deals: scopedDeals,
      notifications: scopedNotifications,
      coBrokingListings: canViewProperties ? data.coBrokingListings : [],
      documents: canViewDeals
        ? hasPermission(role, "deals:view_all")
          ? data.documents
          : data.documents.filter((d) => visibleDealTitles.has(d.dealName))
        : [],
      crmActivities: canViewLeads
        ? data.crmActivities.filter((a) => visibleLeadIds.has(a.leadId))
        : [],
      chatterMessages: canViewLeads
        ? data.chatterMessages.filter((m) => visibleLeadIds.has(m.leadId))
        : [],
      lostReasons: data.lostReasons,
      consents: canViewCompliance
        ? data.consents.map((c) => ({
            ...c,
            phone_e164: canViewFullPhone ? c.phone_e164 : maskPhoneNumber(c.phone_e164),
          }))
        : [],
      optOuts: canViewCompliance
        ? data.optOuts.map((o) => ({
            ...o,
            phone_e164: canViewFullPhone ? o.phone_e164 : maskPhoneNumber(o.phone_e164),
          }))
        : [],
      complianceLogs: canViewCompliance
        ? data.complianceLogs.map((l) => ({
            ...l,
            contactPhone: canViewFullPhone ? l.contactPhone : maskPhoneNumber(l.contactPhone),
          }))
        : [],
      numberRoutes: canViewCompliance ? data.numberRoutes : [],
      complianceStats: canViewCompliance ? data.complianceStats : null,
      agentMiniSites: canViewUsers
        ? data.agentMiniSites
        : data.agentMiniSites.filter((s) => s.userId === ctx.userId),
      calls:
        canViewLeads && hasPermission(role, "leads:view_all")
          ? data.calls.map((c) => ({
              ...c,
              callerNumber: canViewFullPhone ? c.callerNumber : maskPhoneNumber(c.callerNumber),
            }))
          : [],
      whatsappMessages: canViewLeads
        ? data.whatsappMessages
            .filter(
              (m) =>
                hasPermission(role, "leads:view_all") ||
                (m.leadId ? visibleLeadIds.has(m.leadId) : false)
            )
            .map((m) => ({
              ...m,
              phone: canViewFullPhone ? m.phone : maskPhoneNumber(m.phone),
            }))
        : [],
      loans: canViewDeals
        ? data.loans.filter(
            (l) =>
              hasPermission(role, "deals:view_all") ||
              (l.leadId ? visibleLeadIds.has(l.leadId) : false) ||
              isOwnLead(l.agentName)
          )
        : [],
      referrals: canViewLeads && hasPermission(role, "leads:view_all") ? data.referrals : [],
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to bootstrap CRM data:", error);
    return NextResponse.json(
      { error: "Failed to load CRM data from database" },
      { status: 500 }
    );
  }
}
