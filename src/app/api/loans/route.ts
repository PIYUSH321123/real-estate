import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import {
  assertLeadInCompany,
  handleTenantGuardError,
  requireAnyPermission,
  scopeByOwnership,
} from "@/lib/tenant-guard";

const CreateLoanSchema = z
  .object({
    leadId: z.string().min(1).max(64).optional(),
    clientName: z.string().max(120).optional(),
    propertyTitle: z.string().max(200).optional(),
    loanAmount: z.string().min(1, "loanAmount is required").max(64),
    bankPartner: z.string().min(1, "bankPartner is required").max(120),
    interestRate: z.number().min(0).max(50).optional().default(8.5),
    tenureYears: z.number().int().min(1).max(40).optional().default(20),
    emiDisplay: z.string().max(64).optional(),
    stage: z.string().max(64).optional().default("Docs Collected"),
    notes: z.string().max(2000).optional(),
  })
  .strict();

const PatchLoanSchema = z
  .object({
    id: z.string().min(1).max(64),
    stage: z.string().min(1).max(64),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["deals:view_all", "deals:view_team", "deals:view_own"]);

    const { searchParams } = new URL(req.url);
    const leadId = searchParams.get("leadId");

    const loanWhere = scopeByOwnership(
      ctx,
      { companyId: ctx.companyId },
      { viewAllPermissions: ["deals:view_all", "deals:view_team"], ownerNameField: "agentName" }
    );

    const [loans, lead] = await Promise.all([
      db.loanApplication.findMany({
        where: loanWhere,
        orderBy: { createdAt: "desc" },
      }),
      leadId ? assertLeadInCompany(leadId, ctx.companyId) : Promise.resolve(null),
    ]);

    const canViewFullPhone = hasPermission(ctx.userRole, "phone:view_full");
    return NextResponse.json({
      success: true,
      loans: loans.map((l) => ({
        id: l.id,
        leadId: l.leadId || undefined,
        clientName: l.clientName,
        propertyTitle: l.propertyTitle || undefined,
        bankName: l.bankName,
        loanAmount: l.loanAmount,
        interestRate: l.interestRate,
        tenureYears: l.tenureYears,
        emiDisplay: l.emiDisplay || undefined,
        stage: l.stage,
        agentName: l.agentName || undefined,
        notes: l.notes || undefined,
        createdAt: l.createdAt.toISOString(),
      })),
      benchmarks: {
        foirLimit: 0.5,
        maxTenorYears: 30,
        standardTenorYears: 20,
        standardInterestRate: 8.5,
      },
      leadContext: lead
        ? {
            id: lead.id,
            name: lead.name,
            mobile: canViewFullPhone ? lead.mobile : maskPhoneNumber(lead.mobile),
            budgetDisplay: lead.budgetDisplay,
            bhk: lead.bhk,
            locality: lead.locality,
          }
        : null,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch loan applications:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch loan applications" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["deals:create", "deals:view_all", "deals:view_own"]);

    const rawBody = await req.json();
    const parsed = CreateLoanSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const {
      leadId,
      clientName,
      propertyTitle,
      loanAmount,
      bankPartner,
      interestRate,
      tenureYears,
      emiDisplay,
      stage,
      notes,
    } = parsed.data;

    const lead = leadId ? await assertLeadInCompany(leadId, ctx.companyId) : null;
    const resolvedClientName = clientName || lead?.name || "Client";

    const created = await db.loanApplication.create({
      data: {
        companyId: ctx.companyId,
        leadId: lead?.id || null,
        clientName: resolvedClientName,
        propertyTitle: propertyTitle || null,
        bankName: bankPartner,
        loanAmount,
        interestRate,
        tenureYears,
        emiDisplay: emiDisplay || null,
        stage,
        agentName: ctx.userName,
        notes: notes || null,
      },
    });

    if (lead) {
      await db.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "note",
          title: "Loan Application Initiated",
          description: `Logged ${loanAmount} home loan application with ${bankPartner}.`,
          operator: ctx.userName,
        },
      });
    }

    await db.notification.create({
      data: {
        companyId: ctx.companyId,
        userId: ctx.userId,
        userName: ctx.userName,
        type: "money",
        title: "Loan Application Logged",
        message: `Sanction file of ${loanAmount} logged for ${resolvedClientName} (${bankPartner}).`,
        linkUrl: "/loan-emi",
        severity: "info",
      },
    });

    return NextResponse.json({ success: true, loan: created }, { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to create loan application:", error);
    return NextResponse.json(
      { success: false, error: "Failed to log loan application" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["deals:edit", "deals:create"]);

    const rawBody = await req.json();
    const parsed = PatchLoanSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { id, stage } = parsed.data;
    const updated = await db.loanApplication.updateMany({
      where: { id, companyId: ctx.companyId },
      data: { stage },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: "Loan application not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update loan stage:", error);
    return NextResponse.json({ error: "Failed to update loan" }, { status: 500 });
  }
}
