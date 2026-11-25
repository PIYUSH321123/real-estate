import { NextRequest, NextResponse } from "next/server"
import { gharsetuStore } from "@/lib/mock/store"

export async function GET(req: NextRequest) {
  try {
    const callActivities = gharsetuStore.activities.filter((a) => a.type === "call")
    return NextResponse.json({
      success: true,
      totalCalls: callActivities.length,
      calls: callActivities,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch call logs" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { leadId, phone, outcome, notes, duration = "2m 15s" } = body

    if (!outcome) {
      return NextResponse.json(
        { success: false, error: "outcome is required" },
        { status: 400 }
      )
    }

    const targetLead = leadId ? gharsetuStore.leads.find((l) => l.id === leadId) : null

    if (targetLead && outcome === "Site Visit Booked") {
      gharsetuStore.updateLeadStatus(targetLead.id, "Site visit scheduled")
    }

    const activity = gharsetuStore.addActivity({
      leadId: leadId || "unknown",
      type: "call",
      title: `Call Logged - ${outcome}`,
      description: `Duration: ${duration}. Notes: ${notes || "Completed via Telecalling Dialler."}`,
      createdByName: "Sameer Khan",
    })

    return NextResponse.json({
      success: true,
      callId: `call-${Date.now()}`,
      activity,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to log call outcome" },
      { status: 500 }
    )
  }
}
