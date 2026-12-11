import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import {
  PUBLIC_PROPERTY_STATUSES,
  resolvePublicPropertyTenant,
  toPublicPropertyDTO,
} from "@/lib/public-property-dto";
import { isUuid } from "@/lib/utils/slugify";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const tenant = await resolvePublicPropertyTenant(req);
    if (!tenant) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    const { slug } = await context.params;
    const key = decodeURIComponent(slug).trim();

    const dbProp = await db.property.findFirst({
      where: {
        companyId: tenant.id,
        status: { in: PUBLIC_PROPERTY_STATUSES },
        ...(isUuid(key)
          ? { OR: [{ id: key }, { slug: key.toLowerCase() }] }
          : { OR: [{ slug: key.toLowerCase() }, { id: key }] }),
      },
      select: {
        id: true,
        slug: true,
        title: true,
        locality: true,
        city: true,
        bhk: true,
        carpetAreaSqft: true,
        pricePaise: true,
        priceDisplay: true,
        status: true,
        type: true,
        builder: true,
        possessionDate: true,
        imageUrl: true,
        reraId: true,
        amenities: true,
        description: true,
        facing: true,
        furnishing: true,
        company: { select: { name: true, reraId: true } },
      },
    });

    if (!dbProp) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    return NextResponse.json({ property: toPublicPropertyDTO(dbProp) });
  } catch (err) {
    console.error("Error resolving public property:", err);
    return NextResponse.json({ error: "Failed to load property" }, { status: 500 });
  }
}
