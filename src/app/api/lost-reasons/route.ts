import { NextResponse } from "next/server";
import db from "@/lib/db";
import { CANONICAL_LOST_REASONS } from "@/types/real-estate";

export async function GET() {
  try {
    const dbReasons = await db.lostReason.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: "asc" },
    });

    const lostReasons =
      dbReasons.length > 0
        ? dbReasons
        : CANONICAL_LOST_REASONS.map((r, idx) => ({
            id: `lost-reason-${r.code}`,
            code: r.code,
            label: r.label,
            description: r.description,
            isActive: true,
            displayOrder: idx + 1,
          }));

    return NextResponse.json({ success: true, lostReasons });
  } catch (error) {
    console.error("Failed to fetch lost reasons:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
