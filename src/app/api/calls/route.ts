import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

const CreateCallLogSchema = z
  .object({
    leadId: z.string().min(1).max(64).optional(),
    phone: z.string().max(32).optional(),
    outcome: z.string().min(1, "outcome is required").max(120),
    notes: z.string().max(2000).optional(),
    duration: z.string().max(32).optional().default("0m 00s"),
  })
  .strict();

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const callWhere = scopeByOwnership(
      ctx,
      { companyId: ctx.companyId },
      { viewAllPermissions: ["leads:view_all", "leads:view_team"], ownerNameField: "agentName" }
    );
    const canViewAll =
      hasPermission(ctx.userRole, "leads:view_all") ||
      hasPermission(ctx.userRole, "leads:view_team");

    const [callRows, activityRows] = await Promise.all([
      db.callLog.findMany({ where: callWhere, orderBy: { createdAt: "desc" }, take: 100 }),
      db.leadActivity.findMany({
        where: {
          lead: canViewAll
            ? { companyId: ctx.companyId }
            : {
                companyId: ctx.companyId,
                OR: [
                  { assignedTherapistId: ctx.userId },
                  { assignedAgentName: { equals: ctx.userName, mode: "insensitive" } },
                ],
              },
          type: "call",
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json({
      success: true,
      totalCalls: callRows.length,
      calls: callRows.map((c) => ({
        id: c.id,
        leadId: c.leadId || undefined,
        callerNumber: canViewFullPhone ? c.callerNumber : maskPhoneNumber(c.callerNumber),
        callerName: c.callerName || undefined,
        direction: c.direction,
        time: c.createdAt.toISOString(),
        duration: c.duration,
        status: c.status,
        autoAction: c.autoAction,
        summary: c.summary || undefined,
        aiAnalyzed: c.aiAnalyzed,
      })),
      activities: activityRows,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch call logs:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch call logs" },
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
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own"]);

    const rawBody = await req.json();
    const parsed = CreateCallLogSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { leadId, phone, outcome, notes, duration } = parsed.data;
    const targetLead = leadId ? await assertLeadInCompany(leadId, ctx.companyId) : null;

    if (targetLead && outcome === "Site Visit Booked") {
      await db.lead.updateMany({
        where: { id: targetLead.id, companyId: ctx.companyId },
        data: { status: "Site visit scheduled" },
      });
    }

    const callLog = await db.callLog.create({
      data: {
        companyId: ctx.companyId,
        leadId: targetLead?.id || null,
        callerNumber: phone || targetLead?.mobile || "",
        callerName: targetLead?.name || null,
        direction: "Outbound",
        duration,
        status: outcome === "Missed" ? "Missed" : "Answered",
        autoAction: outcome,
        summary: notes || null,
        aiAnalyzed: false,
        agentName: ctx.userName,
      },
    });

    if (targetLead) {
      await db.leadActivity.create({
        data: {
          leadId: targetLead.id,
          type: "call",
          title: `Call Logged - ${outcome}`,
          description: `Duration: ${duration}. Notes: ${notes || "Logged via Dialer."}`,
          operator: ctx.userName,
        },
      });
    }

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json({
      success: true,
      callId: callLog.id,
      callLog: {
        ...callLog,
        callerNumber: canViewFullPhone
          ? callLog.callerNumber
          : maskPhoneNumber(callLog.callerNumber),
      },
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to log call outcome:", error);
    return NextResponse.json(
      { success: false, error: "Failed to log call outcome" },
      { status: 500 }
    );
  }
}
