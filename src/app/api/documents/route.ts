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
    const dealName = searchParams.get("dealName");
    const status = searchParams.get("status");

    let docs = await db.documentRecord.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { createdAt: "desc" },
    });

    if (dealName) {
      docs = docs.filter((d) => d.dealName.toLowerCase() === dealName.toLowerCase());
    }
    if (status) {
      docs = docs.filter((d) => d.status.toLowerCase() === status.toLowerCase());
    }

    return NextResponse.json({
      success: true,
      documents: docs,
      totalCount: docs.length,
      verifiedCount: docs.filter(
        (d) => d.status === "Verified" || d.status === "Received" || d.status === "Signed"
      ).length,
    });
  } catch (error) {
    console.error("Failed to fetch documents:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch document checklists" },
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
    const { dealName, docTitle, requiredFor = "Legal & Registration", status = "Missing", note = "" } = body;

    if (!dealName || !docTitle) {
      return NextResponse.json(
        { success: false, error: "Missing dealName or docTitle" },
        { status: 400 }
      );
    }

    const newDoc = await db.documentRecord.create({
      data: {
        companyId: ctx.companyId,
        dealName: String(dealName),
        docTitle: String(docTitle),
        status: String(status),
        note: String(note || "Requested from buyer/seller"),
        requiredFor: String(requiredFor),
      },
    });

    await db.notification.create({
      data: {
        companyId: ctx.companyId,
        userName: ctx.userName,
        type: "document",
        title: "Document Request Created",
        message: `Document checklist item added: ${docTitle} (${dealName}).`,
        linkUrl: "/documents",
        severity: "info",
      },
    });

    return NextResponse.json({ success: true, document: newDoc }, { status: 201 });
  } catch (error) {
    console.error("Failed to create document:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create document request" },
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
    const { id, status, note } = body;

    if (!id || !status) {
      return NextResponse.json(
        { success: false, error: "Missing document id or status" },
        { status: 400 }
      );
    }

    await db.documentRecord.updateMany({
      where: { id: String(id), companyId: ctx.companyId },
      data: {
        status: String(status),
        ...(note !== undefined ? { note: String(note) } : {}),
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to update document:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update document status" },
      { status: 500 }
    );
  }
}
