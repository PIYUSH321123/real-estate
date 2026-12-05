import { NextRequest, NextResponse } from "next/server";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.toLowerCase();
    const locality = searchParams.get("locality")?.toLowerCase();
    const bhk = searchParams.get("bhk")?.toLowerCase();
    const status = searchParams.get("status");
    const minPrice = searchParams.get("minPrice") ? Number(searchParams.get("minPrice")) : null;
    const maxPrice = searchParams.get("maxPrice") ? Number(searchParams.get("maxPrice")) : null;

    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);
    let results = bootstrap.properties;

    if (q) {
      results = results.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.locality.toLowerCase().includes(q) ||
          (p.builder && p.builder.toLowerCase().includes(q)) ||
          (p.reraNumber && p.reraNumber.toLowerCase().includes(q))
      );
    }
    if (locality) results = results.filter((p) => p.locality.toLowerCase().includes(locality));
    if (bhk) results = results.filter((p) => p.bhk.toLowerCase().includes(bhk));
    if (status && status !== "all") results = results.filter((p) => p.status === status);
    if (minPrice !== null) results = results.filter((p) => p.price >= minPrice);
    if (maxPrice !== null) results = results.filter((p) => p.price <= maxPrice);

    return NextResponse.json({ success: true, total: results.length, properties: results });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to fetch properties" },
      { status: 500 }
    );
  }
}
