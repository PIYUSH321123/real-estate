import { NextRequest, NextResponse } from "next/server";
import * as jose from "jose";

function getJwtSecretBytes(): Uint8Array | null {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) return null;
  return new TextEncoder().encode(secret);
}

const PUBLIC_FILE_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".svg",
  ".webp",
  ".ico",
  ".css",
  ".js",
  ".map",
  ".json",
  ".woff",
  ".woff2",
];

// Protected flattened CRM workspace route prefixes
const PROTECTED_CRM_PREFIXES = [
  "/dashboard",
  "/leads",
  "/follow-ups",
  "/site-visits",
  "/calls",
  "/ai-voice",
  "/whatsapp",
  "/smart-matches",
  "/co-broking",
  "/website",
  "/loan-emi",
  "/commissions",
  "/documents",
  "/referrals",
  "/lead-sources",
  "/team-reports",
  "/compliance",
  "/data-backup",
  "/notifications",
  "/settings",
  "/marketing",
  "/mobile-agent",
  "/erp",
  "/activity-management",
  "/appointments",
  "/billing",
  "/lead-management",
  "/patient-management",
];

function isProtectedCrmPath(pathname: string): boolean {
  // Exact `/properties` is CRM inventory management; `/properties/[slug]` is public buyer showcase
  if (pathname === "/properties") return true;
  return PROTECTED_CRM_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function mapLegacyPath(pathname: string): string | null {
  const dashExact = pathname.match(/^\/c\/[^/]+\/dashboard\/?$/);
  if (dashExact) return "/dashboard";

  const dashSub = pathname.match(/^\/c\/[^/]+\/dashboard(\/.*)$/);
  if (dashSub) return dashSub[1];

  const loginLegacy = pathname.match(/^\/c\/[^/]+\/login\/?$/);
  if (loginLegacy) return "/login";

  const homeLoginLegacy = pathname.match(/^\/c\/[^/]+\/home\/login\/?$/);
  if (homeLoginLegacy) return "/login";

  const homeLegacy = pathname.match(/^\/c\/[^/]+\/home(\/.*)?$/);
  if (homeLegacy) return `/home${homeLegacy[1] || ""}`;

  const tenantRoot = pathname.match(/^\/c\/[^/]+\/?$/);
  if (tenantRoot) return "/home";

  return null;
}

export default async function proxy(req: NextRequest) {
  const url = req.nextUrl;
  const pathname = url.pathname;
  const hostname = req.headers.get("host") || "";

  // 1. Skip static assets, health checks, and external provider webhooks
  if (
    pathname.startsWith("/_next") ||
    pathname === "/api/health" ||
    pathname.startsWith("/api/telephony/callbacks") ||
    pathname.startsWith("/api/telephony/voice-webhook") ||
    pathname.startsWith("/api/integrations/meta") ||
    PUBLIC_FILE_EXTENSIONS.some((ext) => pathname.endsWith(ext))
  ) {
    return NextResponse.next();
  }

  // 2. Redirect legacy `/c/[company]/...` URLs to flattened canonical paths
  const flattenedDestination = mapLegacyPath(pathname);
  if (flattenedDestination) {
    const redirectUrl = new URL(flattenedDestination, req.url);
    redirectUrl.search = url.search;
    return NextResponse.redirect(redirectUrl, 308);
  }

  // 3. Optional Subdomain Tenant Resolution via configured NEXT_PUBLIC_ROOT_DOMAIN
  let tenantSlugFromDomain = "";
  const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "").trim();
  if (rootDomain) {
    const cleanHost = hostname.split(":")[0];
    const cleanRoot = rootDomain.split(":")[0];
    if (
      cleanHost !== cleanRoot &&
      cleanHost.endsWith(`.${cleanRoot}`) &&
      !cleanHost.startsWith("www.") &&
      !cleanHost.startsWith("admin.")
    ) {
      tenantSlugFromDomain = cleanHost.replace(`.${cleanRoot}`, "").split(".")[0];
    }
  }

  const requestHeaders = new Headers(req.headers);
  if (tenantSlugFromDomain) {
    requestHeaders.set("x-tenant-slug", tenantSlugFromDomain);
  }
  requestHeaders.set("x-current-path", pathname);

  const jwtSecret = getJwtSecretBytes();

  // 4. Super Admin Portal Protection (/admin/*)
  if (pathname.startsWith("/admin")) {
    const adminCookie = req.cookies.get("admin_session")?.value;

    if (pathname === "/admin/login") {
      if (adminCookie && jwtSecret) {
        try {
          const { payload } = await jose.jwtVerify(adminCookie, jwtSecret);
          if (payload && payload.role === "SUPER_ADMIN") {
            return NextResponse.redirect(new URL("/admin/dashboard", req.url));
          }
        } catch {
          // Invalid token -> allow login page
        }
      }
      return NextResponse.next();
    }

    if (!adminCookie || !jwtSecret) {
      return NextResponse.redirect(
        new URL(`/admin/login?redirect=${encodeURIComponent(pathname)}`, req.url)
      );
    }

    try {
      const { payload } = await jose.jwtVerify(adminCookie, jwtSecret);
      if (!payload || payload.role !== "SUPER_ADMIN") {
        return NextResponse.redirect(new URL("/admin/login", req.url));
      }
      requestHeaders.set("x-user-id", String(payload.userId || ""));
      requestHeaders.set("x-user-role", String(payload.role || ""));
      return NextResponse.next({ request: { headers: requestHeaders } });
    } catch {
      const res = NextResponse.redirect(
        new URL(`/admin/login?redirect=${encodeURIComponent(pathname)}`, req.url)
      );
      res.cookies.delete("admin_session");
      return res;
    }
  }

  // 5. Strict Authentication for Flattened CRM Routes & `/login`
  const isProtectedCrm = isProtectedCrmPath(pathname);
  const isLoginPage = pathname === "/login";

  if (isProtectedCrm || isLoginPage) {
    const sessionCookie = req.cookies.get("session")?.value;
    let verifiedSession: jose.JWTPayload | null = null;

    if (sessionCookie && jwtSecret) {
      try {
        const { payload } = await jose.jwtVerify(sessionCookie, jwtSecret);
        verifiedSession = payload;
      } catch {
        verifiedSession = null;
      }
    }

    // Already authenticated -> redirect `/login` to `/dashboard`
    if (isLoginPage && verifiedSession?.userId) {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }

    // Protected route without valid verified JWT -> ALWAYS redirect to `/login` (no dev bypass)
    if (isProtectedCrm && (!verifiedSession || !verifiedSession.userId)) {
      const loginRedirect = new URL("/login", req.url);
      loginRedirect.searchParams.set("redirect", pathname);
      const res = NextResponse.redirect(loginRedirect);
      if (sessionCookie) {
        res.cookies.delete("session");
      }
      return res;
    }

    if (verifiedSession) {
      requestHeaders.set("x-user-id", String(verifiedSession.userId));
      requestHeaders.set("x-user-role", String(verifiedSession.role || "SALES_AGENT"));
      requestHeaders.set("x-user-email", String(verifiedSession.email || ""));
      if (verifiedSession.companyId) {
        requestHeaders.set("x-user-company-id", String(verifiedSession.companyId));
      }
      if (verifiedSession.companySlug) {
        requestHeaders.set("x-tenant-slug", String(verifiedSession.companySlug));
      }
    }
  }

  // 6. Security Headers
  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-DNS-Prefetch-Control", "on");

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
