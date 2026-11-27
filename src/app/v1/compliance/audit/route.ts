import { NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";

/**
 * GET /v1/compliance/audit
 * Returns immutable compliance audit trail of all gate decisions (Allowed, Blocked, Deferred).
 */
export async function GET() {
  try {
    const logs = gharsetuStore.getComplianceLogs();
    return NextResponse.json(
      {
        total: logs.length,
        logs,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /v1/compliance/audit error:", error);
    return NextResponse.json(
      { error: "Failed to retrieve compliance audit logs." },
      { status: 500 }
    );
  }
}
