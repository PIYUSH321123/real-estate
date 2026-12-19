import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { canViewFullPhoneForCompany } from "@/lib/auth/phone-mask-policy";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { toJsonSafe } from "@/lib/serialize";
import {
  decodeTimeCursor,
  encodeTimeCursor,
  LOGGABLE_ACTIVITY_TYPES,
  parseIstDateBoundary,
  redactPhonesInJson,
  redactPhonesInText,
  TIMELINE_ACTIVITY_TYPES,
  validateOccurredAt,
} from "@/lib/services/activity-audit";
import {
  assertLeadInCompany,
  ForbiddenError,
  handleTenantGuardError,
  requireAnyPermission,
} from "@/lib/tenant-guard";

const CreateActivitySchema = z
  .object({
    leadId: z.string().trim().min(1, "Select a lead").max(64),
    type: z.enum(LOGGABLE_ACTIVITY_TYPES),
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(120),
    description: z.string().trim().min(2, "Notes must be at least 2 characters").max(1000),
    occurredAt: z.string().trim().max(64).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const { searchParams } = new URL(req.url);
    const tab = searchParams.get("tab") === "audit" ? "audit" : "stream";
    const typeFilter = (searchParams.get("type") || "all").trim();
    const agentFilter = (searchParams.get("agent") || "all").trim();
    const leadIdFilter = (searchParams.get("leadId") || "all").trim();
    const fromDate = parseIstDateBoundary(searchParams.get("from"), false);
    const toDate = parseIstDateBoundary(searchParams.get("to"), true);
    // Do NOT log search query text (may contain caller-typed phone or buyer name PII)
    const searchQuery = (searchParams.get("q") || "").trim().slice(0, 100);
    const cursor = decodeTimeCursor(searchParams.get("cursor"));
    const limitParam = Number(searchParams.get("limit") || "25");
    const limit = Math.min(50, Math.max(5, Number.isFinite(limitParam) ? Math.trunc(limitParam) : 25));

    const canViewAllLeads =
      hasPermission(ctx.userRole, "leads:view_all") ||
      hasPermission(ctx.userRole, "leads:view_team");
    const canViewFullPhone = await canViewFullPhoneForCompany(ctx.companyId, ctx.userRole);
    const isAdmin = ctx.userRole.toUpperCase() === "ADMIN";
    const canExport = isAdmin && hasPermission(ctx.userRole, "data_backup:export");

    if (leadIdFilter && leadIdFilter !== "all") {
      const targetLead = await assertLeadInCompany(leadIdFilter, ctx.companyId);
      if (
        !canViewAllLeads &&
        targetLead.assignedTherapistId !== ctx.userId &&
        (targetLead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
      ) {
        throw new ForbiddenError("You can only view activity for leads assigned to you.");
      }
    }

    const createdAtRange: { gte?: Date; lte?: Date } = {};
    if (fromDate) createdAtRange.gte = fromDate;
    if (toDate) createdAtRange.lte = toDate;

    // Strict server-side ownership filter for LeadActivity
    const leadOwnershipFilter = canViewAllLeads
      ? { companyId: ctx.companyId }
      : {
          companyId: ctx.companyId,
          OR: [
            { assignedTherapistId: ctx.userId },
            { assignedAgentName: { equals: ctx.userName, mode: "insensitive" as const } },
          ],
        };

    const activityBaseWhere = {
      lead: leadOwnershipFilter,
      ...(leadIdFilter && leadIdFilter !== "all" ? { leadId: leadIdFilter } : {}),
      ...(fromDate || toDate ? { createdAt: createdAtRange } : {}),
      ...(canViewAllLeads && agentFilter !== "all"
        ? { operator: { equals: agentFilter, mode: "insensitive" as const } }
        : {}),
    };

    const activityQueryWhere = {
      ...activityBaseWhere,
      ...(typeFilter !== "all" &&
      (TIMELINE_ACTIVITY_TYPES as readonly string[]).includes(typeFilter)
        ? { type: typeFilter }
        : {}),
      ...(searchQuery
        ? {
            OR: [
              { title: { contains: searchQuery, mode: "insensitive" as const } },
              { description: { contains: searchQuery, mode: "insensitive" as const } },
              { operator: { contains: searchQuery, mode: "insensitive" as const } },
              { lead: { name: { contains: searchQuery, mode: "insensitive" as const } } },
              { lead: { mobile: { contains: searchQuery, mode: "insensitive" as const } } },
              { lead: { phone: { contains: searchQuery, mode: "insensitive" as const } } },
              { lead: { phoneE164: { contains: searchQuery, mode: "insensitive" as const } } },
            ],
          }
        : {}),
      ...(cursor && tab === "stream"
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { lt: cursor.id } },
            ],
          }
        : {}),
    };

    // Strict server-side scoping for AuditLog: agents see only their own actor entries
    const auditBaseWhere = {
      companyId: ctx.companyId,
      ...(!canViewAllLeads ? { actorId: ctx.userId } : {}),
      ...(fromDate || toDate ? { createdAt: createdAtRange } : {}),
      ...(canViewAllLeads && agentFilter !== "all"
        ? { actorName: { equals: agentFilter, mode: "insensitive" as const } }
        : {}),
      ...(leadIdFilter && leadIdFilter !== "all" ? { entityId: leadIdFilter } : {}),
      ...(searchQuery
        ? {
            OR: [
              { actorName: { contains: searchQuery, mode: "insensitive" as const } },
              { entityType: { contains: searchQuery, mode: "insensitive" as const } },
              { action: { contains: searchQuery, mode: "insensitive" as const } },
              { entityId: { contains: searchQuery, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const auditQueryWhere = {
      ...auditBaseWhere,
      ...(cursor && tab === "audit"
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { lt: cursor.id } },
            ],
          }
        : {}),
    };

    const [
      callsCount,
      whatsappCount,
      visitsCount,
      stageChangesCount,
      totalActivitiesInRange,
      totalAuditInRange,
      activityRows,
      auditRows,
      leadOptions,
      agentOptions,
    ] = await Promise.all([
      db.leadActivity.count({ where: { ...activityBaseWhere, type: "call" } }),
      db.leadActivity.count({ where: { ...activityBaseWhere, type: "whatsapp" } }),
      db.leadActivity.count({ where: { ...activityBaseWhere, type: "site_visit" } }),
      db.leadActivity.count({ where: { ...activityBaseWhere, type: "stage_change" } }),
      db.leadActivity.count({ where: activityQueryWhere }),
      db.auditLog.count({ where: auditQueryWhere }),
      tab === "stream"
        ? db.leadActivity.findMany({
            where: activityQueryWhere,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: limit + 1,
            select: {
              id: true,
              leadId: true,
              type: true,
              title: true,
              description: true,
              operator: true,
              createdAt: true,
              lead: {
                select: {
                  id: true,
                  name: true,
                  locality: true,
                  status: true,
                  budgetDisplay: true,
                  mobile: true,
                  phone: true,
                  phoneE164: true,
                },
              },
            },
          })
        : Promise.resolve([]),
      tab === "audit"
        ? db.auditLog.findMany({
            where: auditQueryWhere,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: limit + 1,
            select: {
              id: true,
              entityType: true,
              entityId: true,
              action: true,
              actorId: true,
              actorName: true,
              actorRole: true,
              changes: true,
              createdAt: true,
            },
          })
        : Promise.resolve([]),
      db.lead.findMany({
        where: leadOwnershipFilter,
        orderBy: { updatedAt: "desc" },
        take: 100,
        select: {
          id: true,
          name: true,
          bhk: true,
          locality: true,
          status: true,
        },
      }),
      canViewAllLeads
        ? db.user.findMany({
            where: { companyId: ctx.companyId, isActive: true },
            orderBy: { name: "asc" },
            take: 100,
            select: { id: true, name: true, role: true },
          })
        : Promise.resolve([{ id: ctx.userId, name: ctx.userName, role: ctx.userRole }]),
    ]);

    const hasMoreActivities = tab === "stream" && activityRows.length > limit;
    const slicedActivities = hasMoreActivities ? activityRows.slice(0, limit) : activityRows;
    const nextActivityCursor =
      hasMoreActivities && slicedActivities.length > 0
        ? encodeTimeCursor(
            slicedActivities[slicedActivities.length - 1].createdAt,
            slicedActivities[slicedActivities.length - 1].id
          )
        : null;

    const hasMoreAudit = tab === "audit" && auditRows.length > limit;
    const slicedAudit = hasMoreAudit ? auditRows.slice(0, limit) : auditRows;
    const nextAuditCursor =
      hasMoreAudit && slicedAudit.length > 0
        ? encodeTimeCursor(
            slicedAudit[slicedAudit.length - 1].createdAt,
            slicedAudit[slicedAudit.length - 1].id
          )
        : null;

    const activities = slicedActivities.map((act) => {
      const rawPhone = act.lead.phoneE164 || act.lead.phone || act.lead.mobile || "";
      const safePhone = rawPhone
        ? canViewFullPhone
          ? rawPhone
          : maskPhoneNumber(rawPhone)
        : "";
      return {
        id: act.id,
        leadId: act.leadId,
        type: act.type,
        title: act.title,
        description: canViewFullPhone ? act.description : redactPhonesInText(act.description),
        operator: act.operator || "System",
        createdAt: act.createdAt.toISOString(),
        lead: {
          id: act.lead.id,
          name: act.lead.name,
          locality: act.lead.locality,
          status: act.lead.status,
          budgetDisplay: act.lead.budgetDisplay,
          phoneDisplay: safePhone,
          canDialDirectly: canViewFullPhone && Boolean(rawPhone),
        },
      };
    });

    const auditLogs = slicedAudit.map((log) => ({
      id: log.id,
      entityType: log.entityType,
      entityId: log.entityId,
      action: log.action,
      actorName: log.actorName,
      actorRole: log.actorRole,
      changes: canViewFullPhone ? log.changes : redactPhonesInJson(log.changes),
      createdAt: log.createdAt.toISOString(),
    }));

    return NextResponse.json(
      toJsonSafe({
        success: true,
        tab,
        stats: {
          callsCount,
          whatsappCount,
          visitsCount,
          stageChangesCount,
          totalStreamInScope: callsCount + whatsappCount + visitsCount + stageChangesCount,
          totalActivitiesMatched: totalActivitiesInRange,
          totalAuditMatched: totalAuditInRange,
        },
        activities,
        auditLogs,
        nextCursor: tab === "stream" ? nextActivityCursor : nextAuditCursor,
        leads: leadOptions,
        agents: agentOptions,
        viewer: {
          role: ctx.userRole,
          isAdmin,
          canViewAllLeads,
          canViewFullPhone,
          canExport,
          canLogActivity: hasPermission(ctx.userRole, "leads:edit") || hasPermission(ctx.userRole, "tasks:create"),
        },
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed loading activity & audit feed");
    return NextResponse.json(
      { success: false, error: "Failed to load activity timeline" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:edit", "tasks:create"]);

    const rate = await checkScopedRateLimit({
      scope: "activity_audit_create",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 40,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many activity submissions. Please wait." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateActivitySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { leadId, type, title, description, occurredAt } = parsed.data;
    const occurredCheck = validateOccurredAt(occurredAt);
    if (!occurredCheck.valid) {
      return NextResponse.json(
        { success: false, error: occurredCheck.error },
        { status: 400 }
      );
    }

    const lead = await assertLeadInCompany(leadId, ctx.companyId);
    const canViewAllLeads =
      hasPermission(ctx.userRole, "leads:view_all") ||
      hasPermission(ctx.userRole, "leads:view_team");
    if (
      !canViewAllLeads &&
      lead.assignedTherapistId !== ctx.userId &&
      (lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
    ) {
      throw new ForbiddenError("You can only log activities for leads assigned to you.");
    }

    const created = await db.$transaction(async (tx) => {
      const activity = await tx.leadActivity.create({
        data: {
          leadId: lead.id,
          type,
          title,
          description,
          operator: ctx.userName,
          createdAt: occurredCheck.date,
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "lead_activity",
          entityId: activity.id,
          action: "CREATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            leadId: lead.id,
            type,
            occurredAt: occurredCheck.date.toISOString(),
          },
        },
      });

      return activity;
    });

    return NextResponse.json(toJsonSafe({ success: true, activity: created }), { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed creating activity entry");
    return NextResponse.json(
      { success: false, error: "Failed to save activity" },
      { status: 500 }
    );
  }
}
