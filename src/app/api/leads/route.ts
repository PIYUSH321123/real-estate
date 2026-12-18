import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES, hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { canViewFullPhoneForCompany } from "@/lib/auth/phone-mask-policy";
import { formatRupeeShort, parseBudgetToPaise } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import { normalizePhone, toE164 } from "@/lib/utils/phone-normalize";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { validateStageTransition } from "@/lib/services/lead-stage-rules";
import { LeadSource, LeadStatus } from "@/types/real-estate";

const createLeadSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    mobile: z.string().trim().min(7).max(20),
    email: z.string().trim().email().max(255).optional().or(z.literal("")),
    city: z.string().trim().max(100).optional(),
    bhk: z.string().trim().max(64).optional(),
    locality: z.string().trim().max(120).optional(),
    budgetDisplay: z.string().trim().max(64).optional(),
    source: z.string().trim().max(64).optional(),
    assignedAgent: z.string().trim().max(120).optional(),
    assignedAgentId: z.string().trim().max(64).optional(),
    notes: z.string().trim().max(2000).optional(),
    referralId: z.string().trim().min(1).max(64).optional(),
    forceCreateReason: z.string().trim().max(255).optional(),
    allowDuplicate: z.boolean().optional(),
  })
  .strict();

const patchLeadSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    name: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().email().max(255).nullable().optional().or(z.literal("")),
    city: z.string().trim().max(100).nullable().optional(),
    bhk: z.string().trim().max(64).nullable().optional(),
    locality: z.string().trim().max(120).nullable().optional(),
    budgetDisplay: z.string().trim().max(64).nullable().optional(),
    status: z.string().trim().min(1).max(64).optional(),
    lostReason: z.string().trim().max(255).nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    assignedAgentId: z.string().trim().min(1).max(64).optional(),
    assignedAgent: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

const LEAD_SELECT = {
  id: true,
  companyId: true,
  contactId: true,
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
  lostReason: true,
  notes: true,
  assignedTherapistId: true,
  assignedAgentName: true,
  referralId: true,
  whatsappOptIn: true,
  createdAt: true,
  updatedAt: true,
  assignedTherapist: {
    select: { id: true, name: true },
  },
} as const;

