import { NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import {
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
} from "@/lib/tenant-guard";
import { PropertyStatus, PropertyType } from "@/types/real-estate";
import { generateUniqueSlug, normalizeEditableSlug } from "@/lib/utils/slugify";

const CreatePropertySchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    locality: z.string().trim().min(1, "Locality is required").max(120),
    city: z.string().trim().max(80).optional(),
    slug: z.string().trim().max(120).optional(),
    bhk: z.string().trim().max(32).optional(),
    price: z.union([z.number().nonnegative(), z.string().max(32)]).optional(),
    priceDisplay: z.string().max(64).optional(),
    sqft: z.union([z.number().nonnegative(), z.string().max(32)]).optional(),
    status: z.string().max(64).optional(),
    type: z.string().max(64).optional(),
    builder: z.string().max(120).optional(),
    possessionDate: z.string().max(64).optional(),
    imageUrl: z.string().max(500).optional(),
    reraNumber: z.string().max(64).optional(),
    amenities: z.array(z.string().max(80)).max(50).optional(),
    description: z.string().max(4000).optional(),
  })
  .strict();

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["properties:view_all", "properties:view_shared_only"]);

    const canViewAll = hasPermission(ctx.userRole, "properties:view_all");
    const dbProps = await db.property.findMany({
      where: {
        companyId: ctx.companyId,
        ...(canViewAll ? {} : { isShared: true }),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { company: { select: { name: true, reraId: true } } },
    });

    const properties = dbProps.map((p) => ({
      id: p.id,
      slug: p.slug || p.id,
      title: p.title,
      project: p.builder || p.title,
      locality: p.locality,
      city: p.city || "",
      bhk: p.bhk,
      sqft: p.carpetAreaSqft || 0,
      price: p.pricePaise ? Number(p.pricePaise) / 100 : 0,
      pricePaise: p.pricePaise ? Number(p.pricePaise) : undefined,
      priceDisplay: p.priceDisplay,
      status: (p.status || "Ready") as PropertyStatus,
      type: (p.type || "Apartment") as PropertyType,
      builder: p.builder || p.company?.name || "",
      featured: true,
      possessionDate: p.possessionDate || "",
      imageUrl: p.imageUrl || undefined,
      reraNumber: p.reraId || p.company?.reraId || "",
      amenities: p.amenities || [],
      description: p.description || "",
      tower: canViewAll ? p.tower || undefined : undefined,
      floor: canViewAll ? (p.floor ?? undefined) : undefined,
      unitNumber: canViewAll ? p.unitNumber || undefined : undefined,
      facing: p.facing || undefined,
      furnishing: p.furnishing || undefined,
      isShared: p.isShared,
      coBrokeSplit: p.coBrokeSplit || undefined,
    }));

    return NextResponse.json({ properties }, { status: 200 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch properties:", error);
    return NextResponse.json(
      { error: "Unable to load properties right now" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "properties:create");

    const rawBody = await req.json();
    const parsed = CreatePropertySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const dbExisting = await db.property.findMany({
      where: { slug: { not: null } },
      select: { slug: true },
    });
    const requestedSlug = body.slug ? normalizeEditableSlug(body.slug) : "";
    const slug = generateUniqueSlug(
      requestedSlug || body.title,
      dbExisting.map((r) => r.slug || ""),
      "property"
    );

    const created = await db.property.create({
      data: {
        companyId: ctx.companyId,
        slug,
        title: body.title,
        locality: body.locality,
        city: body.city ?? null,
        bhk: body.bhk || "2 BHK",
        pricePaise: body.price !== undefined ? BigInt(Math.round(Number(body.price) * 100)) : null,
        priceDisplay: body.priceDisplay || "₹0",
        carpetAreaSqft: body.sqft !== undefined ? Number(body.sqft) : null,
        status: body.status || "Ready",
        type: body.type || "Apartment",
        builder: body.builder ?? null,
        possessionDate: body.possessionDate ?? null,
        imageUrl: body.imageUrl ?? null,
        reraId: body.reraNumber ?? null,
        amenities: body.amenities || [],
        description: body.description ?? null,
      },
    });

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "property",
        entityId: created.id,
        action: "CREATE",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
      },
    });

    return NextResponse.json(
      {
        property: {
          id: created.id,
          slug: created.slug || created.id,
          title: created.title,
          project: created.builder || created.title,
          locality: created.locality,
          city: created.city || "",
          bhk: created.bhk,
          sqft: created.carpetAreaSqft || 0,
          price: created.pricePaise ? Number(created.pricePaise) / 100 : 0,
          priceDisplay: created.priceDisplay,
          status: (created.status || "Ready") as PropertyStatus,
          type: (created.type || "Apartment") as PropertyType,
          builder: created.builder || "",
          possessionDate: created.possessionDate || "",
          imageUrl: created.imageUrl || undefined,
          reraNumber: created.reraId || "",
          amenities: created.amenities,
          description: created.description || "",
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create property:", error);
    return NextResponse.json(
      { error: "Failed to create property listing" },
      { status: 500 }
    );
  }
}
