import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { formatRupeeShort, getCrmSessionContext } from "@/lib/crm-db";

export const dynamic = "force-dynamic";

const CreateDealSchema = z.object({
  leadId: z.string().min(1, "Lead ID is required"),
  propertyTitle: z.string().min(1, "Property Title is required"),
  locality: z.string().optional().default(""),
  builder: z.string().optional().default(""),
  dealValuePaise: z.number().int().positive().optional(),
  dealValueRupees: z.number().positive().optional(),
  commissionRate: z.number().default(2.0),
  agentSplitPercent: z.number().default(50),
  agentName: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const agent = searchParams.get("agent");

    const rows = await db.deal.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { createdAt: "desc" },
      include: { lead: { select: { name: true, locality: true } } },
    });

    let results = rows.map((d) => ({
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
    }));

    if (status && status !== "all") {
      results = results.filter((d) => d.status.toLowerCase() === status.toLowerCase());
    }
    if (agent && agent !== "all") {
      results = results.filter((d) => d.agentName.toLowerCase() === agent.toLowerCase());
    }

    return NextResponse.json({ success: true, total: results.length, deals: results });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to fetch deals" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = CreateDealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const dealValuePaise = data.dealValuePaise ?? Math.round((data.dealValueRupees || 0) * 100);
    const brokeragePaise = Math.round((dealValuePaise * data.commissionRate) / 100);
    const splitPaise = Math.round((brokeragePaise * data.agentSplitPercent) / 100);

    const deal = await db.deal.create({
      data: {
        companyId: ctx.companyId,
        leadId: data.leadId,
        dealValuePaise: BigInt(dealValuePaise),
        brokeragePaise: BigInt(brokeragePaise),
        propertyTitle: data.propertyTitle,
        locality: data.locality,
        builder: data.builder,
        commissionRate: data.commissionRate,
        agentSplit: formatRupeeShort(splitPaise, true),
        agentName: data.agentName || ctx.userName,
        status: "Pending",
      },
    });

    return NextResponse.json({ success: true, deal }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to create deal" },
      { status: 500 }
    );
  }
}