export async function GET(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    const canViewAll =
      hasPermission(session.role, "leads:view_all") ||
      hasPermission(session.role, "leads:view_team");
    const canViewFullPhone = await canViewFullPhoneForCompany(session.companyId, session.role);
    const isStaff = !canViewAll;
    const { searchParams } = new URL(req.url);

    const checkPhone = searchParams.get("checkDuplicate");
    if (checkPhone) {
      const norm = normalizePhone(checkPhone);
      const phoneE164 = toE164(checkPhone);
      const matchingLeads = await db.lead.findMany({
        where: {
          companyId: session.companyId,
          ...(isStaff
            ? {
                AND: [
                  {
                    OR: [
                      { assignedTherapistId: session.userId },
                      { assignedAgentName: session.name },
                    ],
                  },
                ],
              }
            : {}),
          OR: [{ phone: phoneE164 }, { phoneE164 }, { mobile: phoneE164 }, { mobile: norm }],
        },
        select: {
          id: true,
          name: true,
          mobile: true,
          status: true,
          createdAt: true,
        },
        take: 10,
      });

      if (matchingLeads.length > 0) {
        return NextResponse.json(
          toJsonSafe({
            isDuplicate: true,
            leads: matchingLeads.map((l) => ({
              id: l.id,
              name: l.name,
              mobile: !canViewFullPhone ? maskPhoneNumber(l.mobile) : l.mobile,
              status: l.status,
              createdAt: l.createdAt,
            })),
          })
        );
      }
      return NextResponse.json({ isDuplicate: false });
    }

    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "50", 10) || 50;
    const limit = Math.min(100, Math.max(1, rawLimit));
    const skip = (page - 1) * limit;

    const search = (searchParams.get("search") || "").trim();
    const stage = searchParams.get("stage");
    const source = searchParams.get("source");
    const agentFilter = searchParams.get("agentId") || searchParams.get("agent");

    const andFilters: Record<string, unknown>[] = [];

    if (isStaff) {
      andFilters.push({
        OR: [{ assignedTherapistId: session.userId }, { assignedAgentName: session.name }],
      });
    } else if (agentFilter && agentFilter !== "all") {
      // Resolve agent filter strictly inside the same company for managers/admins only
      const resolvedAgent = await db.user.findFirst({
        where: {
          companyId: session.companyId,
          OR: [{ id: agentFilter }, { name: agentFilter }],
        },
        select: { id: true, name: true },
      });

      if (!resolvedAgent) {
        return NextResponse.json({ leads: [], total: 0, page, limit, totalPages: 0 });
      }

      andFilters.push({
        OR: [
          { assignedTherapistId: resolvedAgent.id },
          { assignedAgentName: resolvedAgent.name },
        ],
      });
    }

    if (stage && stage !== "all") {
      andFilters.push({ status: stage });
    }
    if (source && source !== "all") {
      andFilters.push({ source });
    }
    if (search) {
      andFilters.push({
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { locality: { contains: search, mode: "insensitive" } },
          { bhk: { contains: search, mode: "insensitive" } },
          ...(isStaff ? [] : [{ mobile: { contains: search } }]),
        ],
      });
    }

    const where = {
      companyId: session.companyId,
      ...(andFilters.length > 0 ? { AND: andFilters } : {}),
    };

    const [rows, total] = await Promise.all([
      db.lead.findMany({
        where,
        select: LEAD_SELECT,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip,
      }),
      db.lead.count({ where }),
    ]);

    const leads = rows.map((l) => {
      const budgetPaiseVal =
        l.budgetPaise !== null && l.budgetPaise !== undefined
          ? toJsonSafe(l.budgetPaise)
          : parseBudgetToPaise(l.budgetDisplay || "");
      const budgetPaiseNum = Number(budgetPaiseVal) || 0;
      const scoreMeta = calculateLeadScore({
        status: (l.status as LeadStatus) || "New",
        budgetDisplay: l.budgetDisplay || "",
        budgetPaise: budgetPaiseNum,
        bhk: l.bhk || "",
        locality: l.locality || "",
        source: (l.source as LeadSource) || "Website",
      });
      const rawPhone = l.phone || l.phoneE164 || l.mobile;
      const visiblePhone = !canViewFullPhone ? maskPhoneNumber(rawPhone) : rawPhone;

      return {
        id: l.id,
        tenantId: l.companyId,
        contactId: l.contactId || undefined,
        name: l.name,
        mobile: visiblePhone,
        phone: visiblePhone,
        email: l.email || undefined,
        budgetDisplay: l.budgetDisplay || formatRupeeShort(budgetPaiseNum, true),
        budgetPaise: budgetPaiseVal,
        bhk: l.bhk || "",
        locality: l.locality || "",
        city: l.city || "",
        source: (l.source as LeadSource) || "Website",
        assignedAgent: l.assignedAgentName || l.assignedTherapist?.name || "Unassigned",
        assignedAgentId: l.assignedTherapistId || undefined,
        status: (l.status as LeadStatus) || "New",
        lostReason: l.lostReason || undefined,
        score: l.score || scoreMeta.score,
        heat:
          (l.score || scoreMeta.score) >= 75
            ? "Hot"
            : (l.score || scoreMeta.score) >= 45
            ? "Warm"
            : "Cold",
        scoreReason: scoreMeta.reason,
        notes: l.notes || undefined,
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
      };
    });

    return NextResponse.json(
      toJsonSafe({
        leads,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      })
    );
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed to load CRM leads:", error);
    return NextResponse.json(
      { error: "Unable to load CRM leads right now." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    const canCreateLead = hasPermission(session.role, "leads:create");
    if (!canCreateLead) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const canReassign = hasPermission(session.role, "leads:reassign");
    const canViewFullPhone = await canViewFullPhoneForCompany(session.companyId, session.role);
    const rawBody = await req.json().catch(() => null);
    const parsed = createLeadSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid lead payload." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const phoneE164 = toE164(data.mobile);

    // Role check: roles without leads:reassign cannot assign leads to other users
    let assignedUserId: string = session.userId;
    let assignedAgentName: string = session.name;

    if (!canReassign) {
      if (
        (data.assignedAgentId && data.assignedAgentId !== session.userId) ||
        (data.assignedAgent &&
          data.assignedAgent !== "Unassigned" &&
          data.assignedAgent.toLowerCase() !== session.name.toLowerCase())
      ) {
        return NextResponse.json(
          { error: "Forbidden: Only managers or admins may assign leads to other users." },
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

    // Never overwrite existing leads via upsert
    const existingLead = await db.lead.findFirst({
      where: {
        companyId: session.companyId,
        OR: [{ phone: phoneE164 }, { mobile: phoneE164 }],
      },
      select: { id: true, name: true, status: true, mobile: true, createdAt: true },
    });

    if (existingLead) {
      const visibleDupPhone =
        !canViewFullPhone ? maskPhoneNumber(existingLead.mobile) : existingLead.mobile;
      return NextResponse.json(
        toJsonSafe({
          error: "Duplicate Contact Detected",
          message: `A lead with mobile ${visibleDupPhone} already exists.`,
          isDuplicate: true,
          duplicate: {
            id: existingLead.id,
            name: existingLead.name,
            status: existingLead.status,
            createdAt: existingLead.createdAt,
          },
        }),
        { status: 409 }
      );
    }

    const existingContact = await db.contact.findFirst({
      where: { companyId: session.companyId, phoneE164 },
      select: { id: true },
    });

    let verifiedReferralId: string | null = null;
    if (data.referralId) {
      const refRow = await db.referral.findFirst({
        where: { id: data.referralId, companyId: session.companyId },
        select: { id: true },
      });
      if (!refRow) {
        return NextResponse.json(
          { error: "Referenced referral partner not found." },
          { status: 404 }
        );
      }
      verifiedReferralId = refRow.id;
    }

    const contact =
      existingContact ||
      (await db.contact.create({
        data: {
          companyId: session.companyId,
          name: data.name,
          phoneE164,
          email: data.email || null,
          city: data.city || null,
        },
        select: { id: true },
      }));

    const budgetPaiseNum = parseBudgetToPaise(data.budgetDisplay || "");
    const source = data.source || "Direct enquiry";
    const calc = calculateLeadScore({
      status: "New",
      budgetDisplay: data.budgetDisplay || "",
      budgetPaise: budgetPaiseNum,
      bhk: data.bhk || "",
      locality: data.locality || "",
      source: source as LeadSource,
    });

    const leadRow = await db.lead.create({
      data: {
        companyId: session.companyId,
        contactId: contact.id,
        name: data.name,
        mobile: phoneE164,
        phone: phoneE164,
        phoneE164,
        email: data.email || null,
        city: data.city || null,
        bhk: data.bhk || null,
        locality: data.locality || null,
        budgetPaise: budgetPaiseNum ? BigInt(budgetPaiseNum) : null,
        budgetDisplay: data.budgetDisplay || null,
        score: calc.score,
        source,
        status: "New",
        notes: data.notes || null,
        assignedAgentName,
        assignedTherapistId: assignedUserId,
        referralId: verifiedReferralId,
      },
      select: LEAD_SELECT,
    });

    await db.leadActivity.create({
      data: {
        leadId: leadRow.id,
        type: "form",
        title: "Lead Created",
        description: `Lead registered via ${source}${data.bhk ? ` for ${data.bhk}` : ""}${
          data.locality ? ` in ${data.locality}` : ""
        }.`,
        operator: session.name,
      },
    });

    await db.auditLog.create({
      data: {
        companyId: session.companyId,
        entityType: "lead",
        entityId: leadRow.id,
        action: "CREATE",
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
      },
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        leadId: leadRow.id,
        lead: {
          id: leadRow.id,
          name: leadRow.name,
          mobile: !canViewFullPhone ? maskPhoneNumber(leadRow.mobile) : leadRow.mobile,
          email: leadRow.email || undefined,
          bhk: leadRow.bhk || "",
          locality: leadRow.locality || "",
          city: leadRow.city || "",
          budgetPaise: leadRow.budgetPaise,
          budgetDisplay:
            leadRow.budgetDisplay || formatRupeeShort(leadRow.budgetPaise || 0, true),
          source: leadRow.source as LeadSource,
          assignedAgent: leadRow.assignedAgentName || "Unassigned",
          status: (leadRow.status as LeadStatus) || "New",
          score: leadRow.score,
          heat: leadRow.score >= 75 ? "Hot" : leadRow.score >= 45 ? "Warm" : "Cold",
          createdAt: leadRow.createdAt.toISOString(),
        },
      }),
      { status: 201 }
    );
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed to create lead:", error);
    return NextResponse.json(
      { error: "Unable to create lead right now." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    if (!hasPermission(session.role, "leads:edit")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const canViewAll =
      hasPermission(session.role, "leads:view_all") ||
      hasPermission(session.role, "leads:view_team");
    const canReassign = hasPermission(session.role, "leads:reassign");
    const rawBody = await req.json().catch(() => null);
    const parsed = patchLeadSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid lead update payload." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const existing = await db.lead.findFirst({
      where: { id: data.id, companyId: session.companyId },
      select: { id: true, status: true, assignedTherapistId: true, assignedAgentName: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    }

    if (!canViewAll) {
      const isAssignedToStaff =
        existing.assignedTherapistId === session.userId ||
        (existing.assignedAgentName || "").toLowerCase().trim() ===
          session.name.toLowerCase().trim();
      if (!isAssignedToStaff) {
        return NextResponse.json(
          { error: "Forbidden: Staff may only edit leads assigned to them." },
          { status: 403 }
        );
      }
    }

    if (!canReassign && (data.assignedAgentId !== undefined || data.assignedAgent !== undefined)) {
      return NextResponse.json(
        { error: "Forbidden: Only managers or admins may reassign leads." },
        { status: 403 }
      );
    }

    let nextAssignedId: string | undefined;
    let nextAssignedName: string | undefined;
    if (canReassign && (data.assignedAgentId || data.assignedAgent)) {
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
      nextAssignedId = targetUser.id;
      nextAssignedName = targetUser.name;
    }

    const updateData: Record<string, unknown> = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email || null;
    if (data.city !== undefined) updateData.city = data.city;
    if (data.bhk !== undefined) updateData.bhk = data.bhk;
    if (data.locality !== undefined) updateData.locality = data.locality;
    if (data.budgetDisplay !== undefined) {
      updateData.budgetDisplay = data.budgetDisplay;
      const paise = parseBudgetToPaise(data.budgetDisplay || "");
      updateData.budgetPaise = paise ? BigInt(paise) : null;
    }
    if (data.status !== undefined) {
      const transition = validateStageTransition({
        fromStage: existing.status,
        toStage: data.status,
        lostReason: data.lostReason ?? undefined,
      });
      if (!transition.allowed || !transition.canonicalTo) {
        return NextResponse.json(
          {
            error: transition.error || "Invalid stage transition.",
            code: transition.noOp ? "STAGE_UNCHANGED" : "INVALID_TRANSITION",
          },
          { status: 400 }
        );
      }
      updateData.status = transition.canonicalTo;
    }
    if (data.lostReason !== undefined) updateData.lostReason = data.lostReason;
    if (data.notes !== undefined) updateData.notes = data.notes;
    if (nextAssignedId) updateData.assignedTherapistId = nextAssignedId;
    if (nextAssignedName) updateData.assignedAgentName = nextAssignedName;

    const result = await db.lead.updateMany({
      where: { id: existing.id, companyId: session.companyId },
      data: updateData,
    });

    if (result.count !== 1) {
      return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, id: existing.id });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("Failed to update lead:", error);
    return NextResponse.json({ error: "Unable to update lead right now." }, { status: 500 });
  }
}
