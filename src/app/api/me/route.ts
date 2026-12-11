import { NextResponse } from "next/server";
import db from "@/lib/db";
import { clearBuyerSessionCookie, getBuyerSession } from "@/lib/buyer-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getBuyerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const buyer = await db.buyer.findUnique({
      where: { id: session.buyerId },
      select: { id: true, name: true, phone: true },
    });

    if (!buyer) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        name: buyer.name,
        phone: buyer.phone,
        buyer: {
          id: buyer.id,
          name: buyer.name,
          phone: buyer.phone,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to fetch buyer session:", error);
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function DELETE() {
  await clearBuyerSessionCookie();
  return NextResponse.json({ success: true }, { status: 200 });
}
