import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getEnvReadinessReport } from "@/lib/env";
import { captureError } from "@/lib/monitoring";

export const dynamic = "force-dynamic";

export async function GET() {
  const envReport = getEnvReadinessReport();
  let dbConnected = false;

  try {
    await db.$queryRaw`SELECT 1`;
    dbConnected = true;
  } catch (err: unknown) {
    await captureError(err, { area: "health-check", statusCode: 503 });
  }

  const healthy = dbConnected && envReport.subsystems.security.configured;
  const distributedRateLimit = Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checks: {
        database: dbConnected ? "up" : "down",
        securityEnv: envReport.subsystems.security.configured ? "configured" : "missing",
        rateLimiter: distributedRateLimit ? "distributed" : "local-fallback",
      },
    },
    {
      status: healthy ? 200 : 503,
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}
