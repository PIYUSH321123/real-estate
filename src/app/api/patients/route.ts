import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getAdminSession } from "@/lib/auth-server";
import { handleAuthError, requireUser } from "@/lib/auth/guards";
import {
  createPatientForCompany,
  getPatientsByCompanyId,
  updatePatientForCompany,
} from "@/services/patient.service";

const companySlugSchema = z.string().regex(/^[a-z0-9-]{2,63}$/);

const patientFieldsSchema = {
  companySlug: z.string().optional(),
  name: z.string().trim().min(1).max(160),
  dob: z.union([z.string(), z.date()]),
  gender: z.string().trim().max(32).optional(),
  blood_group: z.string().trim().max(16).nullable().optional(),
  mobile: z.string().trim().min(5).max(32),
  alt_mobile: z.string().trim().max(32).nullable().optional(),
  email: z.string().trim().max(255).nullable().optional(),
  occupation: z.string().trim().max(160).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  height: z.union([z.number(), z.string()]).optional(),
  weight: z.union([z.number(), z.string()]).optional(),
  bmi: z.string().trim().max(32).nullable().optional(),
  bp: z.string().trim().max(32).nullable().optional(),
  condition: z.string().trim().max(500).nullable().optional(),
  assigned_therapist_id: z.string().trim().max(64).nullable().optional(),
  sessions_total: z.union([z.number(), z.string()]).optional(),
  balance: z.union([z.number(), z.string()]).optional(),
  medical_history: z.unknown().optional(),
  emergency_contact: z.unknown().optional(),
  documents: z.unknown().optional(),
  timeline: z.unknown().optional(),
  invoices: z.unknown().optional(),
};

const createPatientBodySchema = z.object(patientFieldsSchema).strict();

const updatePatientBodySchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    companySlug: z.string().optional(),
    name: z.string().trim().min(1).max(160).optional(),
    dob: z.union([z.string(), z.date()]).optional(),
    gender: z.string().trim().max(32).optional(),
    blood_group: z.string().trim().max(16).nullable().optional(),
    mobile: z.string().trim().min(5).max(32).optional(),
    alt_mobile: z.string().trim().max(32).nullable().optional(),
    email: z.string().trim().max(255).nullable().optional(),
    occupation: z.string().trim().max(160).nullable().optional(),
    address: z.string().trim().max(500).nullable().optional(),
    height: z.union([z.number(), z.string()]).optional(),
    weight: z.union([z.number(), z.string()]).optional(),
    bmi: z.string().trim().max(32).nullable().optional(),
    bp: z.string().trim().max(32).nullable().optional(),
    condition: z.string().trim().max(500).nullable().optional(),
    assigned_therapist_id: z.string().trim().max(64).nullable().optional(),
    sessions_attended: z.union([z.number(), z.string()]).optional(),
    sessions_total: z.union([z.number(), z.string()]).optional(),
    last_visit: z.string().optional(),
    balance: z.union([z.number(), z.string()]).optional(),
    status: z.string().trim().max(32).optional(),
    created_at: z.string().optional(),
    medical_history: z.unknown().optional(),
    emergency_contact: z.unknown().optional(),
    documents: z.unknown().optional(),
    timeline: z.unknown().optional(),
    invoices: z.unknown().optional(),
  })
  .strict();

async function resolveAuthorizedCompanyId(requestedSlug?: string | null): Promise<string> {
  const adminSession = await getAdminSession();
  if (adminSession) {
    const parsedSlug = companySlugSchema.safeParse((requestedSlug || "").toLowerCase().trim());
    if (!parsedSlug.success) {
      const error = new Error("Valid companySlug is required.") as Error & { statusCode?: number };
      error.statusCode = 400;
      throw error;
    }
    const company = await db.company.findUnique({
      where: { slug: parsedSlug.data },
      select: { id: true },
    });
    if (!company) {
      const error = new Error("Company not found.") as Error & { statusCode?: number };
      error.statusCode = 404;
      throw error;
    }
    return company.id;
  }

  const session = await requireUser();
  return session.companyId;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const companyId = await resolveAuthorizedCompanyId(searchParams.get("companySlug"));
    const patients = await getPatientsByCompanyId(companyId);

    return NextResponse.json({
      success: true,
      patients,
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

    console.error("Error in GET /api/patients:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = createPatientBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Invalid patient payload." },
        { status: 400 }
      );
    }

    const companyId = await resolveAuthorizedCompanyId(parsed.data.companySlug);
    const patient = await createPatientForCompany(companyId, parsed.data);

    return NextResponse.json({
      success: true,
      patient,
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

    console.error("Error in POST /api/patients:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = updatePatientBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Invalid patient update payload." },
        { status: 400 }
      );
    }

    const companyId = await resolveAuthorizedCompanyId(parsed.data.companySlug);
    const { id, companySlug: _ignoredSlug, ...updatedFields } = parsed.data;
    void _ignoredSlug;

    const patient = await updatePatientForCompany(companyId, id, updatedFields);

    return NextResponse.json({
      success: true,
      patient,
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

    console.error("Error in PUT /api/patients:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}
