import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { gharsetuStore } from "@/lib/mock/store";
import { toE164 } from "@/lib/utils/phone-normalize";
import { UserRole } from "@/types/real-estate";
import { maskPhoneNumber, shouldMaskPhone, canExportLeads, filterByRoleScope } from "@/lib/auth/rbac";

const CreateLeadSchema = z.object({
  name: z.string().min(1, "Name is required"),
  mobile: z.string().min(7, "Mobile number is required"),
  email: z.string().email().optional().or(z.literal("")),
  city: z.string().optional().default("Pune"),
  bhk: z.string().optional().default("2 BHK"),
  locality: z.string().optional().default("Baner"),
  localities: z.array(z.string()).optional(),
  budgetPaise: z.number().int().positive().optional(),
  budgetDisplay: z.string().optional(),
  purpose: z.enum(["end_use", "investment"]).optional().default("end_use"),
  timeline: z.enum(["immediate", "3_months", "6_months", "exploring"]).optional().default("immediate"),
  loanNeeded: z.boolean().optional(),
  source: z.string().optional().default("Direct enquiry"),
  sourceRef: z.string().optional(),
  campaignId: z.string().optional(),
  propertyId: z.string().optional(),
  propertyTitle: z.string().optional(),
  assignedAgent: z.string().optional().default("Sameer Khan"),
  consent: z
    .object({
      channels: z.array(z.enum(["call", "whatsapp", "sms", "email"])).optional(),
      purpose: z.enum(["service", "promotional"]).optional(),
      text_version: z.string().optional().default("v3"),
      url: z.string().optional(),
      ip: z.string().optional(),
      captured_at: z.string().optional(),
    })
    .optional(),
  rawPayload: z.record(z.string(), z.any()).optional(),
  notes: z.string().optional(),
});

