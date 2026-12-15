export interface BaselineLostReasonDef {
  code: string;
  label: string;
  displayOrder: number;
  isActive: boolean;
}

/**
 * Production-safe baseline LostReason lookup rows required by the CRM stage transition flow.
 * Upserted idempotently by `code` during `npm run seed`.
 */
export const BASELINE_LOST_REASONS: readonly BaselineLostReasonDef[] = [
  { code: "BUDGET", label: "Over Budget / Price Mismatch", displayOrder: 1, isActive: true },
  { code: "LOCATION", label: "Location / Connectivity Issue", displayOrder: 2, isActive: true },
  { code: "TIMELINE", label: "Possession Timeline Mismatch", displayOrder: 3, isActive: true },
  { code: "COMPETITOR", label: "Booked with Competitor", displayOrder: 4, isActive: true },
  { code: "FINANCE", label: "Loan / Financing Rejected", displayOrder: 5, isActive: true },
  { code: "DROPPED", label: "Requirement Dropped / Postponed", displayOrder: 6, isActive: true },
] as const;
