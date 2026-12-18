import { NextRequest, NextResponse } from "next/server";
import * as jose from "jose";
import { tryGetJwtSecretBytes } from "@/lib/auth/jwt-secret";

function getJwtSecretBytes(): Uint8Array | null {
  return tryGetJwtSecretBytes();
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
];

const PUBLIC_API_EXACT_PATHS = new Set([
  "/api/health",
  "/api/auth/company/login",
  "/api/auth/company/logout",
  "/api/auth/staff/login",
  "/api/auth/staff/logout",
  "/api/auth/patient/login",
  "/api/auth/patient/logout",
  "/api/auth/super-admin/login",
  "/api/auth/super-admin/logout",
  "/api/auth/agent-session",
  "/api/admin/login",
  "/api/admin/logout",
  "/api/otp/send",
  "/api/otp/verify",
  "/api/me",
  "/api/public/inquiry",
  "/api/public/consent",
  "/api/documents/upload",
  "/api/cron/backup",
  "/api/webhooks/portals",
]);

function isPublicApiRequest(pathname: string, method: string): boolean {
  if (PUBLIC_API_EXACT_PATHS.has(pathname)) {
    return true;
  }
  if (
    pathname.startsWith("/api/telephony/callbacks/") ||
    pathname === "/api/telephony/callbacks" ||
    pathname === "/api/telephony/voice-webhook"
  ) {
    return true;
  }
  if (
    method === "GET" &&
    (pathname === "/api/public/properties" ||
      pathname.startsWith("/api/public/properties/") ||
      pathname.startsWith("/api/agent-sites/"))
  ) {
    return true;
  }
  return false;
}

function isAdminOnlyApiPath(pathname: string): boolean {
  return (
    (pathname.startsWith("/api/admin/") &&
      pathname !== "/api/admin/login" &&
      pathname !== "/api/admin/logout") ||
    pathname === "/api/auth/company/register" ||
    pathname === "/api/companies"
  );
}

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

async function verifyJwtCookie(
  token: string | undefined,
  jwtSecret: Uint8Array | null
): Promise<jose.JWTPayload | null> {
  if (!token || !jwtSecret) return null;
  try {
    const { payload } = await jose.jwtVerify(token, jwtSecret, {
      algorithms: ["HS256"],
    });
    return payload;
  } catch {
    return null;
  }
}

export default async function proxy(req: NextRequest) {
  const url = req.nextUrl;
  const pathname = url.pathname;
  const hostname = req.headers.get("host") || "";

  // 1. Skip Next internals & static assets
  if (
    pathname.startsWith("/_next") ||
    PUBLIC_FILE_EXTENSIONS.some((ext) => pathname.endsWith(ext))
  ) {
    return NextResponse.next();
  }

  const jwtSecret = getJwtSecretBytes();

  // 2. API & /v1/* Authentication Gate (proxy layer defense-in-depth; routes enforce RBAC & DB checks)
  if (pathname.startsWith("/api/") || pathname === "/api" || pathname.startsWith("/v1/") || pathname === "/v1") {
    if (isPublicApiRequest(pathname, req.method)) {
      return NextResponse.next();
    }

    const adminPayload = await verifyJwtCookie(
      req.cookies.get("admin_session")?.value,
      jwtSecret
    );
    const hasValidAdmin = Boolean(
      adminPayload && adminPayload.role === "SUPER_ADMIN" && adminPayload.userId
    );

    if (isAdminOnlyApiPath(pathname)) {
      if (!hasValidAdmin) {
        return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
      }
      return NextResponse.next();
    }

    const sessionPayload = await verifyJwtCookie(
      req.cookies.get("session")?.value,
      jwtSecret
    );
    const hasValidUser = Boolean(
      sessionPayload &&
        sessionPayload.userId &&
        sessionPayload.companyId &&
        sessionPayload.role
    );

    if (!hasValidUser && !hasValidAdmin) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.next();
  }

  // 3. Redirect legacy `/c/[company]/...` URLs to flattened canonical paths
  const flattenedDestination = mapLegacyPath(pathname);
  if (flattenedDestination) {
    const redirectUrl = new URL(flattenedDestination, req.url);
    redirectUrl.search = url.search;
    return NextResponse.redirect(redirectUrl, 308);
  }

  // 4. Optional Subdomain Tenant Resolution via configured NEXT_PUBLIC_ROOT_DOMAIN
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

  // 5. Super Admin Portal Protection (/admin/*)
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const adminCookie = req.cookies.get("admin_session")?.value;
    const verifiedAdmin = await verifyJwtCookie(adminCookie, jwtSecret);
    const isSuperAdmin = Boolean(
      verifiedAdmin && verifiedAdmin.role === "SUPER_ADMIN" && verifiedAdmin.userId
    );

    if (pathname === "/admin/login") {
      if (isSuperAdmin) {
        return NextResponse.redirect(new URL("/admin/dashboard", req.url));
      }
      return NextResponse.next();
    }

    if (!isSuperAdmin) {
      const res = NextResponse.redirect(
        new URL(`/admin/login?redirect=${encodeURIComponent(pathname)}`, req.url)
      );
      if (adminCookie) {
        res.cookies.delete("admin_session");
      }
      return res;
    }

    requestHeaders.set("x-user-id", String(verifiedAdmin!.userId || ""));
    requestHeaders.set("x-user-role", "SUPER_ADMIN");
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // 6. Strict Authentication for Flattened CRM Routes & `/login`
  const isProtectedCrm = isProtectedCrmPath(pathname);
  const isLoginPage = pathname === "/login";

  if (isProtectedCrm || isLoginPage) {
    const sessionCookie = req.cookies.get("session")?.value;
    const verifiedSession = await verifyJwtCookie(sessionCookie, jwtSecret);

    if (
      isLoginPage &&
      verifiedSession?.userId &&
      !url.searchParams.has("redirect") &&
      url.searchParams.get("reauth") !== "1"
    ) {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }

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

  // 7. Security Headers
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