/**
 * POST /v1/leads
 * Ingests inbound lead or inquiry.
 * Automatically normalizes phone to E.164, checks for duplicate contacts within tenant,
 * merges inquiry onto existing lead record without data loss (lead.enquiry_added),
 * captures explicit v3 consent proof, and surfaces fuzzy name match suggestions if found.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const parsed = CreateLeadSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const phoneE164 = toE164(data.mobile);

    // Format budgetDisplay if integer paise is provided
    let budgetDisplay = data.budgetDisplay;
    if (!budgetDisplay && data.budgetPaise) {
      const cr = data.budgetPaise / 1000000000;
      if (cr >= 1) {
        budgetDisplay = `₹${cr.toFixed(2)} Cr`;
      } else {
        const lk = data.budgetPaise / 10000000;
        budgetDisplay = `₹${lk.toFixed(0)} L`;
      }
    }

    const leadPayload = {
      name: data.name,
      mobile: phoneE164,
      email: data.email || undefined,
      city: data.city,
      bhk: data.bhk,
      locality: data.locality,
      localities: data.localities || [data.locality],
      budgetDisplay: budgetDisplay || "₹1.2 Cr",
      budgetPaise: data.budgetPaise,
      purpose: data.purpose,
      timeline: data.timeline,
      loanNeeded: data.loanNeeded,
      source: data.source as any,
      sourceRef: data.sourceRef,
      campaignId: data.campaignId,
      propertyId: data.propertyId,
      propertyTitle: data.propertyTitle,
      assignedAgent: data.assignedAgent,
      status: "New" as const,
      consent: data.consent,
      rawPayload: data.rawPayload,
      notes: data.notes,
    };

    const result = gharsetuStore.addLead(leadPayload);

    if (result.isDuplicate) {
      return NextResponse.json(
        {
          status: "merged",
          isDuplicate: true,
          message: "Duplicate contact identified within tenant. Multi-touch enquiry appended to existing lead history without data loss.",
          lead: result,
          enquiry: result.enquiry,
        },
        { status: 200 }
      );
    }

    // Check for fuzzy name match suggestions (LM-2: suggest rather than auto-merge)
    const fuzzyMatches = gharsetuStore.findFuzzyNameMatches(data.name, data.mobile);

    return NextResponse.json(
      {
        status: "created",
        isDuplicate: false,
        message: "Lead created and compliance consent recorded successfully.",
        lead: result,
        enquiry: result.enquiry,
        fuzzySuggestions: fuzzyMatches.map((c) => ({
          contactId: c.id,
          name: c.name,
          phone: c.phone,
          email: c.email,
        })),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /v1/leads error:", error);
    return NextResponse.json(
      { error: "Internal server error creating lead." },
      { status: 500 }
    );
  }
}

/**
 * GET /v1/leads
 * Supports query filters: q, stage, owner/agent, source, minScore, maxScore, limit, offset
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").toLowerCase().trim();
    const stage = searchParams.get("stage");
    const owner = searchParams.get("owner") || searchParams.get("agent");
    const source = searchParams.get("source");
    const minScore = searchParams.get("minScore") ? parseInt(searchParams.get("minScore")!, 10) : undefined;
    const maxScore = searchParams.get("maxScore") ? parseInt(searchParams.get("maxScore")!, 10) : undefined;
    const limit = searchParams.get("limit") ? parseInt(searchParams.get("limit")!, 10) : undefined;
    const offset = searchParams.get("offset") ? parseInt(searchParams.get("offset")!, 10) : 0;

    let leads = [...gharsetuStore.leads];

    // Filter by search query
    if (q) {
      leads = leads.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          l.mobile.includes(q) ||
          (l.phoneE164 && l.phoneE164.includes(q)) ||
          (l.email && l.email.toLowerCase().includes(q)) ||
          l.locality.toLowerCase().includes(q) ||
          l.bhk.toLowerCase().includes(q)
      );
    }

    // Filter by stage
    if (stage && stage !== "all") {
      const allowedStages = stage.split(",").map((s) => s.trim().toLowerCase());
      leads = leads.filter((l) => allowedStages.includes(l.status.toLowerCase()));
    }

    // Check Lead Export request (Page 6 Rule: Owner only, with OTP)
    const isExport = searchParams.get("export") === "true";
    const userRole = (req.headers.get("x-user-role") || "ADMIN") as UserRole;
    const userAgentName = req.headers.get("x-agent-name") || "";
    const otp = req.headers.get("x-export-otp") || searchParams.get("otp");

    if (isExport) {
      if (!canExportLeads(userRole)) {
        return NextResponse.json(
          { error: "Forbidden: Lead export is restricted strictly to the Agency Owner role." },
          { status: 403 }
        );
      }
      if (otp !== "123456" && otp !== "verified") {
        return NextResponse.json(
          { error: "Unauthorized: Valid OTP required to export lead database." },
          { status: 401 }
        );
      }
    }

    // Role-based view scoping (Page 6 Permission Matrix)
    leads = filterByRoleScope(leads, userRole, userAgentName);

    // Filter by owner / agent
    if (owner && owner !== "all") {
      leads = leads.filter(
        (l) => (l.assignedAgent || "").toLowerCase() === owner.toLowerCase()
      );
    }

    // Filter by source
    if (source && source !== "all") {
      leads = leads.filter((l) => l.source === source);
    }

    // Filter by score range
    if (minScore !== undefined) {
      leads = leads.filter((l) => l.score >= minScore);
    }
    if (maxScore !== undefined) {
      leads = leads.filter((l) => l.score <= maxScore);
    }

    const total = leads.length;
    if (limit) {
      leads = leads.slice(offset, offset + limit);
    }

    // Field-level phone masking at the API layer (Page 6 Rule 2)
    // "Every read of a full phone number by Marketing or a Channel Partner is blocked at the API, not only hidden in the UI."
    const sanitizedLeads = leads.map((lead) => {
      const isOwn = userAgentName && (lead.assignedAgent || "").toLowerCase() === userAgentName.toLowerCase();
      if (shouldMaskPhone(userRole, !!isOwn)) {
        return {
          ...lead,
          mobile: maskPhoneNumber(lead.mobile),
          phoneE164: maskPhoneNumber(lead.phoneE164 || lead.mobile),
        };
      }
      return lead;
    });

    return NextResponse.json(
      {
        total,
        leads: sanitizedLeads,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /v1/leads error:", error);
    return NextResponse.json({ error: "Failed to fetch leads." }, { status: 500 });
  }
}
