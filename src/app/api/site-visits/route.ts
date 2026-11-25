import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";

export async function GET() {
  try {
    return NextResponse.json({ siteVisits: gharsetuStore.siteVisits }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch site visits:", error);
    return NextResponse.json({ error: "Unable to load site visits." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.leadName || !body.propertyTitle) {
      return NextResponse.json(
        { error: "leadName and propertyTitle are required." },
        { status: 400 }
      );
    }

    const agent = body.agentName || "Sameer Khan";
    const date = body.date || "This Saturday";
    const time = body.time || "11:00 AM";

    // Non-negotiable backend check: 409 Conflict for overlapping visits per agent
    const isConflict = gharsetuStore.siteVisits.some(
      (v) =>
        v.date.toLowerCase() === date.toLowerCase() &&
        v.time.toLowerCase() === time.toLowerCase() &&
        v.agentName.toLowerCase() === agent.toLowerCase() &&
        v.status !== "Cancelled"
    );

    if (isConflict) {
      return NextResponse.json(
        {
          error: "Scheduling Conflict",
          message: `Agent ${agent} already has a site visit scheduled at ${time} on ${date}.`,
        },
        { status: 409 }
      );
    }

    const created = gharsetuStore.addSiteVisit({
      leadId: body.leadId || `lead-${Date.now()}`,
      leadName: body.leadName,
      leadMobile: body.leadMobile || "+91 98000 00000",
      propertyId: body.propertyId || "skyline",
      propertyTitle: body.propertyTitle,
      locality: body.locality || "Baner",
      date,
      time,
      status: body.status || "Confirmed",
      agentName: agent,
      routeOrder: gharsetuStore.siteVisits.length + 1,
    });

    return NextResponse.json({ siteVisit: created }, { status: 201 });
  } catch (error) {
    console.error("Failed to schedule site visit:", error);
    return NextResponse.json(
      { error: "Internal server error while scheduling site visit." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ error: "Visit ID is required." }, { status: 400 });
    }

    const { id, ...updates } = body;
    gharsetuStore.updateSiteVisit(id, updates);

    return NextResponse.json({ success: true, message: "Site visit updated successfully." });
  } catch (error) {
    console.error("Failed to update site visit:", error);
    return NextResponse.json(
      { error: "Internal server error while updating site visit." },
      { status: 500 }
    );
  }
}
