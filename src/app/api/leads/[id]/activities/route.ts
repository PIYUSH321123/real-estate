import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";
import { CrmActivityType } from "@/types/real-estate";

const VALID_TYPES: CrmActivityType[] = [
  "Call",
  "Site Visit",
  "Send WhatsApp Brochure",
  "Document Collection",
];

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const activities = gharsetuStore.getCrmActivitiesForLead(id);
    return NextResponse.json({
      success: true,
      activities,
    });
  } catch (error) {
    console.error("Failed to fetch activities:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const {
      type = "Call",
      summary,
      dueDate,
      assignedToName = "Sameer Khan",
    } = body;

    if (!summary || summary.trim().length < 3) {
      return NextResponse.json(
        { error: "Summary must be at least 3 characters long" },
        { status: 400 }
      );
    }

    if (!dueDate) {
      return NextResponse.json(
        { error: "Due date is required" },
        { status: 400 }
      );
    }

    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json(
        { error: `Invalid activity type. Allowed: ${VALID_TYPES.join(", ")}` },
        { status: 400 }
      );
    }

    const activity = gharsetuStore.addCrmActivity({
      leadId: id,
      type,
      summary: summary.trim(),
      dueDate,
      assignedToName,
    });

    return NextResponse.json({
      success: true,
      activity,
    });
  } catch (error) {
    console.error("Failed to schedule activity:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
