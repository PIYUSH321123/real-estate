import { NextResponse } from "next/server";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES } from "@/lib/auth/rbac";
import { TelephonyService, TwilioConfigError } from "@/lib/services/telephony-service";

export async function GET() {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    const identity = `${session.companyId}_${session.userId}`;
    const result = TelephonyService.generateVoiceToken(identity);
    return NextResponse.json(result);
  } catch (error: unknown) {
    if (error instanceof TwilioConfigError) {
      return NextResponse.json(
        {
          success: false,
          code: "TWILIO_CONFIG_ERROR",
          error: error.message,
        },
        { status: 503 }
      );
    }
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed to generate voice token:", error);
    return NextResponse.json(
      { success: false, error: "Failed to generate voice token" },
      { status: 500 }
    );
  }
}
