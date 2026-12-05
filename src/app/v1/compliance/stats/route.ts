import { NextResponse } from "next/server";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);

    return NextResponse.json(
      {
        stats: bootstrap.complianceStats,
        routes: bootstrap.numberRoutes,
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
