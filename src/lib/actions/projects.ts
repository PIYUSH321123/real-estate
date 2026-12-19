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
    const fieldErrors = parsed.error.flatten().fieldErrors;
    if (fieldErrors.adminPassword) {
      return { success: false, error: "Initial admin password must be at least 8 characters." };
    }
    if (fieldErrors.email) {
      return { success: false, error: "Please enter a valid work email address." };
    }
    return { success: false, error: "Invalid project input. Check all required fields." };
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
    const msg = error instanceof Error ? error.message : "";
    const prismaCode =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";

    if (
      msg.includes("already exists") ||
      msg.includes("are required") ||
      msg.includes("not found") ||
      msg.includes("must be at least") ||
      msg.includes("Invalid project name")
    ) {
      return { success: false, error: msg };
    }
    if (prismaCode === "P2002") {
      return {
        success: false,
        error: "A project, company, or user with that name, slug, or email already exists.",
      };
    }

    return {
      success: false,
      error: "Operation failed. Check server logs or verify database migrations are applied.",
    };
  }
}
