import { NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";

/**
 * GET /v1/compliance/stats
 * Returns compliance health metrics, spam rate status, and number series routing config.
 */
export async function GET() {
  try {
    const stats = gharsetuStore.getComplianceStats();
    const routes = gharsetuStore.getNumberRoutes();

    return NextResponse.json(
      {
        stats,
        routes,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /v1/compliance/stats error:", error);
    return NextResponse.json(
      { error: "Failed to retrieve compliance stats." },
      { status: 500 }
    );
  }
}
