import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getEnvReadinessReport } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const envReport = getEnvReadinessReport();
  let dbConnected = false;

  try {
    await db.$queryRaw`SELECT 1`;
    dbConnected = true;
  } catch (err: unknown) {
    console.error("[HealthCheck] Database ping failed:", err);
  }

  const healthy = dbConnected && envReport.subsystems.security.configured;

  return NextResponse.json(
    { status: healthy ? "ok" : "degraded" },
    { status: healthy ? 200 : 503 }
  );
}
