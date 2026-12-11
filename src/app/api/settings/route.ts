import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import {
  handleTenantGuardError,
  requireAnyPermission,
  requirePermission,
} from "@/lib/tenant-guard";

const UpdateSettingsSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    reraId: z.string().trim().max(80).nullable().optional(),
    email: z.string().trim().email().max(160).nullable().optional(),
    phone: z.string().trim().max(32).nullable().optional(),
    modules: z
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

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["leads:view_all", "leads:view_team", "leads:view_own", "users:view_all"]);

    const [company, accessConfig] = await Promise.all([
      db.company.findUnique({
        where: { id: ctx.companyId },
        select: {
          id: true,
          name: true,
          slug: true,
          email: true,
          phone: true,
          reraId: true,
          status: true,
        },
      }),
      db.companyAccessConfig.findUnique({
        where: { companyId: ctx.companyId },
        select: {
          marketing: true,
          appointments: true,
          billing: true,
          patientManagement: true,
          leadManagement: true,
          activityManagement: true,
        },
      }),
    ]);

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    return NextResponse.json(
      toJsonSafe({
        success: true,
        company,
        modules: accessConfig || {
          marketing: false,
          appointments: false,
          billing: false,
          patientManagement: false,
          leadManagement: true,
          activityManagement: true,
        },
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("GET /api/settings error:", error);
    return NextResponse.json({ error: "Failed to load settings." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "users:manage");

    const rawBody = await req.json().catch(() => null);
    const parsed = UpdateSettingsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { modules, ...companyUpdates } = parsed.data;
    const result = await db.$transaction(async (tx) => {
      let updatedCompany = await tx.company.findUnique({
        where: { id: ctx.companyId },
        select: { id: true, name: true, slug: true, email: true, phone: true, reraId: true, status: true },
      });

      if (Object.keys(companyUpdates).length > 0) {
        updatedCompany = await tx.company.update({
          where: { id: ctx.companyId },
          data: companyUpdates,
          select: { id: true, name: true, slug: true, email: true, phone: true, reraId: true, status: true },
        });
      }

      let updatedModules = null;
      if (modules) {
        updatedModules = await tx.companyAccessConfig.upsert({
          where: { companyId: ctx.companyId },
          update: modules,
          create: { companyId: ctx.companyId, ...modules },
          select: {
            marketing: true,
            appointments: true,
            billing: true,
            patientManagement: true,
            leadManagement: true,
            activityManagement: true,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "settings",
          entityId: ctx.companyId,
          action: "UPDATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: parsed.data,
        },
      });

      return { company: updatedCompany, modules: updatedModules };
    });

    return NextResponse.json(toJsonSafe({ success: true, ...result }));
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json({ error: "Failed to save settings." }, { status: 500 });
  }
}
