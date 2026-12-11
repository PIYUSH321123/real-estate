import { NextRequest } from "next/server";
import db from "@/lib/db";

export interface ResolvedTenant {
  id: string;
  name: string;
  slug: string;
  status: string;
}

const SLUG_REGEX = /^[a-z0-9-]{2,63}$/;

/**
 * Resolves an active tenant strictly from the request `Host` header subdomain
 * against `NEXT_PUBLIC_ROOT_DOMAIN`.
 *
 * NEVER reads `companySlug` or `companyId` from body or query, and NEVER falls
 * back to the first company in the database.
 */
export async function resolveTenant(req: NextRequest): Promise<ResolvedTenant | null> {
  const rootDomainRaw = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "").trim().toLowerCase();
  if (!rootDomainRaw) {
    return null;
  }

  const rootDomain = rootDomainRaw.split(":")[0];
  const hostHeader = (req.headers.get("host") || "").trim().toLowerCase();
  const host = hostHeader.split(":")[0];

  if (!host || host === rootDomain || !host.endsWith(`.${rootDomain}`)) {
    return null;
  }

  const subdomain = host.slice(0, -(rootDomain.length + 1));
  if (
    !subdomain ||
    subdomain === "www" ||
    subdomain === "admin" ||
    !SLUG_REGEX.test(subdomain)
  ) {
    return null;
  }

  const company = await db.company.findUnique({
    where: { slug: subdomain },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
    },
  });

  if (!company || company.status !== "Active") {
    return null;
  }

  return company;
}
