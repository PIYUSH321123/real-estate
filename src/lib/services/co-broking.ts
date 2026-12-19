import { z } from "zod";
import { formatInrCompact } from "@/lib/utils/money-format";

export const COBROKING_AGREEMENT_STATUSES = [
  "Draft",
  "Sent",
  "Signed by partner",
  "Signed by both",
] as const;

export type CoBrokingAgreementStatus = (typeof COBROKING_AGREEMENT_STATUSES)[number];

export const COBROKING_REQUEST_STATUSES = [
  "Pending",
  "Accepted",
  "Declined",
  "Withdrawn",
] as const;

export type CoBrokingRequestStatus = (typeof COBROKING_REQUEST_STATUSES)[number];

export const COBROKING_VISIBILITIES = ["TENANT", "NETWORK"] as const;
export type CoBrokingVisibility = (typeof COBROKING_VISIBILITIES)[number];

export const CoBrokingRequestStatusSchema = z.enum(COBROKING_REQUEST_STATUSES);
export const CoBrokingAgreementStatusSchema = z.enum(COBROKING_AGREEMENT_STATUSES);
export const CoBrokingVisibilitySchema = z.enum(COBROKING_VISIBILITIES);

export const COBROKING_KPI_TOOLTIPS = {
  NETWORK_POOL:
    "Total accessible shared listings: your agency's co-broking listings plus unexpired partner listings marked visibility = NETWORK.",
  ACTIVE_AGREEMENTS:
    "Count of listings with recorded agreement terms in status 'Signed by both'.",
  PENDING_SPLITS:
    "Count of listings with agreement terms in Draft, Sent, or Signed by partner (excluding mutually signed).",
  PIPELINE_VALUE:
    "Sum of asking prices across listings with active ('Signed by both') agreement terms recorded.",
} as const;

export interface AgreementHistoryEntry {
  status: string;
  updatedById: string;
  actorName: string;
  actorRole: string;
  at: string;
  note?: string;
}

export function normalizeAgreementStatus(raw?: string | null): CoBrokingAgreementStatus {
  switch (raw) {
    case "Signed by both":
      return "Signed by both";
    case "Signed by partner":
      return "Signed by partner";
    case "Sent":
      return "Sent";
    case "Draft":
    case "Waiting for partner":
    default:
      return "Draft";
  }
}

/**
 * Validates that ownerSplitPct and partnerSplitPct are strictly positive and sum to 100.
 */
export function validateCommissionSplitPair(
  ownerSplitPct: number,
  partnerSplitPct: number
): { valid: boolean; label: string; ownerSplitPct: number; partnerSplitPct: number; error?: string } {
  if (!Number.isFinite(ownerSplitPct) || !Number.isFinite(partnerSplitPct)) {
    return {
      valid: false,
      label: "",
      ownerSplitPct: 0,
      partnerSplitPct: 0,
      error: "Commission split percentages must be numeric.",
    };
  }
  const owner = Math.round(ownerSplitPct * 100) / 100;
  const partner = Math.round(partnerSplitPct * 100) / 100;
  if (owner <= 0 || partner <= 0 || owner >= 100 || partner >= 100) {
    return {
      valid: false,
      label: "",
      ownerSplitPct: owner,
      partnerSplitPct: partner,
      error: "Each side's split percentage must be between 0.01% and 99.99%.",
    };
  }
  if (Math.abs(owner + partner - 100) > 0.001) {
    return {
      valid: false,
      label: "",
      ownerSplitPct: owner,
      partnerSplitPct: partner,
      error: "Owner split % and Partner split % must sum to exactly 100%.",
    };
  }

  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
  return {
    valid: true,
    label: `${fmt(owner)}/${fmt(partner)}`,
    ownerSplitPct: owner,
    partnerSplitPct: partner,
  };
}

/**
 * Strict visibility enforcement:
 * - Owning company always sees its own listing.
 * - Cross-tenant visibility requires visibility === "NETWORK" (NULL or "TENANT" is NEVER visible cross-tenant)
 *   AND validUntil either unset or not expired.
 */
export function isListingVisibleToCaller(params: {
  listingCompanyId: string;
  callerCompanyId: string;
  visibility?: string | null;
  validUntil?: Date | null;
  now?: Date;
}): boolean {
  if (params.listingCompanyId === params.callerCompanyId) {
    return true;
  }
  if (params.visibility !== "NETWORK") {
    return false;
  }
  const checkNow = params.now ?? new Date();
  if (params.validUntil && params.validUntil.getTime() < checkNow.getTime()) {
    return false;
  }
  return true;
}

