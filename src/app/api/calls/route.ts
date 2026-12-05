import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const [callRows, activityRows] = await Promise.all([
      db.callLog.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" } }),
      db.leadActivity.findMany({
        where: { lead: { companyId: ctx.companyId }, type: "call" },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      success: true,
      totalCalls: callRows.length,
      calls: callRows.map((c) => ({
        id: c.id,
        leadId: c.leadId || undefined,
        callerNumber: c.callerNumber,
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

    const body = await req.json();
    const { leadId, phone, outcome, notes, duration = "0m 00s" } = body;

    if (!outcome) {
      return NextResponse.json(
        { success: false, error: "outcome is required" },
        { status: 400 }
      );
    }

    const targetLead = leadId
      ? await db.lead.findFirst({ where: { id: String(leadId), companyId: ctx.companyId } })
      : null;

    if (targetLead && outcome === "Site Visit Booked") {
      await db.lead.update({
        where: { id: targetLead.id },
        data: { status: "Site visit scheduled" },
      });
    }

    const callLog = await db.callLog.create({
      data: {
        companyId: ctx.companyId,
        leadId: targetLead?.id || null,
        callerNumber: String(phone || targetLead?.mobile || ""),
        callerName: targetLead?.name || null,
        direction: "Outbound",
        duration: String(duration),
        status: String(outcome) === "Missed" ? "Missed" : "Answered",
        autoAction: String(outcome),
        summary: notes ? String(notes) : null,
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

    return NextResponse.json({
      success: true,
      callId: callLog.id,
      callLog,
    });
  } catch (error) {
    console.error("Failed to log call outcome:", error);
    return NextResponse.json(
      { success: false, error: "Failed to log call outcome" },
      { status: 500 }
    );
  }
}
