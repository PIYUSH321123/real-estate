import { NextRequest, NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"
import { DocumentItem } from "@/types/real-estate"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const dealName = searchParams.get("dealName")
    const status = searchParams.get("status")

    let docs = gharsetuStore.documents

    if (dealName) {
      docs = docs.filter((d) => d.dealName.toLowerCase() === dealName.toLowerCase())
    }
    if (status) {
      docs = docs.filter((d) => d.status.toLowerCase() === status.toLowerCase())
    }

    return NextResponse.json({
      success: true,
      documents: docs,
      totalCount: docs.length,
      verifiedCount: docs.filter(
        (d) => d.status === "Verified" || d.status === "Received" || d.status === "Signed"
      ).length,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch document checklists" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { dealName, docTitle, requiredFor = "Legal & Registration" } = body

    if (!dealName || !docTitle) {
      return NextResponse.json(
        { success: false, error: "Missing dealName or docTitle" },
        { status: 400 }
      )
    }

    const newDoc = gharsetuStore.addDocument({
      dealName,
      docTitle,
      status: "Missing",
      note: "Dispatched secure mobile upload link via WhatsApp",
      requiredFor,
    })

    gharsetuStore.addNotification({
      userName: "Sameer Khan",
      type: "document",
      title: "Document Request Dispatched",
      message: `Generated 1-tap WhatsApp camera upload link for ${docTitle} (${dealName}).`,
      linkUrl: `/c/gharsetu/dashboard/documents`,
      isRead: false,
      severity: "info",
    })

    return NextResponse.json({
      success: true,
      document: newDoc,
      uploadUrl: `https://crm.gharsetu.in/u/${newDoc.id}?deal=${encodeURIComponent(dealName)}`,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to create document request" },
      { status: 500 }
    )
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const { id, status, note } = body

    if (!id || !status) {
      return NextResponse.json(
        { success: false, error: "Missing id or status" },
        { status: 400 }
      )
    }

    gharsetuStore.updateDocumentStatus(id, status as DocumentItem["status"], note)

    return NextResponse.json({
      success: true,
      message: `Document status updated to ${status}`,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to update document status" },
      { status: 500 }
    )
  }
}
