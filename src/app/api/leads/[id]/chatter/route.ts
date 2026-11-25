import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";
import { ChatterChannel, ChatterMessageType } from "@/types/real-estate";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const chatter = gharsetuStore.getChatterForLead(id);
    const activities = gharsetuStore.getCrmActivitiesForLead(id);

    return NextResponse.json({
      success: true,
      chatter,
      activities,
    });
  } catch (error) {
    console.error("Failed to fetch chatter:", error);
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
      type = "internal_note",
      channel = "internal",
      content,
      authorName = "Sameer Khan",
      authorRole = "SALES_AGENT",
      mentions: explicitMentions,
      metadata,
    } = body;

    if (!content || !content.trim()) {
      return NextResponse.json(
        { error: "Content is required" },
        { status: 400 }
      );
    }

    // Automatically parse @mentions if not explicitly provided
    let mentions = explicitMentions;
    if (!mentions || !Array.isArray(mentions)) {
      const matches = content.match(/@([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/g);
      mentions = matches ? matches.map((m: string) => m.substring(1).trim()) : [];
    }

    const newMsg = gharsetuStore.addChatterMessage({
      leadId: id,
      type: type as ChatterMessageType,
      channel: channel as ChatterChannel,
      content: content.trim(),
      authorName,
      authorRole,
      mentions,
      metadata,
    });

    return NextResponse.json({
      success: true,
      message: newMsg,
    });
  } catch (error) {
    console.error("Failed to post chatter message:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
