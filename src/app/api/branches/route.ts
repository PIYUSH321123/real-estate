import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getAdminSession } from "@/lib/auth-server";
import { handleAuthError, requireRole, requireUser } from "@/lib/auth/guards";
import { createBranchForCompany, getBranchesByCompanyId } from "@/services/branch.service";

const companySlugSchema = z.string().regex(/^[a-z0-9-]{2,63}$/);

const createBranchBodySchema = z
  .object({
    companySlug: z.string().optional(),
    name: z.string().trim().min(1).max(160),
    address: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export async function GET(request: NextRequest) {
  try {
    const adminSession = await getAdminSession();
    let companyId: string;

    if (adminSession) {
      const { searchParams } = new URL(request.url);
      const parsedSlug = companySlugSchema.safeParse(
        (searchParams.get("companySlug") || "").toLowerCase().trim()
      );
      if (!parsedSlug.success) {
        return NextResponse.json(
          { success: false, message: "Valid companySlug query parameter is required." },
          { status: 400 }
        );
      }
      const company = await db.company.findUnique({
        where: { slug: parsedSlug.data },
        select: { id: true },
      });
      if (!company) {
        return NextResponse.json({ success: false, message: "Company not found." }, { status: 404 });
      }
      companyId = company.id;
    } else {
      const session = await requireUser();
      companyId = session.companyId;
    }

    const branches = await getBranchesByCompanyId(companyId);

    return NextResponse.json({
      success: true,
      branches,
    });
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;

    console.error("Error in GET /api/branches:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const adminSession = await getAdminSession();
    let companyId: string;

    const body = await request.json().catch(() => null);
    const parsed = createBranchBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Invalid branch payload." },
        { status: 400 }
      );
    }

    if (adminSession) {
      const slugParsed = companySlugSchema.safeParse(
        (parsed.data.companySlug || "").toLowerCase().trim()
      );
      if (!slugParsed.success) {
        return NextResponse.json(
          { success: false, message: "Valid companySlug is required." },
          { status: 400 }
        );
      }
      const company = await db.company.findUnique({
        where: { slug: slugParsed.data },
        select: { id: true },
      });
      if (!company) {
        return NextResponse.json({ success: false, message: "Company not found." }, { status: 404 });
      }
      companyId = company.id;
    } else {
      const session = await requireRole("ADMIN");
      companyId = session.companyId;
    }

    const newBranch = await createBranchForCompany(companyId, {
      name: parsed.data.name,
      address: parsed.data.address,
    });

    return NextResponse.json({
      success: true,
      branch: newBranch,
    });
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;

    const errObj =
      typeof error === "object" && error !== null
        ? (error as { statusCode?: number; message?: string })
        : {};
    if (errObj.statusCode === 400 || errObj.statusCode === 404) {
      return NextResponse.json(
        { success: false, message: errObj.message || "Request rejected." },
        { status: errObj.statusCode }
      );
    }

    console.error("Error in POST /api/branches:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}
