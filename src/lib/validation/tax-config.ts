import { z } from "zod";

/**
 * Configurable SLA threshold (in days from invoice date) after which an unpaid
 * invoiced commission is classified as Overdue.
 */
export const COMMISSION_OVERDUE_SLA_DAYS = 45;

export const TaxConfigSchema = z
  .object({
    sacCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "SAC code must be exactly 6 digits (confirm with your CA)."),
    gstRatePct: z
      .number()
      .min(0, "GST % cannot be negative")
      .max(28, "GST % cannot exceed 28%"),
    tdsApplicable: z.boolean(),
    tdsRatePct: z
      .number()
      .min(0, "TDS % cannot be negative")
      .max(20, "TDS % cannot exceed 20%"),
    agencyPan: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "Agency PAN must match ABCDE1234F format.")
      .optional()
      .nullable(),
  })
  .strict()
  .refine((d) => d.tdsApplicable || d.tdsRatePct === 0, {
    message: "Set TDS % to 0 when TDS is marked not applicable.",
  });

export type TenantTaxConfigInput = z.infer<typeof TaxConfigSchema>;

export interface TenantTaxConfigState {
  isConfigured: boolean;
  sacCode: string | null;
  gstRatePct: number | null;
  tdsApplicable: boolean | null;
  tdsRatePct: number | null;
  agencyPan: string | null;
}

export const UNCONFIGURED_TAX_CONFIG: TenantTaxConfigState = {
  isConfigured: false,
  sacCode: null,
  gstRatePct: null,
  tdsApplicable: null,
  tdsRatePct: null,
  agencyPan: null,
};

export function parseStoredTaxConfig(raw: unknown): TenantTaxConfigState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return UNCONFIGURED_TAX_CONFIG;
  }
  const parsed = TaxConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return UNCONFIGURED_TAX_CONFIG;
  }
  return {
    isConfigured: true,
    sacCode: parsed.data.sacCode,
    gstRatePct: parsed.data.gstRatePct,
    tdsApplicable: parsed.data.tdsApplicable,
    tdsRatePct: parsed.data.tdsRatePct,
    agencyPan: parsed.data.agencyPan || null,
  };
}

export function assertTaxConfigReadyForDeal(
  taxConfig: TenantTaxConfigState
): { ok: true } | { ok: false; error: string; code: "TAX_CONFIG_REQUIRED" } {
  if (!taxConfig.isConfigured || !taxConfig.sacCode || taxConfig.gstRatePct === null) {
    return {
      ok: false,
      code: "TAX_CONFIG_REQUIRED",
      error:
        "Organisation tax settings must be configured (SAC code, GST %, and TDS rule) before recording a closed deal.",
    };
  }
  return { ok: true };
}

/**
 * Computes effective overdue metadata ONLY when `invoicedAt` is explicitly set
 * and current status is `"Invoice sent"` or `"Pending"`.
 * Legacy rows where `invoicedAt` is null are never guessed.
 */
export function evaluateInvoiceOverdue(params: {
  status: string;
  invoicedAt: Date | null;
  now?: Date;
}): { effectiveStatus: string; isOverdueBySla: boolean; daysSinceInvoice: number | null } {
  const now = params.now ?? new Date();
  if (!params.invoicedAt) {
    return {
      effectiveStatus: params.status,
      isOverdueBySla: params.status.toLowerCase().startsWith("overdue"),
      daysSinceInvoice: null,
    };
  }

  const diffMs = now.getTime() - params.invoicedAt.getTime();
  const days = Math.max(0, Math.floor(diffMs / (24 * 3600 * 1000)));

  if (
    (params.status === "Invoice sent" || params.status === "Pending") &&
    days > COMMISSION_OVERDUE_SLA_DAYS
  ) {
    return {
      effectiveStatus: "Overdue",
      isOverdueBySla: true,
      daysSinceInvoice: days,
    };
  }

  return {
    effectiveStatus: params.status,
    isOverdueBySla: params.status.toLowerCase().startsWith("overdue"),
    daysSinceInvoice: days,
  };
}
