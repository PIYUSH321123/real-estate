"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/guards";
import {
  createMetaCampaignForCompany,
  type CreateMetaCampaignInput,
} from "@/providers/meta/campaign.service";
import {
  getCampaignsByCompanyId,
  createCampaignForCompany,
  type CreateCampaignData,
} from "@/services/campaign.service";

const createMetaCampaignSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    objective: z.string().trim().min(1).max(100),
    status: z.enum(["ACTIVE", "PAUSED"]),
    special_ad_categories: z.array(z.string().max(64)),
    buying_type: z.enum(["AUCTION", "RESERVED"]).optional(),
    bid_strategy: z
      .enum([
        "LOWEST_COST_WITHOUT_CAP",
        "LOWEST_COST_WITH_BID_CAP",
        "COST_CAP",
        "LOWEST_COST_WITH_MIN_ROAS",
      ])
      .optional(),
    daily_budget: z.number().finite().positive().optional(),
    lifetime_budget: z.number().finite().positive().optional(),
    spend_cap: z.number().finite().positive().optional(),
  })
  .strict();

const createCampaignSchema = z
  .object({
    id: z.string().trim().max(120).optional(),
    campaign_name: z.string().trim().min(1).max(200),
    source: z.string().trim().min(1).max(100),
    budget: z.number().finite().min(0),
    status: z.string().trim().min(1).max(50),
    start_date: z.string().trim().min(1).max(50),
    end_date: z.string().trim().max(50).nullable().optional(),
    target_condition: z.string().trim().max(255).optional(),
    landing_page_url: z.string().trim().max(500).optional(),
    assigned_staff_id: z.string().trim().max(64).optional(),
    branch_id: z.string().trim().min(1).max(64),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export async function createMetaCampaignAction(
  _companySlug: string,
  input: CreateMetaCampaignInput
) {
  let session;
  try {
    session = await requireUser();
  } catch {
    return { success: false, error: "Unauthorized" };
  }

  const parsed = createMetaCampaignSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid Meta campaign input." };
  }

  try {
    const result = await createMetaCampaignForCompany(session.companyId, parsed.data);
    return { success: true, data: result };
  } catch (error: unknown) {
    console.error("Error in createMetaCampaignAction Server Action:", error);
    return { success: false, error: "Failed to create Meta campaign." };
  }
}

export async function getCampaignsAction(_companySlug?: string) {
  let session;
  try {
    session = await requireUser();
  } catch {
    return { success: false, error: "Unauthorized" };
  }

  try {
    const campaigns = await getCampaignsByCompanyId(session.companyId);
    return { success: true, data: campaigns };
  } catch (error: unknown) {
    console.error("Error in getCampaignsAction:", error);
    return { success: false, error: "Failed to fetch campaigns." };
  }
}

export async function createCampaignAction(
  _companySlug: string,
  data: CreateCampaignData
) {
  let session;
  try {
    session = await requireUser();
  } catch {
    return { success: false, error: "Unauthorized" };
  }

  const parsed = createCampaignSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: "Invalid campaign data." };
  }

  try {
    const campaign = await createCampaignForCompany(
      session.companyId,
      session.userId,
      parsed.data
    );
    return { success: true, data: campaign };
  } catch (error: unknown) {
    console.error("Error in createCampaignAction:", error);
    return { success: false, error: "Failed to create campaign." };
  }
}
