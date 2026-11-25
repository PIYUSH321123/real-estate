import { NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";

export async function POST() {
  try {
    const result = gharsetuStore.evaluateAutomationRules();
    return NextResponse.json({
      success: true,
      message: `Automation rules evaluated. ${result.newTasksCreated} new revival tasks created.`,
      result,
    });
  } catch (error) {
    console.error("Failed to evaluate automation rules:", error);
    return NextResponse.json(
      { success: false, error: "Failed to evaluate automation rules" },
      { status: 500 }
    );
  }
}
