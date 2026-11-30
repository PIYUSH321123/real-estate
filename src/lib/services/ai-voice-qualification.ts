import db from "@/lib/db";
import { toE164 } from "@/lib/utils/phone-normalize";

export interface DialogueTurn {
  speaker: "ai" | "user";
  text: string;
  time?: string;
}

export interface ExtractedBantEntities {
  bhk?: string;
  locality?: string;
  budget?: string;
  purpose?: string;
  timeline?: string;
  loanNeeded?: string;
  siteVisitSlot?: string;
  score: number;
  isQualified: boolean;
  recommendedAction: "Schedule Site Visit" | "Send WhatsApp Brochure" | "Follow-up Next Week" | "Disqualify";
}

export interface VoiceSimulationParams {
  personaId: string;
  language: string;
  userMessage: string;
  history: DialogueTurn[];
  leadId?: string;
  companyId?: string;
  activeProperties?: string[];
}

export class AiVoiceQualificationEngine {
  /**
   * Evaluates conversational dialogue and extracts structured BANT qualification entities
   */
  static extractEntities(text: string, existing: Partial<ExtractedBantEntities> = {}): ExtractedBantEntities {
    const lower = text.toLowerCase();
    const result: ExtractedBantEntities = {
      bhk: existing.bhk || undefined,
      locality: existing.locality || undefined,
      budget: existing.budget || undefined,
      purpose: existing.purpose || undefined,
      timeline: existing.timeline || undefined,
      loanNeeded: existing.loanNeeded || undefined,
      siteVisitSlot: existing.siteVisitSlot || undefined,
      score: existing.score || 40,
      isQualified: false,
      recommendedAction: "Follow-up Next Week",
    };

    // 1. Detect BHK
    if (lower.includes("1 bhk") || lower.includes("1bhk") || lower.includes("one bhk")) result.bhk = "1 BHK";
    else if (lower.includes("2 bhk") || lower.includes("2bhk") || lower.includes("two bhk")) result.bhk = "2 BHK";
    else if (lower.includes("3 bhk") || lower.includes("3bhk") || lower.includes("three bhk")) result.bhk = "3 BHK";
    else if (lower.includes("4 bhk") || lower.includes("villa") || lower.includes("bungalow")) result.bhk = "4 BHK Villa";
    else if (lower.includes("plot") || lower.includes("land")) result.bhk = "Residential Plot";
    else if (lower.includes("shop") || lower.includes("commercial") || lower.includes("office")) result.bhk = "Commercial Shop";

    // 2. Detect Locality
    if (lower.includes("baner")) result.locality = "Baner";
    else if (lower.includes("wakad")) result.locality = "Wakad";
    else if (lower.includes("hinjewadi")) result.locality = "Hinjewadi";
    else if (lower.includes("kharadi")) result.locality = "Kharadi";
    else if (lower.includes("hadapsar")) result.locality = "Hadapsar";
    else if (lower.includes("lonavala") || lower.includes("khandala")) result.locality = "Lonavala";

    // 3. Detect Budget (Crore / Lakh)
    const crMatch = text.match(/(\d+(\.\d+)?)\s*(cr|crore|karod)/i);
    const lakhMatch = text.match(/(\d+(\.\d+)?)\s*(l|lac|lakh)/i);
    if (crMatch) {
      result.budget = `₹${crMatch[1]} Cr`;
    } else if (lakhMatch) {
      result.budget = `₹${lakhMatch[1]} L`;
    }

    // 4. Purpose (Self-Use vs Investment)
    if (lower.includes("family") || lower.includes("rahenge") || lower.includes("self") || lower.includes("rehna")) {
      result.purpose = "Self-Use (End User)";
    } else if (lower.includes("invest") || lower.includes("rent") || lower.includes("rental") || lower.includes("kiraya")) {
      result.purpose = "Investment / Rental Yield";
    }

    // 5. Timeline / Possession
    if (lower.includes("immediate") || lower.includes("ready") || lower.includes("turant") || lower.includes("jaldi")) {
      result.timeline = "Ready to Move (Immediate)";
    } else if (lower.includes("under construction") || lower.includes("next year") || lower.includes("2026") || lower.includes("2027")) {
      result.timeline = "Under Construction (1-2 Years)";
    } else if (lower.includes("dekh raha") || lower.includes("exploring") || lower.includes("just checking")) {
      result.timeline = "Exploring / > 6 Months";
    }

    // 6. Financing / Home Loan
    if (lower.includes("loan") || lower.includes("emi") || lower.includes("bank")) {
      result.loanNeeded = "Yes (Bank Home Loan)";
    } else if (lower.includes("cash") || lower.includes("self funded") || lower.includes("downpayment ready")) {
      result.loanNeeded = "No (Self-Funded)";
    }

    // 7. Site Visit Intent
    if (lower.includes("saturday") || lower.includes("shanivar")) {
      result.siteVisitSlot = "Saturday 11:30 AM";
    } else if (lower.includes("sunday") || lower.includes("ravivar")) {
      result.siteVisitSlot = "Sunday 3:00 PM";
    } else if (lower.includes("weekend") || lower.includes("visit") || lower.includes("aunga") || lower.includes("dekhne")) {
      result.siteVisitSlot = "This Weekend";
    }

    // Compute Qualification Score (BANT Model)
    let score = 25; // Base score for having an active conversation
    if (result.bhk) score += 15;
    if (result.locality) score += 15;
    if (result.budget) score += 15;
    if (result.purpose) score += 10;
    if (result.timeline && result.timeline.includes("Ready")) score += 10;
    if (result.siteVisitSlot) score += 15;

    result.score = Math.min(100, score);
    result.isQualified = result.score >= 70;

    if (result.siteVisitSlot) {
      result.recommendedAction = "Schedule Site Visit";
    } else if (result.isQualified) {
      result.recommendedAction = "Schedule Site Visit";
    } else if (result.budget && result.bhk) {
      result.recommendedAction = "Send WhatsApp Brochure";
    } else {
      result.recommendedAction = "Follow-up Next Week";
    }

    return result;
  }

