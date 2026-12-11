import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import {
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
} from "@/lib/tenant-guard";
import {
  generateUniqueSlug,
  isUuid,
  normalizeEditableSlug,
} from "@/lib/utils/slugify";

const PatchPropertySlugSchema = z
  .object({
    slug: z.string().trim().min(1).max(120),
  })
  .strict();

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["properties:view_all", "properties:view_shared_only"]);

    const canViewAll = hasPermission(ctx.userRole, "properties:view_all");
    const { slug } = await context.params;
    const key = decodeURIComponent(slug).trim();

    const dbProp = await db.property.findFirst({
      where: {
        companyId: ctx.companyId,
        ...(canViewAll ? {} : { isShared: true }),
        ...(isUuid(key)
          ? { OR: [{ id: key }, { slug: key.toLowerCase() }] }
          : { OR: [{ slug: key.toLowerCase() }, { id: key }] }),
      },
      include: { company: { select: { name: true, slug: true, reraId: true } } },
    });

    if (!dbProp) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    return NextResponse.json({
      property: {
        id: dbProp.id,
        slug: dbProp.slug || dbProp.id,
        title: dbProp.title,
        locality: dbProp.locality,
        city: dbProp.city || "",
        bhk: dbProp.bhk,
        sqft: dbProp.carpetAreaSqft || 0,
        price: dbProp.pricePaise ? Number(dbProp.pricePaise) / 100 : 0,
        pricePaise: dbProp.pricePaise ? Number(dbProp.pricePaise) : undefined,
        priceDisplay: dbProp.priceDisplay,
        status: dbProp.status || "Ready",
        type: dbProp.type || "Apartment",
        builder: dbProp.builder || dbProp.company?.name || "",
        possessionDate: dbProp.possessionDate || "",
        imageUrl: dbProp.imageUrl || undefined,
        reraNumber: dbProp.reraId || dbProp.company?.reraId || "",
        amenities: dbProp.amenities || [],
        description: dbProp.description || "",
        tower: canViewAll ? dbProp.tower || undefined : undefined,
        floor: canViewAll ? (dbProp.floor ?? undefined) : undefined,
        unitNumber: canViewAll ? dbProp.unitNumber || undefined : undefined,
        facing: dbProp.facing || undefined,
        furnishing: dbProp.furnishing || undefined,
      },
    });
  } catch (err) {
    const guarded = handleTenantGuardError(err);
    if (guarded) return guarded;
    console.error("Error resolving property:", err);
    return NextResponse.json({ error: "Failed to load property" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "properties:edit");

    const { slug } = await context.params;
    const key = decodeURIComponent(slug).trim();
    const rawBody = await req.json();
    const parsed = PatchPropertySlugSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const requestedSlug = normalizeEditableSlug(parsed.data.slug);
    if (!requestedSlug) {
      return NextResponse.json(
        { error: "A valid alphanumeric URL slug is required" },
        { status: 400 }
      );
    }

    const target = await db.property.findFirst({
      where: {
        companyId: ctx.companyId,
        OR: [{ id: key }, { slug: key.toLowerCase() }],
      },
    });

    if (!target) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    const allSlugs = await db.property.findMany({
      where: { id: { not: target.id }, slug: { not: null } },
      select: { slug: true },
    });
    const existingSet = new Set(
      allSlugs.map((s) => s.slug!.toLowerCase()).filter(Boolean)
    );

    const finalSlug = existingSet.has(requestedSlug)
      ? generateUniqueSlug(requestedSlug, existingSet)
      : requestedSlug;

    await db.property.updateMany({
      where: { id: target.id, companyId: ctx.companyId },
      data: { slug: finalSlug },
    });
    const updated = await db.property.findFirst({
      where: { id: target.id, companyId: ctx.companyId },
    });

    return NextResponse.json({
      success: true,
      slug: updated?.slug || finalSlug,
      propertyId: target.id,
    });
  } catch (err) {
    const guarded = handleTenantGuardError(err);
    if (guarded) return guarded;
    console.error("Error updating property slug:", err);
    return NextResponse.json({ error: "Failed to update property slug" }, { status: 500 });
  }
}
