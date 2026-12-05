import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rows = await db.complianceLog.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { evaluatedAt: "desc" },
      take: 100,
    });

    const logs = rows.map((cl) => ({
      id: cl.id,
      contactId: "",
      contactPhone: cl.phoneE164,
      contactName: cl.phoneE164,
      channel: cl.channel,
      purpose: "service",
      decision: cl.decision,
      reason: cl.reason,
      triggeredBy: cl.ruleTriggered || "system",
      createdAt: cl.evaluatedAt.toISOString(),
    }));

    return NextResponse.json({ total: logs.length, logs }, { status: 200 });
  } catch (error) {
    console.error("GET /v1/compliance/audit error:", error);
    return NextResponse.json(
      { error: "Failed to retrieve compliance audit logs." },
      { status: 500 }
    );
  }
}
