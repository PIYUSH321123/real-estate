import { NextRequest, NextResponse } from "next/server";
import { store } from "@/lib/mock/store";
import { z } from "zod";

export const dynamic = "force-dynamic";

const CreateDealSchema = z.object({
  leadId: z.string().optional(),
  leadName: z.string().min(1, "Lead Name is required"),
  propertyTitle: z.string().min(1, "Property Title is required"),
  locality: z.string().optional().default("Baner"),
  builder: z.string().optional().default("Skyline Developers"),
  dealValuePaise: z.number().int().positive().optional(),
  dealValueRupees: z.number().positive().optional(),
  commissionRate: z.number().default(2.0),
  agentSplitPercent: z.number().default(50),
  agentName: z.string().default("Sameer Khan"),
});

function formatRupee(num: number): string {
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Cr`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(2)} L`;
  }
  return `₹${num.toLocaleString("en-IN")}`;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const agent = searchParams.get("agent");

    let results = store.deals;

    if (status && status !== "all") {
      results = results.filter((d) => d.status.toLowerCase() === status.toLowerCase());
    }
    if (agent && agent !== "all") {
      results = results.filter((d) => d.agentName.toLowerCase() === agent.toLowerCase());
    }

    return NextResponse.json({
      success: true,
      total: results.length,
      deals: results,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch deals" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = CreateDealSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const dealValueNum = data.dealValueRupees || (data.dealValuePaise ? Math.round(data.dealValuePaise / 100) : 14500000);
    const commAmt = Math.round((dealValueNum * data.commissionRate) / 100);
    const agentSplitAmt = Math.round((commAmt * data.agentSplitPercent) / 100);

    const newDeal = store.addDeal({
      leadName: data.leadName,
      propertyTitle: data.propertyTitle,
      locality: data.locality,
      builder: data.builder,
      dealValue: formatRupee(dealValueNum),
      commissionRate: data.commissionRate,
      commissionAmount: formatRupee(commAmt),
      agentSplit: formatRupee(agentSplitAmt),
      agentName: data.agentName,
      status: "Invoice sent",
      date: new Date().toISOString().split("T")[0],
    });

    if (data.leadId) {
      store.moveLeadStage(data.leadId, "Booked / Won");
      store.addActivity({
        leadId: data.leadId,
        type: "stage_change",
        title: "Deal Closed & Won",
        description: `Closed deal on ${data.propertyTitle} (${formatRupee(dealValueNum)}). Brokerage of ${formatRupee(commAmt)} logged.`,
        createdByName: data.agentName,
      });
    }

    return NextResponse.json({
      success: true,
      deal: newDeal,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to record deal" },
      { status: 500 }
    );
  }
}
