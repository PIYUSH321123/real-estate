import { NextRequest, NextResponse } from "next/server";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";
import { matchLeadsForProperty } from "@/lib/services/property-matching";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);
    const property = bootstrap.properties.find((p) => p.id === id);

    if (!property) {
      return NextResponse.json({ success: false, error: "Property not found" }, { status: 404 });
    }

    const matches = matchLeadsForProperty(property, bootstrap.leads);

    return NextResponse.json({
      success: true,
      propertyId: property.id,
      propertyTitle: property.title,
      totalMatchedBuyers: matches.length,
      matches,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to match buyers" },
      { status: 500 }
    );
  }
}
