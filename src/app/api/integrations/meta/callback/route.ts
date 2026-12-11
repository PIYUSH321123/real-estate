import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyJWT } from "@/lib/auth-server";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { handleMetaOAuthCallback } from "@/services/integration.service";

/**
 * GET /api/integrations/meta/callback
 * Verifies the authenticated COMPANY_ADMIN, validates the one-time `meta_oauth`
 * cookie JWT against `state`, exchanges the code server-side, and stores the
 * encrypted access token against `session.companyId`.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await requireRole("ADMIN");

    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code")?.trim();
    const state = searchParams.get("state")?.trim();

    const cookieStore = await cookies();
    const flowToken = cookieStore.get("meta_oauth")?.value;
    // Always delete cookie immediately so it is strictly one-time use
    cookieStore.delete("meta_oauth");

    if (!state || !flowToken) {
      return NextResponse.json(
        { success: false, error: "Invalid or missing OAuth state." },
        { status: 403 }
      );
    }

    const flow = await verifyJWT(flowToken);
    if (
      !flow ||
      flow.purpose !== "meta_oauth" ||
      typeof flow.nonce !== "string" ||
      typeof flow.userId !== "string" ||
      typeof flow.companyId !== "string" ||
      flow.nonce !== state ||
      flow.userId !== session.userId ||
      flow.companyId !== session.companyId
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid or expired OAuth state." },
        { status: 403 }
      );
    }

    if (!code) {
      return NextResponse.redirect(
        `${request.nextUrl.origin}/settings/integrations?error=no_auth_code`
      );
    }

    if (process.env.NODE_ENV === "production" && code.startsWith("mock_")) {
      return NextResponse.json(
        { success: false, error: "Simulated OAuth codes are rejected in production." },
        { status: 403 }
      );
    }

    await handleMetaOAuthCallback({
      companyId: session.companyId,
      companySlug: session.companySlug,
      code,
      origin: request.nextUrl.origin,
    });

    return NextResponse.redirect(
      `${request.nextUrl.origin}/settings/integrations?meta_connected=true`
    );
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Meta OAuth callback processing failed:", error);
    return NextResponse.redirect(
      `${request.nextUrl.origin}/settings/integrations?error=oauth_processing_failed`
    );
  }
}
