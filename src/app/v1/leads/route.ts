import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext, loadFullCrmBootstrap, parseBudgetToPaise } from "@/lib/crm-db";
import { toE164 } from "@/lib/utils/phone-normalize";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { maskPhoneNumber, shouldMaskPhone, filterByRoleScope } from "@/lib/auth/rbac";
import { LeadSource, UserRole } from "@/types/real-estate";

const CreateLeadSchema = z.object({
  name: z.string().min(1, "Name is required"),
  mobile: z.string().min(7, "Mobile number is required"),
  email: z.string().email().optional().or(z.literal("")),
  city: z.string().optional().default(""),
  bhk: z.string().optional().default(""),
  locality: z.string().optional().default(""),
  budgetPaise: z.number().int().positive().optional(),
  budgetDisplay: z.string().optional(),
  source: z.string().optional().default("Direct enquiry"),
  assignedAgent: z.string().optional(),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rawBody = await req.json();
    const parsed = CreateLeadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const phoneE164 = toE164(data.mobile);
    const budgetPaise = data.budgetPaise || parseBudgetToPaise(data.budgetDisplay);
    const calc = calculateLeadScore({
      status: "New",
      budgetDisplay: data.budgetDisplay || "",
      budgetPaise,
      bhk: data.bhk,
      locality: data.locality,
      source: data.source as LeadSource,
    });

    const lead = await db.lead.upsert({
      where: { companyId_mobile: { companyId: ctx.companyId, mobile: phoneE164 } },
      update: {
        bhk: data.bhk || undefined,
        locality: data.locality || undefined,
        budgetDisplay: data.budgetDisplay || undefined,
        notes: data.notes || undefined,
      },
      create: {
        companyId: ctx.companyId,
        name: data.name,
        mobile: phoneE164,
        phoneE164,
        email: data.email || null,
        city: data.city || null,
        bhk: data.bhk || null,
        locality: data.locality || null,
        budgetPaise: budgetPaise ? BigInt(budgetPaise) : null,
        budgetDisplay: data.budgetDisplay || null,
        score: calc.score,
        source: data.source,
        status: "New",
        notes: data.notes || null,
        assignedAgentName: data.assignedAgent || ctx.userName,
        assignedTherapistId: ctx.userId,
      },
    });

    return NextResponse.json({ success: true, leadId: lead.id, lead }, { status: 201 });
  } catch (error) {
    console.error("POST /v1/leads error:", error);
    return NextResponse.json({ error: "Failed to ingest lead." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const role = (searchParams.get("role") as UserRole) || ctx.userRole;
    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);

    const leads = filterByRoleScope(bootstrap.leads, role, ctx.userName);
    const masked = shouldMaskPhone(role)
      ? leads.map((l) => ({ ...l, mobile: maskPhoneNumber(l.mobile) }))
      : leads;

    return NextResponse.json({ total: masked.length, leads: masked });
  } catch (error) {
    console.error("GET /v1/leads error:", error);
    return NextResponse.json({ error: "Failed to fetch leads." }, { status: 500 });
  }
}
