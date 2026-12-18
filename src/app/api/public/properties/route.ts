import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { checkScopedRateLimit, extractTrustedClientIp } from "@/lib/rate-limit";
import {
  PUBLIC_PROPERTY_STATUSES,
  resolvePublicPropertyTenant,
  toPublicPropertyDTO,
} from "@/lib/public-property-dto";

export async function GET(req: NextRequest) {
  try {
    const ipAddress = extractTrustedClientIp((name) => req.headers.get(name));
    const rate = await checkScopedRateLimit({
      scope: "public_properties_get",
      key: ipAddress,
      ipAddress,
      maxAttempts: 60,
      windowMinutes: 1,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds || 60) } }
      );
    }

    const tenant = await resolvePublicPropertyTenant(req);
    if (!tenant) {
      return NextResponse.json(
        { error: "Company slug or valid tenant host is required." },
        { status: 404 }
      );
    }

    const dbProps = await db.property.findMany({
      where: {
        companyId: tenant.id,
        status: { in: PUBLIC_PROPERTY_STATUSES },
      },
      orderBy: { createdAt: "desc" },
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

    return NextResponse.json(
      { properties: dbProps.map(toPublicPropertyDTO) },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to fetch public properties:", error);
    return NextResponse.json(
      { error: "Unable to load properties right now" },
      { status: 500 }
    );
  }
}
