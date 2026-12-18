export const DOCUMENT_DEAL_TYPES = [
  "Primary Developer",
  "Resale",
  "Home Loan",
  "General",
] as const;

export type DocumentDealType = (typeof DOCUMENT_DEAL_TYPES)[number];

export interface RequiredChecklistTemplateItem {
  docTitle: string;
  requiredFor: string;
}

export const REQUIRED_DOCS_BY_DEAL_TYPE: Record<
  DocumentDealType,
  readonly RequiredChecklistTemplateItem[]
> = {
  "Primary Developer": [
    { docTitle: "Buyer PAN Card", requiredFor: "Buyer KYC & Identity" },
    {
      docTitle: "Buyer Masked ID Proof (Masked Aadhaar / Passport / DL)",
      requiredFor: "Buyer KYC & Identity",
    },
    { docTitle: "Booking Form & Allotment Letter", requiredFor: "Legal & Registration" },
    { docTitle: "Agreement to Sale", requiredFor: "Legal & Registration" },
    { docTitle: "Developer MahaRERA Certificate", requiredFor: "MahaRERA & Compliance" },
  ],
  Resale: [
    { docTitle: "Buyer & Seller PAN Cards", requiredFor: "Buyer KYC & Identity" },
    {
      docTitle: "Buyer Masked ID Proof (Masked Aadhaar / Passport / DL)",
      requiredFor: "Buyer KYC & Identity",
    },
    { docTitle: "Registered Sale Deed / Index II Copy", requiredFor: "Legal & Registration" },
    { docTitle: "Housing Society NOC & Share Certificate", requiredFor: "Legal & Registration" },
    { docTitle: "Stamp Duty & Registration Receipt", requiredFor: "Legal & Registration" },
  ],
  "Home Loan": [
    { docTitle: "Applicant PAN Card", requiredFor: "Bank Loan Underwriting" },
    {
      docTitle: "Applicant Masked ID Proof (Masked Aadhaar / Passport / DL)",
      requiredFor: "Bank Loan Underwriting",
    },
    { docTitle: "Bank Loan Sanction Letter", requiredFor: "Bank Loan Underwriting" },
    { docTitle: "Bank Statement (Last 6 Months)", requiredFor: "Bank Loan Underwriting" },
    { docTitle: "Salary Slips (3 Months) / ITR", requiredFor: "Bank Loan Underwriting" },
  ],
  General: [
    { docTitle: "Buyer PAN Card", requiredFor: "Buyer KYC & Identity" },
    {
      docTitle: "Buyer Masked ID Proof (Masked Aadhaar / Passport / DL)",
      requiredFor: "Buyer KYC & Identity",
    },
    { docTitle: "Agreement Draft / Booking Confirmation", requiredFor: "Legal & Registration" },
  ],
};

export const DOCUMENT_WORKFLOW_STATUSES = [
  "Requested",
  "Pending scan",
  "Uploaded",
  "Verified",
  "Rejected",
  "Scan Failed",
] as const;

export type DocumentWorkflowStatus = (typeof DOCUMENT_WORKFLOW_STATUSES)[number];

export const ALL_ALLOWED_DOCUMENT_STATUSES = [
  "Requested",
  "Pending scan",
  "Uploaded",
  "Verified",
  "Rejected",
  "Scan Failed",
  // Legacy values preserved for backwards compatibility
  "Missing",
  "Received",
  "Draft",
  "Signed",
] as const;

export type AnyDocumentStatus = (typeof ALL_ALLOWED_DOCUMENT_STATUSES)[number];

export function normalizeDocumentStatus(status: string): DocumentWorkflowStatus {
  switch (status) {
    case "Verified":
    case "Signed":
      return "Verified";
    case "Pending scan":
      return "Pending scan";
    case "Scan Failed":
      return "Scan Failed";
    case "Uploaded":
    case "Received":
      return "Uploaded";
    case "Rejected":
      return "Rejected";
    case "Requested":
    case "Missing":
    case "Draft":
    default:
      return "Requested";
  }
}

export function isDownloadAllowedForStatus(status: string): boolean {
  const normalized = normalizeDocumentStatus(status);
  return normalized === "Uploaded" || normalized === "Verified" || normalized === "Rejected";
}

export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_DOCUMENT_MIMES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export const DOCUMENT_UPLOAD_TTL_HOURS = 48;
export const DOCUMENT_SIGNED_DOWNLOAD_TTL_SECONDS = 300; // 5 minutes max

export const AADHAAR_CONSENT_TEXT =
  "I voluntarily consent to share this document solely for real-estate transaction KYC/legal verification. I confirm any Aadhaar copy uploaded is masked (only last 4 digits visible) and understand I may use PAN, Passport, or Driving Licence instead.";

export const AADHAAR_UPLOAD_HINT =
  "Masked Aadhaar or other ID proof (PAN / Passport / Driving Licence) accepted. Never upload or enter a full 12-digit Aadhaar number.";

export const STORAGE_TRUTHFUL_LABEL =
  "Private storage, access-controlled; encrypted at rest by the storage provider";

export const STORAGE_UNCONFIGURED_LABEL =
  "Private storage bucket not configured";
