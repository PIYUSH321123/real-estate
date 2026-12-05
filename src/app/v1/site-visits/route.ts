import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";

export const dynamic = "force-dynamic";

const CreateSiteVisitSchema = z.object({
  leadId: z.string().min(1, "Lead ID is required"),
  propertyId: z.string().min(1, "Property ID is required"),
  date: z.string().min(1, "Date is required"),
  time: z.string().min(1, "Time is required"),
  agentName: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const leadId = searchParams.get("leadId");
    const status = searchParams.get("status");
    const agent = searchParams.get("agent");

    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);
    let results = bootstrap.siteVisits;

    if (leadId) results = results.filter((v) => v.leadId === leadId);
    if (status && status !== "all") results = results.filter((v) => v.status === status);
    if (agent && agent !== "all") results = results.filter((v) => v.agentName.toLowerCase() === agent.toLowerCase());

    return NextResponse.json({ success: true, total: results.length, siteVisits: results });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to fetch site visits" },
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
    const parsed = CreateSiteVisitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const visit = await db.siteVisit.create({
      data: {
        companyId: ctx.companyId,
        leadId: data.leadId,
        propertyId: data.propertyId,
        agentId: ctx.userId,
        agentName: data.agentName || ctx.userName,
        scheduledDate: data.date,
        scheduledTime: data.time,
        status: "Confirmed",
      },
    });

    return NextResponse.json({ success: true, siteVisit: visit }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to schedule visit" },
      { status: 500 }
    );
  }
}
