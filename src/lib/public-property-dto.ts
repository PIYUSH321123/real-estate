import { NextRequest } from "next/server";
import db from "@/lib/db";
import { resolveTenant, ResolvedTenant } from "@/lib/tenant";
import { PropertyStatus, PropertyType } from "@/types/real-estate";

export const PUBLIC_PROPERTY_STATUSES = ["Ready", "Under construction", "Available"];
const SLUG_REGEX = /^[a-z0-9-]{2,63}$/;

/**
 * Resolves an active company for public property listing endpoints.
 * Priority: Host subdomain (`resolveTenant`), then explicit `?companySlug=` query param.
 * Never falls back to an arbitrary first company.
 */
export async function resolvePublicPropertyTenant(
  req: NextRequest
): Promise<ResolvedTenant | null> {
  const hostTenant = await resolveTenant(req);
  if (hostTenant) {
    return hostTenant;
  }

  const slugParam = (new URL(req.url).searchParams.get("companySlug") || "")
    .trim()
    .toLowerCase();
  if (!slugParam || !SLUG_REGEX.test(slugParam)) {
    return null;
  }

  const company = await db.company.findUnique({
    where: { slug: slugParam },
    select: { id: true, name: true, slug: true, status: true },
  });

  if (!company || company.status !== "Active") {
    return null;
  }

  return company;
}

/**
 * Strict explicit whitelist DTO for public property listings.
 * Never exposes unitNumber, floor, tower, coBrokeSplit, isShared, pricing margins,
 * internal notes, or owner details.
 */
export function toPublicPropertyDTO(p: {
  id: string;
  slug: string | null;
  title: string;
  locality: string;
  city: string | null;
  bhk: string;
  carpetAreaSqft: number | null;
  pricePaise: bigint | null;
  priceDisplay: string;
  status: string | null;
  type: string | null;
  builder: string | null;
  possessionDate: string | null;
  imageUrl: string | null;
  reraId: string | null;
  amenities: string[];
  description: string | null;
  facing: string | null;
  furnishing: string | null;
  company?: { name: string; reraId: string | null } | null;
}) {
  return {
    id: p.id,
    slug: p.slug || p.id,
    title: p.title,
    project: p.builder || p.title,
    locality: p.locality,
    city: p.city || "",
    bhk: p.bhk,
    sqft: p.carpetAreaSqft || 0,
    price: p.pricePaise ? Number(p.pricePaise) / 100 : 0,
    priceDisplay: p.priceDisplay,
    status: (p.status || "Ready") as PropertyStatus,
    type: (p.type || "Apartment") as PropertyType,
    builder: p.builder || p.company?.name || "",
    possessionDate: p.possessionDate || "",
    imageUrl: p.imageUrl || undefined,
    reraNumber: p.reraId || p.company?.reraId || "",
    amenities: p.amenities || [],
    description: p.description || "",
    facing: p.facing || undefined,
    furnishing: p.furnishing || undefined,
  };
}
