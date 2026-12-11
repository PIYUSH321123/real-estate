import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getAdminSession } from "@/lib/auth-server";
import { handleAuthError, requireRole, requireUser } from "@/lib/auth/guards";
import {
  createStaffMemberForCompany,
  getStaffMembersByCompanyId,
  getStaffMembersByCompanySlug,
} from "@/services/staff.service";

const companySlugSchema = z.string().regex(/^[a-z0-9-]{2,63}$/);

const createStaffBodySchema = z
  .object({
    companySlug: z.string().optional(),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255),
    password: z.string().min(8).max(128),
    role: z.string().trim().optional(),
    branchId: z.string().trim().max(64).nullable().optional(),
    address: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export async function GET(request: NextRequest) {
  try {
    const adminSession = await getAdminSession();
    if (adminSession) {
      const { searchParams } = new URL(request.url);
      const rawSlug = searchParams.get("companySlug") || "";
      const parsedSlug = companySlugSchema.safeParse(rawSlug.toLowerCase().trim());
      if (!parsedSlug.success) {
        return NextResponse.json(
          { success: false, message: "Valid companySlug query parameter is required." },
          { status: 400 }
        );
      }
      const staffMembers = await getStaffMembersByCompanySlug(parsedSlug.data);
      return NextResponse.json({ success: true, staff: staffMembers });
    }

    const session = await requireUser();
    const staffMembers = await getStaffMembersByCompanyId(session.companyId);

    return NextResponse.json({
      success: true,
      staff: staffMembers,
    });
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;

    const statusCode =
      typeof error === "object" && error !== null && "statusCode" in error
        ? Number((error as { statusCode?: number }).statusCode)
        : 500;
    if (statusCode === 404) {
      return NextResponse.json({ success: false, message: "Company not found." }, { status: 404 });
    }
    console.error("Error in GET /api/staff:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const adminSession = await getAdminSession();
    let actorRole: "SUPER_ADMIN" | "ADMIN";
    let sessionCompanyId: string | null = null;

    if (adminSession) {
      actorRole = "SUPER_ADMIN";
    } else {
      const userSession = await requireRole("ADMIN");
      actorRole = "ADMIN";
      sessionCompanyId = userSession.companyId;
    }

    const body = await request.json().catch(() => null);
    const parsed = createStaffBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Invalid staff payload." },
        { status: 400 }
      );
    }

    let targetCompanyId = sessionCompanyId;
    if (actorRole === "SUPER_ADMIN") {
      const slugParsed = companySlugSchema.safeParse(
        (parsed.data.companySlug || "").toLowerCase().trim()
      );
      if (!slugParsed.success) {
        return NextResponse.json(
          { success: false, message: "Valid companySlug is required for super admin." },
          { status: 400 }
        );
      }
      const company = await db.company.findUnique({
        where: { slug: slugParsed.data },
        select: { id: true },
      });
      if (!company) {
        return NextResponse.json(
          { success: false, message: "Company not found." },
          { status: 404 }
        );
      }
      targetCompanyId = company.id;
    }

    const newStaff = await createStaffMemberForCompany(
      targetCompanyId!,
      {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        role: parsed.data.role,
        branchId: parsed.data.branchId,
        address: parsed.data.address,
      },
      actorRole
    );

    return NextResponse.json({
      success: true,
      staff: newStaff,
    });
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;

    const errObj =
      typeof error === "object" && error !== null
        ? (error as { statusCode?: number; message?: string })
        : {};
    if (errObj.statusCode === 400 || errObj.statusCode === 403 || errObj.statusCode === 404) {
      return NextResponse.json(
        { success: false, message: errObj.message || "Request rejected." },
        { status: errObj.statusCode }
      );
    }

    console.error("Error in POST /api/staff:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}
