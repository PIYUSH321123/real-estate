import { NextRequest, NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"
import { CoBrokingListing } from "@/types/real-estate"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const status = searchParams.get("status")
    const split = searchParams.get("split")

    let listings = gharsetuStore.coBrokingListings

    if (status) {
      listings = listings.filter((l) => l.agreementStatus === status)
    }
    if (split) {
      listings = listings.filter((l) => l.commissionSplit === split)
    }

    return NextResponse.json({
      success: true,
      listings,
      total: listings.length,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch co-broking listings" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { title, locality, type, priceDisplay, commissionSplit, sharedByAgent = "Sameer Khan" } = body

    if (!title || !locality || !priceDisplay) {
      return NextResponse.json(
        { success: false, error: "Missing required fields" },
        { status: 400 }
      )
    }

    const newListing = gharsetuStore.addCoBrokingListing({
      title,
      locality,
      type: type || "3 BHK",
      priceDisplay,
      commissionSplit: commissionSplit || "50/50",
      sharedByAgent,
      status: "Available",
      agreementStatus: "Waiting for partner",
    })

    gharsetuStore.addNotification({
      userName: "Sameer Khan",
      type: "match",
      title: "Co-broking Listing Added",
      message: `${title} is now active in the network pool with ${newListing.commissionSplit} split.`,
      linkUrl: `/c/gharsetu/dashboard/co-broking`,
      isRead: false,
      severity: "info",
    })

    return NextResponse.json({
      success: true,
      listing: newListing,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to create co-broking listing" },
      { status: 500 }
    )
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const { id, agreementStatus } = body

    if (!id || !agreementStatus) {
      return NextResponse.json(
        { success: false, error: "Missing id or agreementStatus" },
        { status: 400 }
      )
    }

    gharsetuStore.updateCoBrokingAgreement(id, agreementStatus)

    return NextResponse.json({
      success: true,
      message: `Agreement updated to ${agreementStatus}`,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to update co-broking agreement" },
      { status: 500 }
    )
  }
}