/**
 * Verifies caller's company is strictly either the requester or owner of a CoBrokingRequest.
 */
export function isCompanyPartyToCoBrokingRequest(params: {
  callerCompanyId: string;
  requesterCompanyId: string;
  ownerCompanyId: string;
}): boolean {
  return (
    params.callerCompanyId === params.requesterCompanyId ||
    params.callerCompanyId === params.ownerCompanyId
  );
}

/**
 * Whitelisted DTO serializer for CoBrokingListing:
 * Never returns internal owner contacts, lead info, unitNumber, pricing margins, or companyId to partners.
 */
export interface SafeCoBrokingListingDto {
  id: string;
  title: string;
  locality: string;
  type: string;
  priceDisplay: string;
  askingPriceRupees: number | null;
  commissionSplit: string;
  ownerSplitPct: number | null;
  partnerSplitPct: number | null;
  visibility: CoBrokingVisibility;
  validUntil: string | null;
  status: string;
  agreementStatus: CoBrokingAgreementStatus;
  agreementUpdatedAt: string | null;
  agreementUpdatedById: string | null;
  agreementHistory: AgreementHistoryEntry[];
  sharedByAgent: string;
  partnerAgencyName: string;
  partnerReraVerified: boolean;
  isOwnerCompany: boolean;
  ownerContactHidden: true;
  createdAt: string;
}

export function buildSafeCoBrokingDto(params: {
  row: {
    id: string;
    companyId: string;
    title: string;
    locality: string;
    sharedByAgent: string;
    type: string;
    priceDisplay: string;
    askingPriceRupees: unknown;
    commissionSplit: string;
    ownerSplitPct: unknown;
    partnerSplitPct: unknown;
    visibility: string | null;
    validUntil: Date | null;
    status: string;
    agreementStatus: string | null;
    agreementUpdatedById: string | null;
    agreementUpdatedAt: Date | null;
    agreementHistory: unknown;
    createdAt: Date;
    company: {
      name: string;
      reraId: string | null;
      verifiedAt: Date | null;
    };
  };
  callerCompanyId: string;
}): SafeCoBrokingListingDto {
  const { row, callerCompanyId } = params;
  const isOwnerCompany = row.companyId === callerCompanyId;
  const numericAsking =
    row.askingPriceRupees !== null && row.askingPriceRupees !== undefined
      ? Number(row.askingPriceRupees)
      : null;
  const validAsking =
    numericAsking !== null && Number.isFinite(numericAsking) && numericAsking > 0
      ? numericAsking
      : null;
  const ownerPct =
    row.ownerSplitPct !== null && row.ownerSplitPct !== undefined
      ? Number(row.ownerSplitPct)
      : null;
  const partnerPct =
    row.partnerSplitPct !== null && row.partnerSplitPct !== undefined
      ? Number(row.partnerSplitPct)
      : null;

  const history = Array.isArray(row.agreementHistory)
    ? (row.agreementHistory as AgreementHistoryEntry[])
    : [];

  return {
    id: row.id,
    title: row.title,
    locality: row.locality,
    type: row.type,
    priceDisplay:
      validAsking !== null
        ? formatInrCompact(validAsking, { isPaise: false })
        : row.priceDisplay,
    askingPriceRupees: validAsking,
    commissionSplit: row.commissionSplit,
    ownerSplitPct: ownerPct !== null && Number.isFinite(ownerPct) ? ownerPct : null,
    partnerSplitPct: partnerPct !== null && Number.isFinite(partnerPct) ? partnerPct : null,
    visibility: row.visibility === "NETWORK" ? "NETWORK" : "TENANT",
    validUntil: row.validUntil ? row.validUntil.toISOString() : null,
    status: row.status,
    agreementStatus: normalizeAgreementStatus(row.agreementStatus),
    agreementUpdatedAt: row.agreementUpdatedAt ? row.agreementUpdatedAt.toISOString() : null,
    agreementUpdatedById: row.agreementUpdatedById || null,
    agreementHistory: history,
    sharedByAgent: isOwnerCompany
      ? row.sharedByAgent
      : row.sharedByAgent.split(" ")[0] || "Partner Advisor",
    partnerAgencyName: row.company.name,
    // Verified ONLY if company has saved RERA ID AND platform admin set verifiedAt
    partnerReraVerified: Boolean(row.company.reraId?.trim() && row.company.verifiedAt),
    isOwnerCompany,
    ownerContactHidden: true,
    createdAt: row.createdAt.toISOString(),
  };
}
