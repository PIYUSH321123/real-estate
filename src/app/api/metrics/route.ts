import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";
import { MetricsService } from "@/lib/services/metrics-service";
import { GHARSETU_USER } from "@/lib/mock/gharsetu";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const period = (searchParams.get("period") as "today" | "7d" | "30d") || "7d";
    const role = (searchParams.get("role") as "agent" | "owner") || "agent";
    const userName = searchParams.get("userName") || GHARSETU_USER.name;

    const metrics = MetricsService.computeMetrics(
      gharsetuStore.leads,
      gharsetuStore.siteVisits,
      gharsetuStore.followUps,
      gharsetuStore.deals,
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
