import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";
import { UserRole } from "@/types/real-estate";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { action, snoozePreset, actorName = "Sameer Khan", actorRole = "SALES_AGENT" } = body;

    const existing = gharsetuStore.followUps.find((t) => t.id === id);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Task not found" },
        { status: 404 }
      );
    }

    if (action === "complete") {
      const completed = gharsetuStore.completeTask(
        id,
        actorName,
        actorRole as UserRole
      );
      return NextResponse.json({ success: true, data: completed });
    }

    if (action === "snooze") {
      const snoozed = gharsetuStore.snoozeTask(id, snoozePreset || "tomorrow", actorName);
      return NextResponse.json({ success: true, data: snoozed });
    }

    // Default update (e.g. reassign agent)
    if (body.agentName) {
      existing.agentName = body.agentName;
      gharsetuStore.updateFollowUps([...gharsetuStore.followUps]);
      return NextResponse.json({ success: true, data: existing });
    }

    return NextResponse.json(
      { success: false, error: "Invalid action. Use 'complete' or 'snooze'." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Failed to update task:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
