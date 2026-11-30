import { NextRequest } from "next/server";
import twilio from "twilio";

export async function POST(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const targetPhone = searchParams.get("targetPhone");
  const callerId = process.env.TWILIO_PHONE_NUMBER || "";

  const response = new twilio.twiml.VoiceResponse();

  if (!targetPhone) {
    response.say("Sorry, no target customer phone number was provided. Goodbye.");
    response.hangup();
  } else {
    response.say(
      { voice: "Polly.Aditi", language: "en-IN" },
      "Connecting you to the prospective buyer. Please stay on the line."
    );

    const dial = response.dial({
      callerId: callerId,
      record: "record-from-answer-dual",
      timeLimit: 3600, // 60 mins limit
    });
    dial.number(targetPhone);
  }

  return new Response(response.toString(), {
    headers: { "Content-Type": "text/xml" },
  });
}

export async function GET(req: NextRequest) {
  return POST(req);
}
