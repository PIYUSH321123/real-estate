import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";
import { normalizePhone } from "@/lib/utils/phone-normalize";
import { UserRole } from "@/types/real-estate";
import { processWebsiteLead } from "@/lib/services/lead-service";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    // Pre-flight duplicate check: /api/leads?checkDuplicate=9890145210
    const checkPhone = searchParams.get("checkDuplicate");
    if (checkPhone) {
      const norm = normalizePhone(checkPhone);
      const contact = gharsetuStore.findContactByPhone(norm);
      if (contact) {
        const matchingLeads = gharsetuStore.leads.filter(
          (l) => l.normalizedPhone === norm || l.contactId === contact.id
        );
        return NextResponse.json({
          isDuplicate: true,
          contact,
          leads: matchingLeads,
        });
      }
      return NextResponse.json({ isDuplicate: false });
    }

    // Role-based access control scoping
    const role = (searchParams.get("role") || "ADMIN") as UserRole;
    const agentName = searchParams.get("agentName") || "Sameer Khan";
    const search = (searchParams.get("search") || "").toLowerCase().trim();
    const stage = searchParams.get("stage");
    const source = searchParams.get("source");
    const agent = searchParams.get("agent");

    let leads = [...gharsetuStore.leads];

    // Filter by role scope: Sales Agent sees only assigned leads
    if (role === "SALES_AGENT") {
      leads = leads.filter(
        (l) => (l.assignedAgent || "").toLowerCase().trim() === agentName.toLowerCase().trim()
      );
    } else if (agent && agent !== "all") {
      leads = leads.filter((l) => (l.assignedAgent || "").toLowerCase() === agent.toLowerCase());
    }

    // Additional filters
    if (stage && stage !== "all") {
      leads = leads.filter((l) => l.status === stage);
    }
    if (source && source !== "all") {
      leads = leads.filter((l) => l.source === source);
    }
    if (search) {
      leads = leads.filter(
        (l) =>
          l.name.toLowerCase().includes(search) ||
          l.mobile.includes(search) ||
          l.locality.toLowerCase().includes(search) ||
          l.bhk.toLowerCase().includes(search)
      );
    }

    return NextResponse.json(
      {
        leads,
        total: leads.length,
        contacts: gharsetuStore.contacts,
        siteVisits: gharsetuStore.siteVisits,
        followUps: gharsetuStore.followUps,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to load CRM leads:", error);
    return NextResponse.json(
      { error: "Unable to load CRM leads right now." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // 1. If it's a website booking / inquiry, process full website lead flow
    if (body.inquiryType || body.propertyTitle || body.propertyId || body.preferredDay || body.source === "Website") {
      const result = processWebsiteLead(body);
      return NextResponse.json(result, { status: result.success ? 200 : 400 });
    }

    const {
      name,
      mobile,
      email,
      bhk = "2 BHK",
      locality = "Baner",
      budgetDisplay = "₹1.2 Cr",
      source = "Direct enquiry",
      assignedAgent = "Sameer Khan",
      forceCreateReason,
      notes,
    } = body;

    if (!name || !mobile) {
      return NextResponse.json(
        { error: "Client name and mobile number are required." },
        { status: 400 }
      );
    }

    const normPhone = normalizePhone(mobile);

    // Duplicate Check: Check if normalized phone or email already exists
    const existingContact = gharsetuStore.findContactByPhone(normPhone);
    const existingByEmail = email ? gharsetuStore.findContactByEmail(email) : undefined;
    const match = existingContact || existingByEmail;

    if (match && !forceCreateReason && !body.allowDuplicate) {
      const activeLeads = gharsetuStore.leads.filter(
        (l) => l.normalizedPhone === normPhone || l.contactId === match.id
      );

      return NextResponse.json(
        {
          error: "Duplicate Contact Detected",
          message: `A client with mobile ${match.phone} already exists (${match.name}).`,
          isDuplicate: true,
          existingContact: match,
          activeLeads,
        },
        { status: 409 }
      );
    }

    // Create the lead
    const newLead = gharsetuStore.addLead({
      name,
      mobile,
      email,
      bhk,
      locality,
      city: "Pune",
      budgetDisplay,
      source,
      assignedAgent,
      status: "New",
      forceCreateReason: forceCreateReason || (match ? "Linked to existing contact" : undefined),
      notes,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Lead created successfully",
        lead: newLead,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create lead:", error);
    return NextResponse.json(
      { error: "Internal server error while creating lead." },
      { status: 500 }
    );
  }
}
