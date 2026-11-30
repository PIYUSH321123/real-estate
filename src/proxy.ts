import { NextRequest, NextResponse } from "next/server";
import * as jose from "jose";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "proppilot_real_estate_crm_jwt_secret_key_2026_super_secure"
);

// Public file extensions to bypass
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

export default async function proxy(req: NextRequest) {
  const url = req.nextUrl;
  const pathname = url.pathname;
  const hostname = req.headers.get("host") || "";

  // 1. Skip static assets, Next.js internal files, and public webhooks
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/telephony/callbacks") ||
    pathname.startsWith("/api/telephony/voice-webhook") ||
    pathname.startsWith("/api/integrations/meta") ||
    PUBLIC_FILE_EXTENSIONS.some((ext) => pathname.endsWith(ext))
  ) {
    return NextResponse.next();
  }

  // 2. Subdomain & Custom Domain Multi-Tenant Resolution
  // Detects if user visits e.g. "gharsetu.localhost:3000" or "gharsetu.proppilot.in"
  let tenantSlugFromDomain: string | null = null;
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000";
  const cleanHost = hostname.split(":")[0];
  const cleanRoot = rootDomain.split(":")[0];

  if (cleanHost !== cleanRoot && !cleanHost.startsWith("www.") && !cleanHost.startsWith("admin.")) {
    tenantSlugFromDomain = cleanHost.replace(`.${cleanRoot}`, "").split(".")[0];
  }

  // If accessed via custom subdomain and not already prefixed with /c/, rewrite to tenant path
  if (tenantSlugFromDomain && !pathname.startsWith("/c/")) {
    const rewriteUrl = new URL(`/c/${tenantSlugFromDomain}${pathname}`, req.url);
    rewriteUrl.search = url.search;
    const res = NextResponse.rewrite(rewriteUrl);
    res.headers.set("x-tenant-slug", tenantSlugFromDomain);
    res.headers.set("x-multi-tenant-routed", "subdomain");
    return res;
  }

  // 3. Extract Tenant Slug from Path: /c/[company]/...
  let currentTenantSlug = "";
  if (pathname.startsWith("/c/")) {
    const segments = pathname.split("/");
    currentTenantSlug = segments[2] || "";
  }

  // Prepare response headers for downstream Server Components & Layouts
  const requestHeaders = new Headers(req.headers);
  if (currentTenantSlug) {
    requestHeaders.set("x-tenant-slug", currentTenantSlug);
  }
  requestHeaders.set("x-current-path", pathname);

  // 4. Edge Authentication: Super Admin Portal (/admin/*)
  if (pathname.startsWith("/admin")) {
    // Exclude Super Admin login page
    if (pathname === "/admin/login") {
      const adminCookie = req.cookies.get("admin_session")?.value;
      if (adminCookie) {
        try {
          const { payload } = await jose.jwtVerify(adminCookie, JWT_SECRET);
          if (payload && payload.role === "SUPER_ADMIN") {
            return NextResponse.redirect(new URL("/admin/dashboard", req.url));
          }
        } catch {
          // Token invalid, allow accessing login
        }
      }
      return NextResponse.next();
    }

    // Protect all other /admin routes
    const adminCookie = req.cookies.get("admin_session")?.value;
    if (!adminCookie) {
      return NextResponse.redirect(new URL(`/admin/login?redirect=${encodeURIComponent(pathname)}`, req.url));
    }

    try {
      const { payload } = await jose.jwtVerify(adminCookie, JWT_SECRET);
      if (!payload || payload.role !== "SUPER_ADMIN") {
        return NextResponse.redirect(new URL("/admin/login", req.url));
      }
      requestHeaders.set("x-user-id", String(payload.userId || ""));
      requestHeaders.set("x-user-role", String(payload.role || ""));
      return NextResponse.next({ request: { headers: requestHeaders } });
    } catch {
      return NextResponse.redirect(new URL(`/admin/login?redirect=${encodeURIComponent(pathname)}`, req.url));
    }
  }

  // 5. Edge Authentication & RBAC: Company Staff Portal (/c/[company]/dashboard/*)
  const isDashboardRoute = currentTenantSlug && pathname.includes(`/c/${currentTenantSlug}/dashboard`);
  const isLoginPage = currentTenantSlug && pathname === `/c/${currentTenantSlug}/login`;

  if (isDashboardRoute || isLoginPage) {
    const sessionCookie = req.cookies.get("session")?.value;
    let verifiedSession: any = null;

    if (sessionCookie) {
      try {
        const { payload } = await jose.jwtVerify(sessionCookie, JWT_SECRET);
        verifiedSession = payload;
      } catch {
        verifiedSession = null;
      }
    }

    // Case A: Authenticated user hits login page -> redirect to dashboard
    if (isLoginPage && verifiedSession?.userId) {
      return NextResponse.redirect(new URL(`/c/${currentTenantSlug}/dashboard`, req.url));
    }

    // Case B: Unauthenticated user accesses protected dashboard
    if (isDashboardRoute && (!verifiedSession || !verifiedSession.userId)) {
      // In local development mode, if no session cookie yet, allow fallback for developer ergonomics
      if (process.env.NODE_ENV === "development" && !sessionCookie) {
        requestHeaders.set("x-auth-mode", "demo-fallback");
        requestHeaders.set("x-tenant-slug", currentTenantSlug);
        return NextResponse.next({ request: { headers: requestHeaders } });
      }

      const loginRedirect = new URL(`/c/${currentTenantSlug}/login`, req.url);
      loginRedirect.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginRedirect);
    }

    // Case C: Authenticated user accessing dashboard -> inject headers & security tags
    if (verifiedSession) {
      requestHeaders.set("x-user-id", String(verifiedSession.userId));
      requestHeaders.set("x-user-role", String(verifiedSession.role || "STAFF"));
      requestHeaders.set("x-user-email", String(verifiedSession.email || ""));
      if (verifiedSession.companyId) {
        requestHeaders.set("x-user-company-id", String(verifiedSession.companyId));
      }
    }
  }

  // 6. Edge Security Response Headers (Protection against Clickjacking, MIME sniffing, XSS)
  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-DNS-Prefetch-Control", "on");
  if (currentTenantSlug) {
    response.headers.set("X-Tenant", currentTenantSlug);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
