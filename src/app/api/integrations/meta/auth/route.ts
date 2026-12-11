import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { signJWT } from "@/lib/auth-server";
import { handleAuthError, requireRole } from "@/lib/auth/guards";

/**
 * GET /api/integrations/meta/auth
 * Initiates the Meta Ads OAuth Flow for an authenticated COMPANY_ADMIN.
 * Sets a 10-minute httpOnly `meta_oauth` JWT cookie and uses a random nonce as `state`.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await requireRole("ADMIN");

    const clientId = process.env.META_CLIENT_ID?.trim();
    const clientSecret = process.env.META_CLIENT_SECRET?.trim();
    const redirectUri = process.env.META_REDIRECT_URI?.trim();

    if (process.env.NODE_ENV === "production" && (!clientId || !clientSecret || !redirectUri)) {
      return NextResponse.json(
        { success: false, error: "Meta OAuth is not configured in production." },
        { status: 503 }
      );
    }

    const nonce = crypto.randomUUID();
    const flowToken = await signJWT(
      {
        purpose: "meta_oauth",
        userId: session.userId,
        companyId: session.companyId,
        nonce,
      },
      "10m"
    );

    const cookieStore = await cookies();
    cookieStore.set("meta_oauth", flowToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 10,
    });

    if (clientId && clientSecret && redirectUri) {
      const scope =
        "ads_management,leads_retrieval,pages_manage_metadata,pages_show_list,pages_read_engagement";

      const fbOAuthUrl = `https://www.facebook.com/v18.0/dialog/oauth?client_id=${encodeURIComponent(
        clientId
      )}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(
        nonce
      )}&scope=${encodeURIComponent(scope)}`;

      return NextResponse.redirect(fbOAuthUrl);
    }

    // Development-only mock OAuth redirect
    const origin = request.nextUrl.origin;
    const mockAuthUrl = `${origin}/settings/integrations/meta-mock-auth?state=${encodeURIComponent(
      nonce
    )}`;
    return NextResponse.redirect(mockAuthUrl);
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Meta OAuth init failed:", error);
    return NextResponse.json(
      { success: false, error: "Failed to initiate Meta OAuth." },
      { status: 500 }
    );
  }
}
