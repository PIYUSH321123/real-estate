import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { PropertyStatus, PropertyType } from "@/types/real-estate";
import { generateUniqueSlug, normalizeEditableSlug } from "@/lib/utils/slugify";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    const dbProps = await db.property.findMany({
      where: ctx ? { companyId: ctx.companyId } : undefined,
      orderBy: { createdAt: "desc" },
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
      tower: p.tower || undefined,
      floor: p.floor ?? undefined,
      unitNumber: p.unitNumber || undefined,
      facing: p.facing || undefined,
      furnishing: p.furnishing || undefined,
      isShared: p.isShared,
      coBrokeSplit: p.coBrokeSplit || undefined,
    }));

    return NextResponse.json({ properties }, { status: 200 });
  } catch (error) {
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

    const body = await req.json();
    if (!body.title || !body.locality) {
      return NextResponse.json(
        { error: "Title and locality are required" },
        { status: 400 }
      );
    }

    const dbExisting = await db.property.findMany({
      where: { slug: { not: null } },
      select: { slug: true },
    });
    const requestedSlug = body.slug ? normalizeEditableSlug(String(body.slug)) : "";
    const slug = generateUniqueSlug(
      requestedSlug || String(body.title),
      dbExisting.map((r) => r.slug || ""),
      "property"
    );

    const created = await db.property.create({
      data: {
        companyId: ctx.companyId,
        slug,
        title: String(body.title).trim(),
        locality: String(body.locality).trim(),
        city: body.city ? String(body.city).trim() : null,
        bhk: body.bhk ? String(body.bhk) : "2 BHK",
        pricePaise: body.price ? BigInt(Math.round(Number(body.price) * 100)) : null,
        priceDisplay: String(body.priceDisplay || "₹0"),
        carpetAreaSqft: body.sqft ? Number(body.sqft) : null,
        status: String(body.status || "Ready"),
        type: String(body.type || "Apartment"),
        builder: body.builder ? String(body.builder) : null,
        possessionDate: body.possessionDate ? String(body.possessionDate) : null,
        imageUrl: body.imageUrl ? String(body.imageUrl) : null,
        reraId: body.reraNumber ? String(body.reraNumber) : null,
        amenities: Array.isArray(body.amenities) ? body.amenities : [],
        description: body.description ? String(body.description) : null,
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
    console.error("Failed to create property:", error);
    return NextResponse.json(
      { error: "Failed to create property listing" },
      { status: 500 }
    );
  }
}
