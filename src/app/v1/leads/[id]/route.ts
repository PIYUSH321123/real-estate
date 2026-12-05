import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";
import { toE164 } from "@/lib/utils/phone-normalize";
import { maskPhoneNumber, shouldMaskPhone } from "@/lib/auth/rbac";

const PatchLeadSchema = z.object({
  stage: z.string().optional(),
  status: z.string().optional(),
  lost_reason: z.string().optional(),
  assignedAgent: z.string().optional(),
  budgetDisplay: z.string().optional(),
  bhk: z.string().optional(),
  locality: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);
    const lead = bootstrap.leads.find((l) => l.id === id);

    if (!lead) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    const phoneE164 = toE164(lead.mobile);
    const activeConsent = bootstrap.consents.find(
      (c) => toE164(c.phone_e164) === phoneE164 && c.status === "active"
    );

    const outputLead = shouldMaskPhone(ctx.userRole)
      ? { ...lead, mobile: maskPhoneNumber(lead.mobile) }
      : lead;

    return NextResponse.json({
      lead: outputLead,
      hasCallConsent: Boolean(activeConsent),
      consentProof: activeConsent?.proof || null,
    });
  } catch (error) {
    console.error("GET /v1/leads/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch lead." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const rawBody = await req.json();
    const parsed = PatchLeadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existing = await db.lead.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!existing) {
      return NextResponse.json({ error: `Lead ${id} not found.` }, { status: 404 });
    }

    const data = parsed.data;
    const nextStage = data.stage || data.status;

    const updated = await db.lead.update({
      where: { id },
      data: {
        ...(nextStage ? { status: nextStage } : {}),
        ...(data.lost_reason ? { lostReason: data.lost_reason } : {}),
        ...(data.assignedAgent ? { assignedAgentName: data.assignedAgent } : {}),
        ...(data.budgetDisplay ? { budgetDisplay: data.budgetDisplay } : {}),
        ...(data.bhk ? { bhk: data.bhk } : {}),
        ...(data.locality ? { locality: data.locality } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
    });

    return NextResponse.json({ success: true, lead: updated });
  } catch (error) {
    console.error("PATCH /v1/leads/[id] error:", error);
    return NextResponse.json({ error: "Failed to update lead." }, { status: 500 });
  }
}
