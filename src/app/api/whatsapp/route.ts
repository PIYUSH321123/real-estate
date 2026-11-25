import { NextRequest, NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const leadId = searchParams.get("leadId")

    const leads = gharsetuStore.leads
    if (leadId) {
      const lead = leads.find((l) => l.id === leadId)
      const activities = gharsetuStore.activities.filter(
        (a) => a.leadId === leadId && (a.type === "whatsapp" || a.type === "form")
      )
      return NextResponse.json({ success: true, lead, activities })
    }

    return NextResponse.json({
      success: true,
      threadsCount: leads.length,
      leads: leads.map((l) => ({
        id: l.id,
        name: l.name,
        mobile: l.mobile,
        locality: l.locality,
        bhk: l.bhk,
        budget: l.budgetDisplay,
        status: l.status,
      })),
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch WhatsApp conversations" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { leadId, message, attachmentType, attachmentTitle } = body

    if (!leadId || !message) {
      return NextResponse.json(
        { success: false, error: "leadId and message are required" },
        { status: 400 }
      )
    }

    const activity = gharsetuStore.addActivity({
      leadId,
      type: "whatsapp",
      title: attachmentType ? `WhatsApp ${attachmentType} Dispatched` : "WhatsApp Message Sent",
      description: attachmentTitle ? `${message} [Attachment: ${attachmentTitle}]` : message,
      createdByName: "Sameer Khan",
    })

    return NextResponse.json({
      success: true,
      messageId: `wamid.${Date.now()}`,
      status: "delivered",
      activity,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to dispatch WhatsApp message" },
      { status: 500 }
    )
  }
}
