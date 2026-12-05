import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const leadId = searchParams.get("leadId");

    const [loans, lead] = await Promise.all([
      db.loanApplication.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { createdAt: "desc" },
      }),
      leadId
        ? db.lead.findFirst({ where: { id: leadId, companyId: ctx.companyId } })
        : Promise.resolve(null),
    ]);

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
            mobile: lead.mobile,
            budgetDisplay: lead.budgetDisplay,
            bhk: lead.bhk,
            locality: lead.locality,
          }
        : null,
    });
  } catch (error) {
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

    const body = await req.json();
    const {
      leadId,
      clientName,
      propertyTitle,
      loanAmount,
      bankPartner,
      interestRate = 8.5,
      tenureYears = 20,
      emiDisplay,
      stage = "Docs Collected",
      notes,
    } = body;

    if (!loanAmount || !bankPartner) {
      return NextResponse.json(
        { success: false, error: "loanAmount and bankPartner are required" },
        { status: 400 }
      );
    }

    const lead = leadId
      ? await db.lead.findFirst({ where: { id: String(leadId), companyId: ctx.companyId } })
      : null;

    const resolvedClientName = String(clientName || lead?.name || "Client");

    const created = await db.loanApplication.create({
      data: {
        companyId: ctx.companyId,
        leadId: lead?.id || null,
        clientName: resolvedClientName,
        propertyTitle: propertyTitle ? String(propertyTitle) : null,
        bankName: String(bankPartner),
        loanAmount: String(loanAmount),
        interestRate: Number(interestRate),
        tenureYears: Number(tenureYears),
        emiDisplay: emiDisplay ? String(emiDisplay) : null,
        stage: String(stage),
        agentName: ctx.userName,
        notes: notes ? String(notes) : null,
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
    const body = await req.json();
    const { id, stage } = body;
    if (!id || !stage) {
      return NextResponse.json({ error: "id and stage are required" }, { status: 400 });
    }
    await db.loanApplication.updateMany({
      where: { id: String(id), companyId: ctx.companyId },
      data: { stage: String(stage) },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to update loan stage:", error);
    return NextResponse.json({ error: "Failed to update loan" }, { status: 500 });
  }
}
