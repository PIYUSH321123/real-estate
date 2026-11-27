import { NextRequest, NextResponse } from "next/server";
import { store } from "@/lib/mock/store";
import { matchLeadsForProperty } from "@/lib/services/property-matching";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const property = store.properties.find((p) => p.id === id);

    if (!property) {
      return NextResponse.json(
        { success: false, error: "Property not found" },
        { status: 404 }
      );
    }

    const matches = matchLeadsForProperty(property, store.leads);

    return NextResponse.json({
      success: true,
      propertyId: property.id,
      propertyTitle: property.title,
      totalMatchedBuyers: matches.length,
      matches,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to match buyers" },
      { status: 500 }
    );
  }
}
