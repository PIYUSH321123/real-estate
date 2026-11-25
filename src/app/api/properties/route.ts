import { NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";
import { INITIAL_PROPERTIES } from "@/lib/mock/gharsetu";
import { SITE_CONFIG } from "@/config/site-config";

const LEGACY_IDS = new Set(["prop-1", "prop-2", "prop-3", "prop-4", "prop-5", "prop-6"]);
const SEED_BY_ID = new Map(INITIAL_PROPERTIES.map((p) => [p.id, p]));

export async function GET() {
  try {
    const properties = gharsetuStore.properties
      .filter((p) => p && !LEGACY_IDS.has(p.id))
      .map((p) => {
        const seed = SEED_BY_ID.get(p.id);
        const slug = seed?.slug || p.slug || p.id;
        return {
          ...p,
          slug,
          imageUrl: seed?.imageUrl || p.imageUrl || `/properties/${slug}-1.jpg`,
          reraNumber:
            p.reraNumber ||
            SITE_CONFIG.rera.propertyIds[slug] ||
            SITE_CONFIG.rera.number,
        };
      });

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
    const body = await req.json();
    if (!body.title || !body.locality) {
      return NextResponse.json(
        { error: "Title and locality are required" },
        { status: 400 }
      );
    }

    const newProperty = gharsetuStore.addProperty({
      title: body.title,
      project: body.project || body.title,
      locality: body.locality,
      city: body.city || "Pune",
      bhk: body.bhk || "2 BHK",
      sqft: Number(body.sqft) || 1000,
      price: Number(body.price) || 8500000,
      priceDisplay: body.priceDisplay || "₹85 L",
      status: body.status || "Ready",
      type: body.type || "Apartment",
      builder: body.builder || "Gharsetu Direct",
      featured: body.featured ?? true,
      possessionDate: body.possessionDate || "Immediate",
      imageUrl: body.imageUrl || "/properties/skyline-1.jpg",
      reraNumber: body.reraNumber || "P52100099881",
      amenities: body.amenities || ["Parking", "Lift", "Power Backup"],
      description: body.description || `${body.bhk || "2 BHK"} in ${body.locality} with modern amenities.`,
    });

    return NextResponse.json({ property: newProperty }, { status: 201 });
  } catch (error) {
    console.error("Failed to create property:", error);
    return NextResponse.json(
      { error: "Failed to create property listing" },
      { status: 500 }
    );
  }
}
