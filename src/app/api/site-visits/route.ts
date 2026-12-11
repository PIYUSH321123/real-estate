import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import {
  assertLeadInCompany,
  assertPropertyInCompany,
  assertUserInCompany,
  ForbiddenError,
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

const CreateSiteVisitSchema = z
  .object({
    leadId: z.string().min(1).max(64),
    propertyId: z.string().min(1).max(64),
    date: z.string().min(1).max(32).optional(),
    time: z.string().min(1).max(32).optional(),
    agentId: z.string().min(1).max(64).optional(),
    agentName: z.string().min(1).max(120).optional(),
    status: z.enum(["Confirmed", "Pending", "Completed", "Cancelled", "Rescheduled"]).optional(),
  })
  .strict();

const UpdateSiteVisitSchema = z
  .object({
    id: z.string().min(1).max(64),
    status: z.enum(["Confirmed", "Pending", "Completed", "Cancelled", "Rescheduled"]).optional(),
    feedback: z.string().max(1000).optional(),
    date: z.string().min(1).max(32).optional(),
    time: z.string().min(1).max(32).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
  })
  .strict();

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["site_visits:view_all", "site_visits:view_team", "site_visits:view_own"]);

    const where = scopeByOwnership(
      ctx,
      { companyId: ctx.companyId },
      {
        viewAllPermissions: ["site_visits:view_all", "site_visits:view_team"],
        ownerIdField: "agentId",
        ownerNameField: "agentName",
      }
    );

    const rows = await db.siteVisit.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        lead: { select: { name: true, mobile: true } },
        property: { select: { title: true, locality: true } },
      },
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    const siteVisits = rows.map((v) => ({
      id: v.id,
      leadId: v.leadId,
      leadName: v.lead?.name || "",
      leadMobile: canViewFullPhone ? v.lead?.mobile || "" : maskPhoneNumber(v.lead?.mobile || ""),
      propertyId: v.propertyId,
      propertyTitle: v.property?.title || "",
      locality: v.property?.locality || "",
      date: v.scheduledDate,
      time: v.scheduledTime,
      status: v.status,
      agentName: v.agentName || "Unassigned",
      feedback: v.clientFeedback || undefined,
    }));

    return NextResponse.json({ siteVisits }, { status: 200 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch site visits:", error);
    return NextResponse.json({ error: "Unable to load site visits." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "site_visits:book");

    const rawBody = await req.json();
    const parsed = CreateSiteVisitSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Validate tenant ownership BEFORE any write
    const verifiedLead = await assertLeadInCompany(data.leadId, ctx.companyId);
    const verifiedProperty = await assertPropertyInCompany(data.propertyId, ctx.companyId);

    let resolvedAgentId = ctx.userId;
    let resolvedAgentName = data.agentName || ctx.userName;
    if (data.agentId) {
      const verifiedAgent = await assertUserInCompany(data.agentId, ctx.companyId);
      resolvedAgentId = verifiedAgent.id;
      resolvedAgentName = verifiedAgent.name;
    }

    const date = data.date || new Date().toISOString().split("T")[0];
    const time = data.time || "11:00 AM";

    const conflict = await db.siteVisit.findFirst({
      where: {
        companyId: ctx.companyId,
        scheduledDate: date,
        scheduledTime: time,
        agentName: { equals: resolvedAgentName, mode: "insensitive" },
        status: { not: "Cancelled" },
      },
    });

    if (conflict) {
      return NextResponse.json(
        {
          error: "Scheduling Conflict",
          message: `Agent ${resolvedAgentName} already has a site visit scheduled at ${time} on ${date}.`,
        },
        { status: 409 }
      );
    }

    const created = await db.siteVisit.create({
      data: {
        companyId: ctx.companyId,
        leadId: verifiedLead.id,
        propertyId: verifiedProperty.id,
        agentId: resolvedAgentId,
        agentName: resolvedAgentName,
        scheduledDate: date,
        scheduledTime: time,
        status: data.status || "Confirmed",
      },
    });

    await db.followUpTask.create({
      data: {
        companyId: ctx.companyId,
        leadId: verifiedLead.id,
        leadName: verifiedLead.name,
        leadMobile: verifiedLead.mobile,
        task: `Post-visit feedback follow-up for ${verifiedProperty.title}`,
        taskType: "site_visit_prep",
        agentName: resolvedAgentName,
        dueDate: new Date(Date.now() + 24 * 3600 * 1000).toISOString().split("T")[0],
        dueTime: "Tomorrow 11:00 AM",
        status: "Upcoming",
        priority: "High",
        autoRuleTrigger: "post_visit_24h",
      },
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json(
      {
        siteVisit: {
          id: created.id,
          leadId: verifiedLead.id,
          leadName: verifiedLead.name,
          leadMobile: canViewFullPhone ? verifiedLead.mobile : maskPhoneNumber(verifiedLead.mobile),
          propertyId: verifiedProperty.id,
          propertyTitle: verifiedProperty.title,
          locality: verifiedProperty.locality,
          date: created.scheduledDate,
          time: created.scheduledTime,
          status: created.status,
          agentName: created.agentName || resolvedAgentName,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to schedule site visit:", error);
    return NextResponse.json(
      { error: "Internal server error while scheduling site visit." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "site_visits:edit");

    const rawBody = await req.json();
    const parsed = UpdateSiteVisitSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const existing = await db.siteVisit.findFirst({
      where: { id: data.id, companyId: ctx.companyId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Site visit not found." }, { status: 404 });
    }

    if (
      !hasPermission(ctx.userRole, "site_visits:view_all") &&
      !hasPermission(ctx.userRole, "site_visits:view_team") &&
      existing.agentId !== ctx.userId &&
      (existing.agentName || "").toLowerCase() !== ctx.userName.toLowerCase()
    ) {
      throw new ForbiddenError("You do not have permission to edit this site visit");
    }

    const updatedVisit = await db.$transaction(async (tx) => {
      await tx.siteVisit.updateMany({
        where: { id: existing.id, companyId: ctx.companyId },
        data: {
          ...(data.status ? { status: data.status } : {}),
          ...(data.feedback ? { clientFeedback: data.feedback } : {}),
          ...(data.date ? { scheduledDate: data.date } : {}),
          ...(data.time ? { scheduledTime: data.time } : {}),
          ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
          ...(data.longitude !== undefined ? { longitude: data.longitude } : {}),
        },
      });

      const fresh = await tx.siteVisit.findFirst({
        where: { id: existing.id, companyId: ctx.companyId },
        include: {
          lead: { select: { name: true, mobile: true } },
          property: { select: { title: true, locality: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "site_visit",
          entityId: existing.id,
          action: "UPDATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            ...(data.status ? { status: { from: existing.status, to: data.status } } : {}),
            ...(data.feedback ? { feedback: data.feedback } : {}),
          },
        },
      });

      return fresh;
    });

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json({
      success: true,
      message: "Site visit updated successfully.",
      siteVisit: updatedVisit
        ? {
            id: updatedVisit.id,
            leadId: updatedVisit.leadId,
            leadName: updatedVisit.lead?.name || "",
            leadMobile: canViewFullPhone ? updatedVisit.lead?.mobile || "" : maskPhoneNumber(updatedVisit.lead?.mobile || ""),
            propertyId: updatedVisit.propertyId,
            propertyTitle: updatedVisit.property?.title || "",
            locality: updatedVisit.property?.locality || "",
            date: updatedVisit.scheduledDate,
            time: updatedVisit.scheduledTime,
            status: updatedVisit.status,
            agentName: updatedVisit.agentName || "Unassigned",
            feedback: updatedVisit.clientFeedback || undefined,
          }
        : undefined,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update site visit:", error);
    return NextResponse.json(
      { error: "Internal server error while updating site visit." },
      { status: 500 }
    );
  }
}
