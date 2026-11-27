import { NextRequest, NextResponse } from "next/server";
import { store } from "@/lib/mock/store";
import { z } from "zod";

export const dynamic = "force-dynamic";

const CreateSiteVisitSchema = z.object({
  leadId: z.string().min(1, "Lead ID is required"),
  leadName: z.string().min(1, "Lead Name is required"),
  leadMobile: z.string().optional(),
  propertyId: z.string().min(1, "Property ID is required"),
  propertyTitle: z.string().min(1, "Property Title is required"),
  locality: z.string().optional().default("Baner"),
  date: z.string().min(1, "Date is required"),
  time: z.string().min(1, "Time is required"),
  agentName: z.string().optional().default("Sameer Khan"),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const leadId = searchParams.get("leadId");
    const status = searchParams.get("status");
    const agent = searchParams.get("agent");

    let results = store.siteVisits;

    if (leadId) {
      results = results.filter((v) => v.leadId === leadId);
    }
    if (status && status !== "all") {
      results = results.filter((v) => v.status === status);
    }
    if (agent && agent !== "all") {
      results = results.filter((v) => v.agentName.toLowerCase() === agent.toLowerCase());
    }

    return NextResponse.json({
      success: true,
      total: results.length,
      siteVisits: results,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch site visits" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = CreateSiteVisitSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Check for scheduling conflict
    const isConflict = store.siteVisits.some(
      (v) =>
        v.date.toLowerCase() === data.date.toLowerCase() &&
        v.time.toLowerCase() === data.time.toLowerCase() &&
        v.agentName.toLowerCase() === data.agentName.toLowerCase() &&
        v.status !== "Cancelled"
    );

    if (isConflict) {
      return NextResponse.json(
        {
          success: false,
          error: `Agent ${data.agentName} already has an inspection booked at ${data.time} on ${data.date}.`,
        },
        { status: 409 }
      );
    }

    const newVisit = store.addSiteVisit({
      leadId: data.leadId,
      leadName: data.leadName,
      leadMobile: data.leadMobile || "+91 98000 00000",
      propertyId: data.propertyId,
      propertyTitle: data.propertyTitle,
      locality: data.locality,
      date: data.date,
      time: data.time,
      agentName: data.agentName,
      status: "Confirmed",
      routeOrder: store.siteVisits.length + 1,
    });

    // Advance lead stage if in pipeline
    store.moveLeadStage(data.leadId, "Site Visit Scheduled");
    store.addActivity({
      leadId: data.leadId,
      type: "site_visit",
      title: "Site Visit Scheduled",
      description: `Walkthrough booked for ${data.propertyTitle} on ${data.date} at ${data.time}.`,
      createdByName: data.agentName,
    });

    return NextResponse.json({
      success: true,
      siteVisit: newVisit,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to schedule site visit" },
      { status: 500 }
    );
  }
}
