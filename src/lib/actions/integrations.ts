"use server";

import { z } from "zod";
import { requireRole, requireUser } from "@/lib/auth/guards";
import {
  getIntegrationsByCompanyId,
  disconnectIntegrationByCompanyId,
  toggleIntegrationSyncByCompanyId,
  saveMockIntegrationByCompanyId,
} from "@/services/integration.service";

export interface IntegrationSummary {
  id: string;
  accountId: string;
  accountName: string;
  connectedAt: string;
  syncEnabled: boolean;
  leadsSyncedCount: number;
  spendTracked: string;
}

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

const providerIdSchema = z.enum(["meta", "google", "youtube"]);

/**
 * Fetches all active database integrations for the authenticated company.
 */
export async function getIntegrationsAction(
  _companySlug?: string
): Promise<ActionResult<IntegrationSummary[]>> {
  let session;
  try {
    session = await requireUser();
  } catch {
    return { success: false, error: "Unauthorized" };
  }

  try {
    const integrations = await getIntegrationsByCompanyId(session.companyId);
    return { success: true, data: integrations };
  } catch (error: unknown) {
    console.error("Error in getIntegrationsAction:", error);
    return { success: false, error: "Failed to retrieve integrations." };
  }
}

/**
 * Disconnects / revokes an integration in the database (admin only).
 */
export async function disconnectIntegrationAction(
  _companySlug: string,
  providerId: string
): Promise<ActionResult<void>> {
  let session;
  try {
    session = await requireRole("ADMIN");
  } catch (err) {
    const msg = err instanceof Error && err.message === "FORBIDDEN" ? "Forbidden" : "Unauthorized";
    return { success: false, error: msg };
  }

  const parsedProvider = providerIdSchema.safeParse(providerId);
  if (!parsedProvider.success) {
    return { success: false, error: "Invalid integration provider." };
  }

  try {
    await disconnectIntegrationByCompanyId(session.companyId, parsedProvider.data);
    return { success: true, data: undefined };
  } catch (error: unknown) {
    console.error("Error in disconnectIntegrationAction:", error);
    return { success: false, error: "Failed to disconnect integration." };
  }
}

/**
 * Toggles the sync setting (isEnabled) for a database integration (admin only).
 */
export async function toggleIntegrationSyncAction(
  _companySlug: string,
  providerId: string,
  isEnabled: boolean
): Promise<ActionResult<void>> {
  let session;
  try {
    session = await requireRole("ADMIN");
  } catch (err) {
    const msg = err instanceof Error && err.message === "FORBIDDEN" ? "Forbidden" : "Unauthorized";
    return { success: false, error: msg };
  }

  const parsed = z
    .object({
      providerId: providerIdSchema,
      isEnabled: z.boolean(),
    })
    .strict()
    .safeParse({ providerId, isEnabled });

  if (!parsed.success) {
    return { success: false, error: "Invalid input." };
  }

  try {
    await toggleIntegrationSyncByCompanyId(
      session.companyId,
      parsed.data.providerId,
      parsed.data.isEnabled
    );
    return { success: true, data: undefined };
  } catch (error: unknown) {
    console.error("Error in toggleIntegrationSyncAction:", error);
    return { success: false, error: "Failed to toggle integration sync." };
  }
}

/**
 * Saves a mock integration (Google Ads / YouTube) in non-production environments only (admin only).
 */
export async function saveMockIntegrationAction(
  _companySlug: string,
  providerId: string,
  accountName: string,
  accountId: string
): Promise<ActionResult<IntegrationSummary>> {
  if (process.env.NODE_ENV === "production") {
    return { success: false, error: "Mock integrations are disabled in production." };
  }

  let session;
  try {
    session = await requireRole("ADMIN");
  } catch (err) {
    const msg = err instanceof Error && err.message === "FORBIDDEN" ? "Forbidden" : "Unauthorized";
    return { success: false, error: msg };
  }

  const parsed = z
    .object({
      providerId: z.enum(["google", "youtube"]),
      accountName: z.string().trim().min(1).max(160),
      accountId: z.string().trim().min(1).max(120),
    })
    .strict()
    .safeParse({ providerId, accountName, accountId });

  if (!parsed.success) {
    return { success: false, error: "Invalid integration input." };
  }

  try {
    const data = await saveMockIntegrationByCompanyId(
      session.companyId,
      parsed.data.providerId,
      parsed.data.accountName,
      parsed.data.accountId
    );
    return { success: true, data };
  } catch (error: unknown) {
    console.error("Error in saveMockIntegrationAction:", error);
    return { success: false, error: "Failed to save mock integration." };
  }
}
