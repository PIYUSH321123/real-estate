import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getEnvReadinessReport } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  const envReport = getEnvReadinessReport();

  let dbConnected = false;
  let dbLatencyMs: number | null = null;
  let dbError: string | null = null;

  try {
    await db.$queryRaw`SELECT 1`;
    dbConnected = true;
    dbLatencyMs = Date.now() - startedAt;
  } catch (err: unknown) {
    dbError = err instanceof Error ? err.message : "Database ping failed";
  }

  const healthy = dbConnected && envReport.subsystems.security.configured;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      database: {
        connected: dbConnected,
        latencyMs: dbLatencyMs,
        error: dbError,
      },
      environment: envReport,
    },
    { status: healthy ? 200 : 503 }
  );
}
