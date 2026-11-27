import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { gharsetuStore } from "@/lib/mock/store";
import { toE164 } from "@/lib/utils/phone-normalize";
import { LeadStage, UserRole } from "@/types/real-estate";
import { maskPhoneNumber, shouldMaskPhone } from "@/lib/auth/rbac";

const PatchLeadSchema = z.object({
  stage: z.string().optional(),
  status: z.string().optional(),
  lost_reason: z.string().optional(),
  lostFeedback: z.string().optional(),
  assignedAgent: z.string().optional(),
  budgetPaise: z.number().int().positive().optional(),
  budgetDisplay: z.string().optional(),
  bhk: z.string().optional(),
  locality: z.string().optional(),
  localities: z.array(z.string()).optional(),
  purpose: z.enum(["end_use", "investment"]).optional(),
  timeline: z.enum(["immediate", "3_months", "6_months", "exploring"]).optional(),
  loanNeeded: z.boolean().optional(),
  notes: z.string().optional(),
  actorName: z.string().optional().default("Sameer Khan"),
  actorRole: z.enum(["ADMIN", "SALES_AGENT", "TELECALLER", "SALES_MANAGER", "MARKETING", "CHANNEL_PARTNER"]).optional().default("SALES_AGENT"),
});

/**
 * GET /v1/leads/[id]
 * Returns full lead record with consent proof, SLA details, and enquiry history.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const lead = gharsetuStore.leads.find((l) => l && l.id === id);

    if (!lead) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    // Attach consent status
    const phoneE164 = toE164(lead.mobile);
    const activeConsent = gharsetuStore.consents.find(
      (c) => (toE164(c.phone_e164) === phoneE164 || c.contactId === lead.contactId) && c.status === "active"
    );

    const consentSummary = {
      hasCallConsent: Boolean(activeConsent),
      text_version: activeConsent?.proof?.text_version || "v3",
      capturedAt: activeConsent?.createdAt || lead.createdAt,
      source: activeConsent?.source || `${lead.source} inbound`,
    };

    const userRole = (req.headers.get("x-user-role") || "ADMIN") as UserRole;
    const userAgentName = req.headers.get("x-agent-name") || "";
    const isOwn = userAgentName && (lead.assignedAgent || "").toLowerCase() === userAgentName.toLowerCase();

    const masked = shouldMaskPhone(userRole, !!isOwn);
    const displayMobile = masked ? maskPhoneNumber(lead.mobile) : lead.mobile;
    const displayE164 = masked ? maskPhoneNumber(phoneE164) : phoneE164;

    return NextResponse.json(
      {
        lead: {
          ...lead,
          mobile: displayMobile,
          phoneE164: displayE164,
          consentSummary,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /v1/leads/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch lead." }, { status: 500 });
  }
}

/**
 * PATCH /v1/leads/[id]
 * Updates lead fields, requirement details, or stage with mandatory lost_reason check.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const rawBody = await req.json();
    const parsed = PatchLeadSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const targetStage = data.stage || data.status;

    // Handle Stage Transition
    if (targetStage) {
      const result = gharsetuStore.moveLeadStage(
        id,
        targetStage as LeadStage,
        data.actorName,
        data.actorRole,
        data.lost_reason,
        data.lostFeedback
      );

      if (!result.success) {
        return NextResponse.json({ error: result.message }, { status: 400 });
      }
    }

    const lead = gharsetuStore.leads.find((l) => l && l.id === id);
    if (!lead) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    // Update assignment if specified
    if (data.assignedAgent && data.assignedAgent !== lead.assignedAgent) {
      gharsetuStore.assignLead(id, data.assignedAgent, data.actorName, data.actorRole);
    }

    // Update requirement fields if specified
    if (data.budgetPaise) lead.budgetPaise = data.budgetPaise;
    if (data.budgetDisplay) lead.budgetDisplay = data.budgetDisplay;
    if (data.bhk) lead.bhk = data.bhk;
    if (data.locality) lead.locality = data.locality;
    if (data.localities) lead.localities = data.localities;
    if (data.purpose) lead.purpose = data.purpose;
    if (data.timeline) lead.timeline = data.timeline;
    if (data.loanNeeded !== undefined) lead.loanNeeded = data.loanNeeded;
    if (data.notes) lead.notes = data.notes;

    gharsetuStore.emit();

    return NextResponse.json(
      {
        success: true,
        message: "Lead updated successfully.",
        lead,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /v1/leads/[id] error:", error);
    return NextResponse.json({ error: "Failed to update lead." }, { status: 500 });
  }
}