  /**
   * Generates next natural spoken conversational turn
   */
  static generateResponse(params: VoiceSimulationParams, entities: ExtractedBantEntities): string {
    const text = params.userMessage.toLowerCase();
    const isHindi = params.language === "Hindi" || params.language.includes("Hinglish");

    // Objection Handling: Budget Constraint
    if (text.includes("kam budget") || text.includes("expensive") || text.includes("mehenga") || text.includes("price high")) {
      return isHindi
        ? "Main samajh sakti hoon! Hamare paas builder ka 10:90 flexible payment plan aur attractive spot discount bhi chal raha hai jisme monthly burden kam ho jata hai. Kya main exact payment breakdown WhatsApp par share karoon?"
        : "I completely understand! We currently have a 10:90 construction-linked payment plan and special pre-launch festive pricing. Would you like me to WhatsApp the detailed cost sheet?";
    }

    // Objection Handling: Busy / Not right time
    if (text.includes("busy") || text.includes("baad mein") || text.includes("meeting") || text.includes("drive")) {
      return isHindi
        ? "Ji bilkul! Main aapko disturb nahi karungi. Main property ki PDF brochure WhatsApp kar deti hoon. Kya aaj shaam 6 baje ya kal subah 11 baje baat karna convenient hoga?"
        : "Certainly, I won't take your time right now. I will WhatsApp you the high-resolution brochure right away. Could I schedule a quick follow-up for 6:00 PM today?";
    }

    // Site Visit Scheduling Turn
    if (entities.siteVisitSlot || text.includes("visit") || text.includes("dekhna") || text.includes("site")) {
      return isHindi
        ? `Bahut badhiya! Maine aapka slot ${entities.siteVisitSlot || "aane wale Saturday"} ke liye tentatively mark kar diya hai. Hamari team aapke liye complimentary cab pickup arrange karegi. Kya location pin WhatsApp kar doon?`
        : `Excellent! I have tentatively blocked your walkthrough for ${entities.siteVisitSlot || "this Saturday"}. Our project sales manager will personally host you. Shall I send the Google Maps pin via WhatsApp?`;
    }

    // Property Matching Turn
    if (entities.bhk && entities.locality) {
      return isHindi
        ? `Shandar! ${entities.locality} mein hamare paas ${entities.bhk} ke exclusive options available hain ${entities.budget ? `aapke ${entities.budget} budget mein` : "prime location par"}. Kya aap end-use family ke liye plan kar rahe hain ya investment purpose hai?`
        : `Great choice! We have high-demand ${entities.bhk} inventory in ${entities.locality} ${entities.budget ? `matching your ${entities.budget} budget` : ""}. Are you planning for personal family residence or rental investment?`;
    }

    // Default conversational continuation
    return isHindi
      ? "Ji bilkul! Aapke requirement ke mutabiq best inventory filter karne ke liye, kya aap batayenge ki aapka possession timeline kab tak ka hai — ready-to-move ya 1-2 saal mein chalega?"
      : "Understood! To help our team show you the best available units, could you share whether you prefer an immediate ready-to-move flat or an under-construction project?";
  }

  /**
   * Persists qualification outcome to Supabase Lead and Activity Timeline
   */
  static async persistQualificationOutcome(
    leadId: string,
    companyId: string,
    entities: ExtractedBantEntities,
    transcript: string
  ) {
    try {
      // 1. If score >= 70, advance lead stage to Qualified
      if (entities.isQualified) {
        await db.lead.update({
          where: { id: leadId },
          data: {
            status: entities.siteVisitSlot ? "Site visit scheduled" : "Qualified",
            score: entities.score,
          },
        });
      }

      // 2. Log Chatter message
      await db.chatterMessage.create({
        data: {
          leadId,
          authorName: "AI Voice Qualification Studio",
          authorRole: "AI_AGENT",
          channel: "voice",
          type: "qualification_report",
          content: `🤖 **AI Voice Qualification Completed (Score: ${entities.score}/100)**\n- **BHK**: ${entities.bhk || "Unspecified"}\n- **Locality**: ${entities.locality || "Unspecified"}\n- **Budget**: ${entities.budget || "Unspecified"}\n- **Purpose**: ${entities.purpose || "Unspecified"}\n- **Timeline**: ${entities.timeline || "Unspecified"}\n- **Recommendation**: ${entities.recommendedAction}`,
        },
      });

      // 3. Log CRM Activity
      await db.crmActivity.create({
        data: {
          leadId,
          type: "call",
          summary: `AI Qualification Call - ${entities.isQualified ? "QUALIFIED" : "DISQUALIFIED"} (${entities.score} pts)`,
          dueDate: new Date(),
          status: "done",
          assignedToName: "AI Telecaller",
          doneAt: new Date(),
          doneByName: "AI Voice Bot",
          feedback: `Transcript summary: ${transcript.substring(0, 300)}...`,
        },
      });

      return { success: true };
    } catch (err: any) {
      console.error("Failed to persist qualification to Supabase:", err);
      return { success: false, error: err.message };
    }
  }
}
