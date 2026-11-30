import { NextRequest, NextResponse } from "next/server";
import { AiVoiceQualificationEngine, ExtractedBantEntities } from "@/lib/services/ai-voice-qualification";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      personaId = "aditi-hindi",
      language = "Hindi",
      userMessage,
      history = [],
      existingEntities = {},
      leadId,
      companyId,
    } = body;

    if (!userMessage) {
      return NextResponse.json(
        { success: false, error: "userMessage is required" },
        { status: 400 }
      );
    }

    // 1. Extract BANT entities
    const entities: ExtractedBantEntities = AiVoiceQualificationEngine.extractEntities(
      userMessage,
      existingEntities
    );

    // 2. Generate persona-aligned spoken response
    const aiResponse = AiVoiceQualificationEngine.generateResponse(
      {
        personaId,
        language,
        userMessage,
        history,
        leadId,
        companyId,
      },
      entities
    );

    // 3. Optional persistence if linked to a live Supabase Lead
    if (leadId && companyId && entities.isQualified) {
      await AiVoiceQualificationEngine.persistQualificationOutcome(
        leadId,
        companyId,
        entities,
        `User: ${userMessage} | AI: ${aiResponse}`
      );
    }

    return NextResponse.json({
      success: true,
      aiResponse,
      entities,
      timestamp: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    });
  } catch (error: any) {
    console.error("[AI Voice Simulate Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to process turn" },
      { status: 500 }
    );
  }
}
