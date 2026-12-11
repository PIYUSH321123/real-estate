"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/admin-guard";
import { createProject, type CreateProjectInput } from "@/services/project.service";

type ActionResult =
  | { success: true; message: string; project?: unknown }
  | { success: false; error: string };

const createProjectSchema = z
  .object({
    projectName: z.string().trim().min(2).max(160),
    companyId: z.string().trim().min(1).max(64).optional(),
    companyName: z.string().trim().min(2).max(160).optional(),
    leadName: z.string().trim().min(2).max(160).optional(),
    email: z.string().trim().email().max(255).optional(),
    subscriptionPlan: z.enum(["Basic", "Pro", "Growth", "Enterprise"]).optional(),
    budget: z.number().finite().min(0).optional(),
    adminPassword: z.string().min(8).max(128).optional(),
  })
  .strict();

/**
 * Server Action to create a new project (SUPER_ADMIN only).
 */
export async function createProjectAction(input: CreateProjectInput): Promise<ActionResult> {
  try {
    await requireSuperAdmin();
  } catch {
    return { success: false, error: "Unauthorized" };
  }

  const parsed = createProjectSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid project input." };
  }

  try {
    const result = await createProject(parsed.data);

    revalidatePath("/admin/projects");
    revalidatePath("/admin/dashboard");

    const message = parsed.data.companyId
      ? `Project "${result.project.name}" created under existing company "${result.company.name}"!`
      : `Project "${result.project.name}" and company "${result.company.name}" created successfully!`;

    return {
      success: true,
      message,
      project: result.project,
    };
  } catch (error: unknown) {
    console.error("Error creating project server action:", error);
    return {
      success: false,
      error: "Operation failed.",
    };
  }
}
