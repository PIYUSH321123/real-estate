import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import {
  formatRupeeShort,
  getCrmSessionContext,
  loadFullCrmBootstrap,
  parseBudgetToPaise,
} from "@/lib/crm-db";
import { normalizePhone, toE164 } from "@/lib/utils/phone-normalize";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { LeadSource, LeadStatus } from "@/types/real-estate";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const checkPhone = searchParams.get("checkDuplicate");
    if (checkPhone) {
      const norm = normalizePhone(checkPhone);
      const phoneE164 = toE164(checkPhone);
      const contact = await db.contact.findFirst({
        where: {
          companyId: ctx.companyId,
          OR: [{ phoneE164 }, { phoneE164: norm }],
        },
      });
      if (contact) {
        const matchingLeads = await db.lead.findMany({
          where: {
            companyId: ctx.companyId,
            OR: [{ contactId: contact.id }, { phoneE164 }, { mobile: checkPhone }],
          },
        });
        return NextResponse.json({
          isDuplicate: true,
          contact,
          leads: matchingLeads,
        });
      }
      return NextResponse.json({ isDuplicate: false });
    }

    const bootstrap = await loadFullCrmBootstrap(ctx.companyId);
    const role = (searchParams.get("role") as string) || ctx.userRole;
    const agentName = searchParams.get("agentName") || ctx.userName;
    const search = (searchParams.get("search") || "").toLowerCase().trim();
    const stage = searchParams.get("stage");
    const source = searchParams.get("source");
    const agent = searchParams.get("agent");

    let leads = [...bootstrap.leads];

    if (role === "SALES_AGENT") {
      leads = leads.filter(
        (l) => (l.assignedAgent || "").toLowerCase().trim() === agentName.toLowerCase().trim()
      );
    } else if (agent && agent !== "all") {
      leads = leads.filter((l) => (l.assignedAgent || "").toLowerCase() === agent.toLowerCase());
    }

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

    return NextResponse.json({
      leads,
      total: leads.length,
      contacts: bootstrap.contacts,
      siteVisits: bootstrap.siteVisits,
      followUps: bootstrap.followUps,
    });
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
    const ctx = await getCrmSessionContext();

    let companyId = ctx?.companyId || null;
    if (!companyId && body.companySlug) {
      const comp = await db.company.findUnique({
        where: { slug: String(body.companySlug).toLowerCase().trim() },
        select: { id: true },
      });
      companyId = comp?.id || null;
    }
    if (!companyId && (body.inquiryType || body.source === "Website")) {
      const comp = await db.company.findFirst({
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      companyId = comp?.id || null;
    }

    if (!companyId) {
      return NextResponse.json({ error: "Authentication or agency workspace required" }, { status: 401 });
    }

    const name = String(body.name || "").trim();
    const mobile = String(body.mobile || "").trim();
    if (!name || !mobile) {
      return NextResponse.json(
        { error: "Client name and mobile number are required." },
        { status: 400 }
      );
    }

    const email = body.email ? String(body.email).trim() : undefined;
    const bhk = String(body.bhk || "").trim();
    const locality = String(body.locality || "").trim();
    const budgetDisplay = String(body.budgetDisplay || "").trim();
    const source = String(body.source || "Direct enquiry");
    const assignedAgent = String(body.assignedAgent || ctx?.userName || "Unassigned");
    const phoneE164 = toE164(mobile);

    const existingContact = await db.contact.findFirst({
      where: { companyId, phoneE164 },
    });

    if (existingContact && !body.forceCreateReason && !body.allowDuplicate && !body.inquiryType) {
      const activeLeads = await db.lead.findMany({
        where: { companyId, contactId: existingContact.id },
      });
      return NextResponse.json(
        {
          error: "Duplicate Contact Detected",
          message: `A client with mobile ${existingContact.phoneE164} already exists (${existingContact.name}).`,
          isDuplicate: true,
          existingContact,
          activeLeads,
        },
        { status: 409 }
      );
    }

    const contact =
      existingContact ||
      (await db.contact.create({
        data: {
          companyId,
          name,
          phoneE164,
          email: email || null,
          city: body.city ? String(body.city) : null,
        },
      }));

    const budgetPaiseNum = parseBudgetToPaise(budgetDisplay);
    const calc = calculateLeadScore({
      status: "New",
      budgetDisplay,
      budgetPaise: budgetPaiseNum,
      bhk,
      locality,
      source: source as LeadSource,
    });

    const leadRow = await db.lead.upsert({
      where: {
        companyId_mobile: { companyId, mobile: phoneE164 },
      },
      update: {
        bhk: bhk || undefined,
        locality: locality || undefined,
        budgetDisplay: budgetDisplay || undefined,
        budgetPaise: budgetPaiseNum ? BigInt(budgetPaiseNum) : undefined,
        score: Math.min(100, calc.score + 10),
        notes: body.notes ? String(body.notes) : undefined,
      },
      create: {
        companyId,
        contactId: contact.id,
        name,
        mobile: phoneE164,
        phoneE164,
        email: email || null,
        city: body.city ? String(body.city) : null,
        bhk: bhk || null,
        locality: locality || null,
        budgetPaise: budgetPaiseNum ? BigInt(budgetPaiseNum) : null,
        budgetDisplay: budgetDisplay || null,
        score: calc.score,
        source,
        status: body.inquiryType === "visit" ? "Site visit scheduled" : "New",
        notes: body.notes ? String(body.notes) : null,
        assignedAgentName: assignedAgent,
        assignedTherapistId: ctx?.userId || null,
      },
    });

    await db.leadActivity.create({
      data: {
        leadId: leadRow.id,
        type: body.inquiryType === "visit" ? "site_visit" : "form",
        title: body.inquiryType === "visit" ? "Site Visit Booked" : "Lead Created",
        description: `Lead registered via ${source}${bhk ? ` for ${bhk}` : ""}${locality ? ` in ${locality}` : ""}.`,
        operator: ctx?.userName || assignedAgent,
      },
    });

    const todayIso = new Date().toISOString().split("T")[0];
    const followUp = await db.followUpTask.create({
      data: {
        companyId,
        leadId: leadRow.id,
        leadName: leadRow.name,
        leadMobile: leadRow.mobile,
        leadBhk: leadRow.bhk,
        leadLocality: leadRow.locality,
        task: `Initial qualification call for ${leadRow.name}`,
        taskType: "call",
        agentName: assignedAgent,
        dueDate: todayIso,
        dueTime: "In 15 mins",
        status: "Due today",
        priority: "High",
        autoRuleTrigger: "new_lead_15m",
      },
    });

    let siteVisit = null;
    if (body.inquiryType === "visit" && body.propertyId) {
      const prop = await db.property.findFirst({
        where: {
          companyId,
          OR: [{ id: String(body.propertyId) }, { slug: String(body.propertyId) }],
        },
      });
      if (prop) {
        siteVisit = await db.siteVisit.create({
          data: {
            companyId,
            leadId: leadRow.id,
            propertyId: prop.id,
            agentName: assignedAgent,
            scheduledDate: String(body.preferredDay || todayIso),
            scheduledTime: "11:00 AM",
            status: "Confirmed",
          },
        });
      }
    }

    await db.notification.create({
      data: {
        companyId,
        userName: assignedAgent,
        type: "hot_lead_inbound",
        title: "New Lead Assigned",
        message: `${leadRow.name} (${leadRow.bhk || "Enquiry"}, ${leadRow.budgetDisplay || "Budget TBD"}) via ${source}.`,
        linkUrl: `/leads/${leadRow.id}`,
        severity: "urgent",
        isUrgent: true,
      },
    });

    await db.auditLog.create({
      data: {
        companyId,
        entityType: "lead",
        entityId: leadRow.id,
        action: "CREATE",
        actorId: ctx?.userId || "website",
        actorName: ctx?.userName || assignedAgent,
        actorRole: ctx?.userRole || "SALES_AGENT",
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Lead registered in database.",
        leadId: leadRow.id,
        lead: {
          id: leadRow.id,
          name: leadRow.name,
          mobile: leadRow.mobile,
          email: leadRow.email || undefined,
          bhk: leadRow.bhk || "",
          locality: leadRow.locality || "",
          city: leadRow.city || "",
          budgetDisplay: leadRow.budgetDisplay || formatRupeeShort(leadRow.budgetPaise || 0, true),
          source: leadRow.source as LeadSource,
          assignedAgent: leadRow.assignedAgentName || "Unassigned",
          status: (leadRow.status as LeadStatus) || "New",
          score: leadRow.score,
          heat: leadRow.score >= 75 ? "Hot" : leadRow.score >= 45 ? "Warm" : "Cold",
          createdAt: leadRow.createdAt.toISOString(),
        },
        followUp,
        siteVisit,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create lead:", error);
    return NextResponse.json(
      { error: "Unable to create lead right now." },
      { status: 500 }
    );
  }
}
