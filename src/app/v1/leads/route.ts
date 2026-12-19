import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES, hasPermission } from "@/lib/auth/rbac";
import { canViewFullPhoneForCompany } from "@/lib/auth/phone-mask-policy";
import { maskPhone } from "@/lib/mask";
import { formatRupeeShort, parseBudgetToPaise } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import { toE164 } from "@/lib/utils/phone-normalize";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { LeadSource } from "@/types/real-estate";

const CreateLeadSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    mobile: z.string().trim().min(7, "Mobile number is required").max(20),
    email: z.string().trim().email().max(255).optional().or(z.literal("")),
    city: z.string().trim().max(100).optional().default(""),
    bhk: z.string().trim().max(64).optional().default(""),
    locality: z.string().trim().max(120).optional().default(""),
    budgetPaise: z.number().int().positive().optional(),
    budgetDisplay: z.string().trim().max(64).optional(),
    source: z.string().trim().max(64).optional().default("Direct enquiry"),
    assignedAgent: z.string().trim().max(120).optional(),
    assignedAgentId: z.string().trim().max(64).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    if (!hasPermission(session.role, "leads:create")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const canReassign = hasPermission(session.role, "leads:reassign");
    const canViewFullPhone = await canViewFullPhoneForCompany(session.companyId, session.role);

    const rawBody = await req.json().catch(() => null);
    const parsed = CreateLeadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const phoneE164 = toE164(data.mobile);

    let assignedUserId = session.userId;
    let assignedAgentName = session.name;

    if (!canReassign) {
      if (
        (data.assignedAgentId && data.assignedAgentId !== session.userId) ||
        (data.assignedAgent &&
          data.assignedAgent !== "Unassigned" &&
          data.assignedAgent.toLowerCase() !== session.name.toLowerCase())
      ) {
        return NextResponse.json(
          { error: "Forbidden: Only company admins may assign leads to other users." },
          { status: 403 }
        );
      }
    } else if (data.assignedAgentId || (data.assignedAgent && data.assignedAgent !== "Unassigned")) {
      const targetUser = await db.user.findFirst({
        where: {
          companyId: session.companyId,
          isActive: true,
          ...(data.assignedAgentId
            ? { id: data.assignedAgentId }
            : { name: data.assignedAgent }),
        },
        select: { id: true, name: true },
      });
      if (!targetUser) {
        return NextResponse.json(
          { error: "Assigned agent not found in your company." },
          { status: 400 }
        );
      }
      assignedUserId = targetUser.id;
      assignedAgentName = targetUser.name;
    }

    const existingLead = await db.lead.findFirst({
      where: {
        companyId: session.companyId,
        OR: [{ phone: phoneE164 }, { mobile: phoneE164 }],
      },
      select: { id: true },
    });
    if (existingLead) {
      return NextResponse.json(
        { error: "A lead with this phone number already exists." },
        { status: 409 }
      );
    }

    const budgetPaise = data.budgetPaise || parseBudgetToPaise(data.budgetDisplay);
    const calc = calculateLeadScore({
      status: "New",
      budgetDisplay: data.budgetDisplay || "",
      budgetPaise,
      bhk: data.bhk,
      locality: data.locality,
      source: data.source as LeadSource,
    });

    const lead = await db.lead.create({
      data: {
        companyId: session.companyId,
        name: data.name,
        mobile: phoneE164,
        phone: phoneE164,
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
        assignedAgentName,
        assignedTherapistId: assignedUserId,
      },
        select: {
          id: true,
          name: true,
          mobile: true,
          status: true,
          score: true,
          budgetPaise: true,
          assignedAgentName: true,
          createdAt: true,
        },
      });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        leadId: lead.id,
        lead: {
          ...lead,
          mobile: !canViewFullPhone ? maskPhone(lead.mobile) : lead.mobile,
          createdAt: lead.createdAt.toISOString(),
        },
      }),
      { status: 201 }
    );
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("POST /v1/leads error:", error);
    return NextResponse.json({ error: "Failed to ingest lead." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    // Internal CRM endpoint behind the same session guard as /api/leads
    const session = await requireRole(...CANONICAL_ROLES);
    const canViewAll =
      hasPermission(session.role, "leads:view_all") ||
      hasPermission(session.role, "leads:view_team");
    const canViewFullPhone = await canViewFullPhoneForCompany(session.companyId, session.role);
    const isStaff = !canViewAll;
    const { searchParams } = new URL(req.url);

    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "50", 10) || 50;
    const limit = Math.min(100, Math.max(1, rawLimit));
    const skip = (page - 1) * limit;

    const where = {
      companyId: session.companyId,
      ...(isStaff
        ? {
            OR: [{ assignedTherapistId: session.userId }, { assignedAgentName: session.name }],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      db.lead.findMany({
        where,
        select: {
          id: true,
          name: true,
          mobile: true,
          phone: true,
          phoneE164: true,
          email: true,
          city: true,
          bhk: true,
          locality: true,
          budgetPaise: true,
          budgetDisplay: true,
          score: true,
          source: true,
          status: true,
          assignedAgentName: true,
          assignedTherapistId: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip,
      }),
      db.lead.count({ where }),
    ]);

    const leads = rows.map((l) => {
      const rawPhone = l.phone || l.phoneE164 || l.mobile;
      const visiblePhone = !canViewFullPhone ? maskPhone(rawPhone) : rawPhone;
      const budgetPaiseNum = l.budgetPaise
        ? Number(l.budgetPaise)
        : parseBudgetToPaise(l.budgetDisplay || "");

      return {
        id: l.id,
        name: l.name,
        mobile: visiblePhone,
        phone: visiblePhone,
        phoneE164: visiblePhone,
        email: l.email || undefined,
        city: l.city || "",
        bhk: l.bhk || "",
        locality: l.locality || "",
        budgetDisplay: l.budgetDisplay || formatRupeeShort(budgetPaiseNum, true),
        score: l.score,
        source: l.source,
        status: l.status,
        assignedAgent: l.assignedAgentName || "Unassigned",
        assignedAgentId: l.assignedTherapistId || undefined,
        createdAt: l.createdAt.toISOString(),
      };
    });

    return NextResponse.json({
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      leads,
    });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("GET /v1/leads error:", error);
    return NextResponse.json({ error: "Failed to fetch leads." }, { status: 500 });
  }
}
