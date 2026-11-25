import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { feedback, doneByName = "Sameer Khan", scheduleNext } = body;

    if (!feedback || !feedback.trim()) {
      return NextResponse.json(
        { error: "Activity feedback/outcome notes are required" },
        { status: 400 }
      );
    }

    const result = gharsetuStore.markCrmActivityDone(
      id,
      feedback.trim(),
      doneByName,
      scheduleNext
    );

    return NextResponse.json({
      success: true,
      activity: result.activity,
      nextActivity: result.nextActivity,
      message: result.nextActivity
        ? `Activity marked done and next ${result.nextActivity.type} scheduled!`
        : "Activity marked done successfully.",
    });
  } catch (error: any) {
    console.error("Failed to mark activity done:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}
