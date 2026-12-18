import { NextResponse } from "next/server";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { getSetupChecklist } from "@/lib/env";

export async function GET() {
  try {
    await requireRole("ADMIN");
    const report = getSetupChecklist();
    return NextResponse.json(
      { success: true, ...report },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("GET /api/settings/setup-checklist error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load setup checklist." },
      { status: 500 }
    );
  }
}
