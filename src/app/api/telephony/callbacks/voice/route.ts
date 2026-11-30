import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const leadId = searchParams.get("leadId");
    const companyId = searchParams.get("companyId");

    // Twilio sends application/x-www-form-urlencoded
    const formData = await req.formData();
    const callSid = formData.get("CallSid")?.toString();
    const callStatus = formData.get("CallStatus")?.toString(); // completed, busy, no-answer, failed
    const durationSec = formData.get("CallDuration")?.toString() || "0";
    const recordingUrl = formData.get("RecordingUrl")?.toString();

    console.log(`[Twilio Call Callback] CallSid: ${callSid}, Status: ${callStatus}, Duration: ${durationSec}s`);

    if (leadId) {
      const minutes = Math.floor(parseInt(durationSec) / 60);
      const seconds = parseInt(durationSec) % 60;
      const durationFormatted = `${minutes}m ${seconds}s`;

      await db.crmActivity.create({
        data: {
          leadId,
          type: "call",
          summary: `Call ${callStatus === "completed" ? "Completed" : "Not Answered"} (${durationFormatted})`,
          dueDate: new Date(),
          status: "done",
          assignedToName: "Telephony Gateway",
          doneAt: new Date(),
          doneByName: "Twilio Telephony",
          feedback: recordingUrl
            ? `Duration: ${durationFormatted}. Recording: ${recordingUrl}`
            : `Status: ${callStatus}. Duration: ${durationFormatted}.`,
        },
      });

      // Also create a chatter message on the lead timeline
      await db.chatterMessage.create({
        data: {
          leadId,
          authorName: "Twilio Telephony",
          authorRole: "SYSTEM",
          channel: "voice",
          type: "call",
          content: `📞 Call outcome: ${callStatus} (Duration: ${durationFormatted}). ${
            recordingUrl ? `[Listen to Recording](${recordingUrl})` : ""
          }`,
        },
      });
    }

    return NextResponse.json({ received: true });
  } catch (error: any) {
    console.error("[Twilio Callback Error]:", error);
    return NextResponse.json({ received: true, error: error.message });
  }
}
