import { NextRequest, NextResponse } from "next/server";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";
import { MetricsService } from "@/lib/services/metrics-service";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const period = (searchParams.get("period") as "today" | "7d" | "30d") || "7d";
    const role = (searchParams.get("role") as "agent" | "owner") || "owner";
    const userName = searchParams.get("userName") || ctx.userName;

    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);

    const metrics = MetricsService.computeMetrics(
      bootstrap.leads,
      bootstrap.siteVisits,
      bootstrap.followUps,
      bootstrap.deals,
      {
        period,
        role,
        currentUserName: userName,
      }
    );

    return NextResponse.json(metrics, { status: 200 });
  } catch (error) {
    console.error("Failed to compute metrics:", error);
    return NextResponse.json({ error: "Failed to load metrics." }, { status: 500 });
  }
}
