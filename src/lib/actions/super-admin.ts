"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/admin-guard";
import {
  getSuperAdminDashboardData as fetchDashboardData,
  toggleClinicModule as toggleModuleInDb,
  updateClinicStatus as updateStatusInDb,
} from "@/services/super-admin.service";

const companyIdSchema = z.string().trim().min(1).max(64);
const moduleKeySchema = z.enum([
  "marketing",
  "appointments",
  "billing",
  "patientManagement",
  "leadManagement",
  "activityManagement",
]);
const clinicStatusSchema = z.enum(["Active", "Suspended", "Inactive", "Pending"]);

export async function getSuperAdminDashboardData() {
  await requireSuperAdmin();
  return await fetchDashboardData();
}

export async function toggleClinicModule(companyId: string, moduleKey: string, enabled: boolean) {
  try {
    await requireSuperAdmin();
  } catch {
    return { success: false, error: "Unauthorized" };
  }

  const parsed = z
    .object({
      companyId: companyIdSchema,
      moduleKey: moduleKeySchema,
      enabled: z.boolean(),
    })
    .safeParse({ companyId, moduleKey, enabled });

  if (!parsed.success) {
    return { success: false, error: "Invalid input parameters." };
  }

  try {
    await toggleModuleInDb(parsed.data.companyId, parsed.data.moduleKey, parsed.data.enabled);
    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    console.error("Failed to toggle clinic module:", error);
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "P2025") {
      return { success: false, error: "Agency record not found." };
    }
    return { success: false, error: "Operation failed." };
  }
}

export async function updateClinicStatus(companyId: string, status: string) {
  try {
    await requireSuperAdmin();
  } catch {
    return { success: false, error: "Unauthorized" };
  }

  const parsed = z
    .object({
      companyId: companyIdSchema,
      status: clinicStatusSchema,
    })
    .safeParse({ companyId, status });

  if (!parsed.success) {
    return { success: false, error: "Invalid input parameters." };
  }

  try {
    await updateStatusInDb(parsed.data.companyId, parsed.data.status);
    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    console.error("Failed to update clinic status:", error);
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "P2025") {
      return { success: false, error: "Agency record not found." };
    }
    return { success: false, error: "Operation failed." };
  }
}
