import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext, parseBudgetToPaise } from "@/lib/crm-db";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const builder = searchParams.get("builder");

    const rows = await db.deal.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { createdAt: "desc" },
      include: { lead: { select: { name: true, locality: true } } },
    });

    let deals = rows.map((d) => ({
      id: d.id,
      leadName: d.lead?.name || "",
      propertyTitle: d.propertyTitle || "",
      locality: d.locality || d.lead?.locality || "",
      builder: d.builder || "",
      dealValue: formatRupeeShort(d.dealValuePaise, true),
      commissionRate: d.commissionRate ?? 2.0,
      commissionAmount: formatRupeeShort(d.brokeragePaise, true),
      agentSplit: d.agentSplit || "₹0",
      agentName: d.agentName || "Unassigned",
      status: d.status,
      date: d.createdAt.toISOString().split("T")[0],
      dueDate: d.dueDate || undefined,
      brokeragePaise: Number(d.brokeragePaise),
    }));

    if (status) {
      deals = deals.filter((d) => d.status.toLowerCase() === status.toLowerCase());
    }
    if (builder) {
      deals = deals.filter((d) => d.builder.toLowerCase().includes(builder.toLowerCase()));
    }

    const toLakhs = (items: typeof deals) =>
      items.reduce((sum, d) => sum + d.brokeragePaise / 100 / 100000, 0);

    const earned = toLakhs(deals.filter((d) => d.status === "Received"));
    const pending = toLakhs(deals.filter((d) => d.status === "Invoice sent" || d.status === "Pending"));
    const overdue = toLakhs(deals.filter((d) => d.status === "Overdue 12d"));

    return NextResponse.json({
      success: true,
      deals,
      totalCount: deals.length,
      metrics: {
        totalEarnedLakhs: earned.toFixed(2),
        pendingPayoutLakhs: pending.toFixed(2),
        overduePayoutLakhs: overdue.toFixed(2),
        overdueCount: deals.filter((d) => d.status === "Overdue 12d").length,
      },
    });
  } catch (error) {
    console.error("Failed to fetch commissions:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch deals and commissions" },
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
      leadName,
      propertyTitle,
      locality = "",
      builder = "",
      dealValue,
      commissionRate = 2.0,
      commissionAmount,
      agentSplit,
      agentName,
    } = body;

    if (!propertyTitle || !dealValue) {
      return NextResponse.json(
        { success: false, error: "propertyTitle and dealValue are required" },
        { status: 400 }
      );
    }

    let targetLead = leadId
      ? await db.lead.findFirst({ where: { id: String(leadId), companyId: ctx.companyId } })
      : null;

    if (!targetLead && leadName) {
      targetLead = await db.lead.findFirst({
        where: { companyId: ctx.companyId, name: { equals: String(leadName), mode: "insensitive" } },
      });
    }

    if (!targetLead) {
      return NextResponse.json(
        { success: false, error: "Please select a valid lead from the database." },
        { status: 400 }
      );
    }

    const dealValuePaise = parseBudgetToPaise(String(dealValue));
    const brokeragePaise = commissionAmount
      ? parseBudgetToPaise(String(commissionAmount))
      : Math.round((dealValuePaise * Number(commissionRate)) / 100);

    const created = await db.deal.create({
      data: {
        companyId: ctx.companyId,
        leadId: targetLead.id,
        dealValuePaise: BigInt(dealValuePaise),
        brokeragePaise: BigInt(brokeragePaise),
        propertyTitle: String(propertyTitle),
        locality: String(locality || targetLead.locality || ""),
        builder: String(builder),
        commissionRate: Number(commissionRate),
        agentSplit: String(agentSplit || formatRupeeShort(Math.round(brokeragePaise / 2), true)),
        agentName: String(agentName || ctx.userName),
        status: "Invoice sent",
      },
    });

    await db.lead.update({
      where: { id: targetLead.id },
      data: { status: "Won" },
    });

    await db.leadActivity.create({
      data: {
        leadId: targetLead.id,
        type: "stage_change",
        title: "Deal Closed & Won",
        description: `Closed ${propertyTitle} (${dealValue}) with commission ${formatRupeeShort(brokeragePaise, true)}.`,
        operator: ctx.userName,
      },
    });

    return NextResponse.json({ success: true, deal: created }, { status: 201 });
  } catch (error) {
    console.error("Failed to log deal:", error);
    return NextResponse.json(
      { success: false, error: "Failed to log deal commission" },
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
    const { id, status } = body;

    if (!id || !status) {
      return NextResponse.json(
        { success: false, error: "Missing deal id or status" },
        { status: 400 }
      );
    }

    await db.deal.updateMany({
      where: { id: String(id), companyId: ctx.companyId },
      data: { status: String(status) },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to update deal status:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update deal status" },
      { status: 500 }
    );
  }
}
