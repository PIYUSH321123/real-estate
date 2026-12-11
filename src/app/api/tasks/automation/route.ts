import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { handleTenantGuardError, requireAnyPermission } from "@/lib/tenant-guard";

export async function POST() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["automations:manage_all", "automations:manage_team", "tasks:create"]);

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const leads = await db.lead.findMany({
      where: {
        companyId: ctx.companyId,
        status: { notIn: ["Won", "Lost", "Booked / Won"] },
      },
      include: { activities: { orderBy: { createdAt: "desc" }, take: 1 } },
      take: 100,
    });

    const existingTasks = await db.followUpTask.findMany({
      where: {
        companyId: ctx.companyId,
        status: { not: "Completed" },
        autoRuleTrigger: "stale_lead_7d",
      },
      select: { leadId: true },
      take: 100,
    });
    const coveredLeadIds = new Set(existingTasks.map((t) => t.leadId).filter(Boolean));

    let createdCount = 0;
    const todayIso = new Date().toISOString().split("T")[0];

    for (const lead of leads) {
      const lastDate = lead.activities?.[0]?.createdAt || lead.createdAt;
      if (lastDate < sevenDaysAgo && !coveredLeadIds.has(lead.id)) {
        await db.followUpTask.create({
          data: {
            companyId: ctx.companyId,
            leadId: lead.id,
            leadName: lead.name,
            leadMobile: lead.mobile,
            leadBhk: lead.bhk,
            leadLocality: lead.locality,
            task: `Stale Buyer Revival: Re-engage ${lead.name} in ${lead.locality || "preferred area"}`,
            taskType: "stale_revival",
            agentName: lead.assignedAgentName || "Unassigned",
            dueDate: todayIso,
            dueTime: "Today ASAP",
            status: "Due today",
            priority: "Medium",
            autoRuleTrigger: "stale_lead_7d",
          },
        });
        createdCount++;
      }
    }

    return NextResponse.json({
      success: true,
      message: `Automation rules evaluated. ${createdCount} new revival tasks created.`,
      result: { newTasksCreated: createdCount },
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to evaluate automation rules:", error);
    return NextResponse.json(
      { success: false, error: "Failed to evaluate automation rules" },
      { status: 500 }
    );
  }
}
