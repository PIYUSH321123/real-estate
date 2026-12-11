import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import { handleTenantGuardError, requireAnyPermission } from "@/lib/tenant-guard";
import { toJsonSafe } from "@/lib/serialize";
import { PropertyStatus, PropertyType } from "@/types/real-estate";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["properties:view_all", "properties:view_shared_only"]);

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    const locality = searchParams.get("locality")?.trim();
    const bhk = searchParams.get("bhk")?.trim();
    const status = searchParams.get("status");
    const minPrice = searchParams.get("minPrice") ? Number(searchParams.get("minPrice")) : null;
    const maxPrice = searchParams.get("maxPrice") ? Number(searchParams.get("maxPrice")) : null;
    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "50", 10) || 50;
    const limit = Math.min(100, Math.max(1, rawLimit));
    const skip = (page - 1) * limit;

    const canViewAll = hasPermission(ctx.userRole, "properties:view_all");
    const where = {
      companyId: ctx.companyId,
      ...(canViewAll ? {} : { isShared: true }),
      ...(locality ? { locality: { contains: locality, mode: "insensitive" as const } } : {}),
      ...(bhk ? { bhk: { contains: bhk, mode: "insensitive" as const } } : {}),
      ...(status && status !== "all" ? { status } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" as const } },
              { locality: { contains: q, mode: "insensitive" as const } },
              { builder: { contains: q, mode: "insensitive" as const } },
              { reraId: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [dbProps, total] = await Promise.all([
      db.property.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip,
      }),
      db.property.count({ where }),
    ]);

    let results = dbProps.map((p) => ({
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
      builder: p.builder || "",
      reraNumber: p.reraId || "",
      isShared: p.isShared,
    }));

    if (minPrice !== null) results = results.filter((p) => p.price >= minPrice);
    if (maxPrice !== null) results = results.filter((p) => p.price <= maxPrice);

    return NextResponse.json(
      toJsonSafe({
        success: true,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        properties: results,
      })
    );
  } catch (error: unknown) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to fetch properties" },
      { status: 500 }
    );
  }
}
