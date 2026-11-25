import { NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";

export async function GET() {
  try {
    const lostReasons = gharsetuStore.getLostReasons();
    return NextResponse.json({
      success: true,
      lostReasons,
    });
  } catch (error) {
    console.error("Failed to fetch lost reasons:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
