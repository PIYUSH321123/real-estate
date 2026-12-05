import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const split = searchParams.get("split");

    let listings = await db.coBrokingListing.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { createdAt: "desc" },
    });

    if (status) {
      listings = listings.filter((l) => l.agreementStatus === status || l.status === status);
    }
    if (split) {
      listings = listings.filter((l) => l.commissionSplit === split);
    }

    return NextResponse.json({
      success: true,
      listings,
      total: listings.length,
    });
  } catch (error) {
    console.error("Failed to fetch co-broking listings:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch co-broking listings" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    const { title, locality, type, priceDisplay, commissionSplit, sharedByAgent } = body;

    if (!title || !locality || !priceDisplay) {
      return NextResponse.json(
        { success: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    const newListing = await db.coBrokingListing.create({
      data: {
        companyId: ctx.companyId,
        title: String(title),
        locality: String(locality),
        type: String(type || "Apartment"),
        priceDisplay: String(priceDisplay),
        commissionSplit: String(commissionSplit || "50/50"),
        sharedByAgent: String(sharedByAgent || ctx.userName),
        status: "Available",
        agreementStatus: "Waiting for partner",
      },
    });

    await db.notification.create({
      data: {
        companyId: ctx.companyId,
        userName: ctx.userName,
        type: "match",
        title: "Co-broking Listing Added",
        message: `${title} is now active in the network pool with ${newListing.commissionSplit} split.`,
        linkUrl: "/co-broking",
        severity: "info",
      },
    });

    return NextResponse.json({ success: true, listing: newListing }, { status: 201 });
  } catch (error) {
    console.error("Failed to create co-broking listing:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create co-broking listing" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    const { id, agreementStatus } = body;

    if (!id || !agreementStatus) {
      return NextResponse.json(
        { success: false, error: "Missing listing id or agreementStatus" },
        { status: 400 }
      );
    }

    await db.coBrokingListing.updateMany({
      where: { id: String(id), companyId: ctx.companyId },
      data: {
        agreementStatus: String(agreementStatus),
        status: agreementStatus === "Signed by both" ? "Signed" : undefined,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to update co-broking agreement:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update co-broking agreement" },
      { status: 500 }
    );
  }
}
