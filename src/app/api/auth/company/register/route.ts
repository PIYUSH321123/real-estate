import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/admin-guard";
import { handleAuthError } from "@/lib/auth/guards";
import { registerCompanyWithAdmin } from "@/services/company.service";

const registerCompanySchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]{2,63}$/),
    email: z.string().trim().email().nullable().optional().or(z.literal("")),
    phone: z.string().trim().max(32).nullable().optional().or(z.literal("")),
    admin: z
      .object({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(255),
        password: z.string().min(8).max(128),
      })
      .strict(),
    accessConfig: z
      .object({
        marketing: z.boolean().optional(),
        appointments: z.boolean().optional(),
        billing: z.boolean().optional(),
        patientManagement: z.boolean().optional(),
        leadManagement: z.boolean().optional(),
        activityManagement: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    const parsed = registerCompanySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid company registration payload" },
        { status: 400 }
      );
    }

    const result = await registerCompanyWithAdmin({
      name: parsed.data.name,
      slug: parsed.data.slug,
      email: parsed.data.email || null,
      phone: parsed.data.phone || null,
      admin: parsed.data.admin,
      accessConfig: parsed.data.accessConfig,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error: unknown) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;

    const errObj =
      typeof error === "object" && error !== null
        ? (error as { statusCode?: number; message?: string })
        : {};
    if (errObj.statusCode === 400) {
      return NextResponse.json(
        { error: errObj.message || "Validation failed" },
        { status: 400 }
      );
    }
    console.error("Error creating company in register route:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
