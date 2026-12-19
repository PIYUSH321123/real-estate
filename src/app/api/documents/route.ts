import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission, maskPhoneNumber } from "@/lib/auth/rbac";
import { canViewFullPhoneForCompany } from "@/lib/auth/phone-mask-policy";
import { isPlaceholderValue } from "@/lib/auth/jwt-secret";
import { getServerAppBaseUrl } from "@/lib/env";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { toJsonSafe } from "@/lib/serialize";
import {
  ALL_ALLOWED_DOCUMENT_STATUSES,
  DOCUMENT_DEAL_TYPES,
  DOCUMENT_WORKFLOW_STATUSES,
  normalizeDocumentStatus,
  REQUIRED_DOCS_BY_DEAL_TYPE,
  STORAGE_TRUTHFUL_LABEL,
  STORAGE_UNCONFIGURED_LABEL,
} from "@/lib/constants/documents";
import {
  formatMaskedAadhaar,
  hasSupabaseStorageEnv,
  issueDocumentToken,
} from "@/lib/services/document-vault";
import { normalizeAndValidateLeadPhone } from "@/lib/services/telephony-service";
import {
  assertLeadInCompany,
  ForbiddenError,
  handleTenantGuardError,
  NotFoundError,
  requireAnyPermission,
  requirePermission,
} from "@/lib/tenant-guard";

const CreateSingleDocumentSchema = z
  .object({
    action: z.literal("create").optional(),
    dealName: z.string().trim().min(1, "Deal name is required").max(200),
    docTitle: z.string().trim().min(1, "Document title is required").max(200),
    requiredFor: z.string().trim().min(1).max(120).optional().default("Legal & Registration"),
    dealType: z.enum(DOCUMENT_DEAL_TYPES).optional().default("General"),
    leadId: z.string().trim().min(1).max(64).optional(),
    status: z.enum(ALL_ALLOWED_DOCUMENT_STATUSES).optional().default("Requested"),
    note: z.string().trim().max(500).optional().default("Requested from buyer"),
    generateUploadLink: z.boolean().optional().default(false),
  })
  .strict();

const ApplyTemplateChecklistSchema = z
  .object({
    action: z.literal("apply_template"),
    dealName: z.string().trim().min(1, "Deal name is required").max(200),
    dealType: z.enum(DOCUMENT_DEAL_TYPES),
    leadId: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

const IssueUploadLinkSchema = z
  .object({
    action: z.literal("issue_upload_link"),
    documentId: z.string().trim().min(1).max(64),
  })
  .strict();

const PostDocumentSchema = z.union([
  ApplyTemplateChecklistSchema,
  IssueUploadLinkSchema,
  CreateSingleDocumentSchema,
]);

const PatchDocumentSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    status: z.enum(ALL_ALLOWED_DOCUMENT_STATUSES),
    note: z.string().trim().max(500).optional(),
    rejectionReason: z.string().trim().max(500).optional(),
  })
  .strict();

function getWhatsAppConfigStatus(): {
  configured: boolean;
  missingKeys: string[];
} {
  const required = [
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "TWILIO_WHATSAPP_NUMBER",
  ] as const;

  const missingKeys = required.filter((k) => {
    const val = process.env[k]?.trim();
    return !val || isPlaceholderValue(val);
  });

  return {
    configured: missingKeys.length === 0,
    missingKeys,
  };
}

function buildUploadUrl(rawToken: string): string {
  const baseUrlInfo = getServerAppBaseUrl();
  if (baseUrlInfo.baseUrl) {
    return `${baseUrlInfo.baseUrl}/u/${rawToken}`;
  }
  return `/u/${rawToken}`;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, [
      "deals:view_all",
      "deals:view_team",
      "deals:view_own",
      "leads:view_all",
      "leads:view_team",
      "leads:view_own",
    ]);

    const { searchParams } = new URL(req.url);
    const dealName = searchParams.get("dealName");
    const status = searchParams.get("status");
    const limitParam = Number(searchParams.get("limit") || "100");
    const take = Math.min(Math.max(Number.isFinite(limitParam) ? Math.trunc(limitParam) : 100, 1), 100);

    const canViewAll =
      hasPermission(ctx.userRole, "deals:view_all") ||
      hasPermission(ctx.userRole, "deals:view_team");
    const canViewFullPhone = await canViewFullPhoneForCompany(ctx.companyId, ctx.userRole);

    const ownershipFilter = canViewAll
      ? {}
      : {
          OR: [
            { leadId: null },
            {
              lead: {
                OR: [
                  { assignedTherapistId: ctx.userId },
                  { assignedAgentName: { equals: ctx.userName, mode: "insensitive" as const } },
                ],
              },
            },
          ],
        };

    const [docs, deals, leads] = await Promise.all([
      db.documentRecord.findMany({
        where: {
          companyId: ctx.companyId,
          ...ownershipFilter,
          ...(dealName ? { dealName: { equals: dealName, mode: "insensitive" } } : {}),
          ...(status ? { status: { equals: status, mode: "insensitive" } } : {}),
        },
        orderBy: { createdAt: "desc" },
        take,
        select: {
          id: true,
          leadId: true,
          dealName: true,
          dealType: true,
          docTitle: true,
          status: true,
          note: true,
          requiredFor: true,
          storagePath: true,
          mimeType: true,
          fileSizeBytes: true,
          aadhaarLast4: true,
          consentAcceptedAt: true,
          rejectionReason: true,
          verifiedById: true,
          verifiedAt: true,
          createdAt: true,
          updatedAt: true,
          lead: {
            select: {
              id: true,
              name: true,
              mobile: true,
              phone: true,
              phoneE164: true,
            },
          },
          verifiedBy: {
            select: { name: true },
          },
        },
      }),
      db.deal.findMany({
        where: {
          companyId: ctx.companyId,
          ...(canViewAll ? {} : { agentId: ctx.userId }),
        },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          leadId: true,
          locality: true,
          propertyTitle: true,
          lead: { select: { id: true, name: true } },
        },
      }),
      db.lead.findMany({
        where: {
          companyId: ctx.companyId,
          ...(canViewAll
            ? {}
            : {
                OR: [
                  { assignedTherapistId: ctx.userId },
                  { assignedAgentName: { equals: ctx.userName, mode: "insensitive" } },
                ],
              }),
        },
        orderBy: { updatedAt: "desc" },
        take: 100,
        select: {
          id: true,
          name: true,
          locality: true,
          mobile: true,
          phone: true,
          phoneE164: true,
        },
      }),
    ]);

    const storageEnv = hasSupabaseStorageEnv();
    const virusScanConfigured = Boolean(process.env.DOCUMENT_VIRUS_SCAN_WEBHOOK_URL?.trim());
    const whatsappConfig = getWhatsAppConfigStatus();
    const isAdmin = ctx.userRole.toUpperCase() === "ADMIN";
    const canVerify = hasPermission(ctx.userRole, "deals:approve");

    const sanitizedDocs = docs.map((d) => {
      const normalized = normalizeDocumentStatus(d.status);
      const rawPhone = d.lead?.phoneE164 || d.lead?.phone || d.lead?.mobile || "";
      const validPhone = normalizeAndValidateLeadPhone(rawPhone);
      return {
        id: d.id,
        leadId: d.leadId || undefined,
        leadName: d.lead?.name || undefined,
        leadPhoneDisplay: rawPhone
          ? canViewFullPhone
            ? rawPhone
            : maskPhoneNumber(rawPhone)
          : "",
        leadHasPhone: Boolean(validPhone),
        dealName: d.dealName,
        dealType: d.dealType || undefined,
        docTitle: d.docTitle,
        status: normalized,
        rawStatus: d.status,
        note: d.note,
        requiredFor: d.requiredFor,
        hasStoredFile: Boolean(d.storagePath),
        mimeType: d.mimeType || undefined,
        fileSizeBytes: d.fileSizeBytes || undefined,
        aadhaarMasked: formatMaskedAadhaar(d.aadhaarLast4),
        consentAcceptedAt: d.consentAcceptedAt ? d.consentAcceptedAt.toISOString() : undefined,
        rejectionReason: d.rejectionReason || undefined,
        verifiedByName: d.verifiedBy?.name || undefined,
        verifiedAt: d.verifiedAt ? d.verifiedAt.toISOString() : undefined,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      };
    });

    const verifiedCount = sanitizedDocs.filter((d) => d.status === "Verified").length;

    return NextResponse.json(
      toJsonSafe({
        success: true,
        documents: sanitizedDocs,
        totalCount: sanitizedDocs.length,
        verifiedCount,
        deals: deals.map((d) => ({
          id: d.id,
          label: `${d.lead?.name || "Buyer"} · ${d.locality || d.propertyTitle || "Deal"}`,
          leadId: d.leadId,
        })),
        leads: leads.map((l) => {
          const rawPhone = l.phoneE164 || l.phone || l.mobile || "";
          return {
            id: l.id,
            name: l.name,
            locality: l.locality || "",
            phoneDisplay: rawPhone
              ? canViewFullPhone
                ? rawPhone
                : maskPhoneNumber(rawPhone)
              : "",
            hasValidPhone: Boolean(normalizeAndValidateLeadPhone(rawPhone)),
          };
        }),
        dealTypeTemplates: REQUIRED_DOCS_BY_DEAL_TYPE,
        storageStatus: {
          configured: storageEnv.configured,
          bucket: storageEnv.bucket,
          missingVars: storageEnv.missingVars,
          label: storageEnv.configured ? STORAGE_TRUTHFUL_LABEL : STORAGE_UNCONFIGURED_LABEL,
          virusScanConfigured,
        },
        whatsappConfig,
        viewer: {
          role: ctx.userRole,
          isAdmin,
          canCreate: hasPermission(ctx.userRole, "deals:create") || hasPermission(ctx.userRole, "deals:edit"),
          canVerify,
          canExportDocket: isAdmin && hasPermission(ctx.userRole, "data_backup:export"),
        },
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch documents:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch document checklists" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["deals:create", "deals:edit"]);

    const rate = await checkScopedRateLimit({
      scope: "documents_mutate",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 40,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many document requests. Please wait." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = PostDocumentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const canViewAll =
      hasPermission(ctx.userRole, "deals:view_all") ||
      hasPermission(ctx.userRole, "deals:view_team");

    // 1. Issue signed expiring single-use upload link (48h)
    if (payload.action === "issue_upload_link") {
      const doc = await db.documentRecord.findFirst({
        where: { id: payload.documentId, companyId: ctx.companyId },
        include: { lead: { select: { id: true, assignedTherapistId: true, assignedAgentName: true } } },
      });
      if (!doc) {
        throw new NotFoundError("Document not found");
      }
      if (
        !canViewAll &&
        doc.lead &&
        doc.lead.assignedTherapistId !== ctx.userId &&
        (doc.lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
      ) {
        throw new ForbiddenError("You can only generate links for leads assigned to you.");
      }

      const { rawToken, expiresAt } = await issueDocumentToken({
        companyId: ctx.companyId,
        leadId: doc.leadId,
        documentId: doc.id,
        purpose: "upload",
        createdById: ctx.userId,
        maxUses: 1,
      });

      await db.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "document",
          entityId: doc.id,
          action: "UPLOAD_LINK_ISSUED",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            expiresAt: expiresAt.toISOString(),
            maxUses: 1,
          },
        },
      });

      return NextResponse.json({
        success: true,
        uploadUrl: buildUploadUrl(rawToken),
        expiresAt: expiresAt.toISOString(),
      });
    }

    // 2. Apply standard required checklist template for a deal type
    if (payload.action === "apply_template") {
      const lead = payload.leadId ? await assertLeadInCompany(payload.leadId, ctx.companyId) : null;
      if (
        lead &&
        !canViewAll &&
        lead.assignedTherapistId !== ctx.userId &&
        (lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
      ) {
        throw new ForbiddenError("You can only manage checklists for leads assigned to you.");
      }

      const items = REQUIRED_DOCS_BY_DEAL_TYPE[payload.dealType];
      const existingDocs = await db.documentRecord.findMany({
        where: { companyId: ctx.companyId, dealName: payload.dealName },
        select: { docTitle: true },
      });
      const existingSet = new Set(existingDocs.map((d) => d.docTitle.toLowerCase().trim()));
      const toCreate = items.filter((item) => !existingSet.has(item.docTitle.toLowerCase().trim()));

      const created = await db.$transaction(async (tx) => {
        const results = [];
        for (const item of toCreate) {
          const row = await tx.documentRecord.create({
            data: {
              companyId: ctx.companyId,
              leadId: lead?.id || null,
              dealName: payload.dealName,
              dealType: payload.dealType,
              docTitle: item.docTitle,
              requiredFor: item.requiredFor,
              status: "Requested",
              note: `Added from ${payload.dealType} required checklist`,
            },
          });
          results.push(row);
        }

        if (results.length > 0) {
          await tx.auditLog.create({
            data: {
              companyId: ctx.companyId,
              entityType: "document_checklist",
              entityId: ctx.companyId,
              action: "APPLY_TEMPLATE",
              actorId: ctx.userId,
              actorName: ctx.userName,
              actorRole: ctx.userRole,
              changes: {
                dealName: payload.dealName,
                dealType: payload.dealType,
                createdCount: results.length,
              },
            },
          });
        }
        return results;
      });

      return NextResponse.json(
        toJsonSafe({
          success: true,
          createdCount: created.length,
          skippedCount: items.length - created.length,
        }),
        { status: created.length > 0 ? 201 : 200 }
      );
    }

    // 3. Create single document request
    const { dealName, docTitle, requiredFor, dealType, leadId, status, note, generateUploadLink } =
      payload;
    const normalizedStatus = normalizeDocumentStatus(status);
    if (normalizedStatus === "Verified" || normalizedStatus === "Rejected") {
      requirePermission(ctx, "deals:approve");
    }

    const lead = leadId ? await assertLeadInCompany(leadId, ctx.companyId) : null;
    if (
      lead &&
      !canViewAll &&
      lead.assignedTherapistId !== ctx.userId &&
      (lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
    ) {
      throw new ForbiddenError("You can only create requests for leads assigned to you.");
    }

    const newDoc = await db.$transaction(async (tx) => {
      const created = await tx.documentRecord.create({
        data: {
          companyId: ctx.companyId,
          leadId: lead?.id || null,
          dealName,
          dealType,
          docTitle,
          status: normalizedStatus,
          note,
          requiredFor,
        },
      });

      await tx.notification.create({
        data: {
          companyId: ctx.companyId,
          userId: ctx.userId,
          userName: ctx.userName,
          type: "document",
          title: "Document Request Created",
          message: `Document checklist item added: ${docTitle} (${dealName}).`,
          linkUrl: "/documents",
          severity: "info",
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "document",
          entityId: created.id,
          action: "CREATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: { dealName, dealType, docTitle, status: normalizedStatus },
        },
      });

      return created;
    });

    let uploadUrl: string | undefined;
    let expiresAt: string | undefined;
    if (generateUploadLink) {
      const issued = await issueDocumentToken({
        companyId: ctx.companyId,
        leadId: lead?.id || null,
        documentId: newDoc.id,
        purpose: "upload",
        createdById: ctx.userId,
        maxUses: 1,
      });
      uploadUrl = buildUploadUrl(issued.rawToken);
      expiresAt = issued.expiresAt.toISOString();
    }

    return NextResponse.json(
      toJsonSafe({ success: true, document: newDoc, uploadUrl, expiresAt }),
      { status: 201 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed in POST /api/documents:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process document request" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rate = await checkScopedRateLimit({
      scope: "documents_mutate",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 40,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many document updates. Please wait." },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchDocumentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { id, status, note, rejectionReason } = parsed.data;
    const normalizedNextStatus = normalizeDocumentStatus(status);

    // Enforce explicit approval permission for verifying or rejecting documents
    if (normalizedNextStatus === "Verified" || normalizedNextStatus === "Rejected") {
      requirePermission(ctx, "deals:approve");
    } else {
      requireAnyPermission(ctx, ["deals:edit", "deals:approve"]);
    }

    if (
      normalizedNextStatus === "Rejected" &&
      (!rejectionReason || rejectionReason.trim().length < 3)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "A rejection reason (at least 3 characters) is required when rejecting a document.",
        },
        { status: 400 }
      );
    }

    const canViewAll =
      hasPermission(ctx.userRole, "deals:view_all") ||
      hasPermission(ctx.userRole, "deals:view_team");

    const updated = await db.$transaction(async (tx) => {
      const existing = await tx.documentRecord.findFirst({
        where: { id, companyId: ctx.companyId },
        include: {
          lead: { select: { assignedTherapistId: true, assignedAgentName: true } },
        },
      });
      if (!existing) {
        throw new NotFoundError("Document not found");
      }

      if (
        !canViewAll &&
        existing.lead &&
        existing.lead.assignedTherapistId !== ctx.userId &&
        (existing.lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
      ) {
        throw new ForbiddenError("You can only update documents for leads assigned to you.");
      }

      const now = new Date();
      const verificationData =
        normalizedNextStatus === "Verified"
          ? {
              verifiedById: ctx.userId,
              verifiedAt: now,
              rejectionReason: null,
            }
          : normalizedNextStatus === "Rejected"
          ? {
              verifiedById: ctx.userId,
              verifiedAt: now,
              rejectionReason: rejectionReason!.trim(),
            }
          : {};

      const defaultNote =
        normalizedNextStatus === "Verified"
          ? `Verified by ${ctx.userName}`
          : normalizedNextStatus === "Rejected"
          ? `Rejected: ${rejectionReason!.trim()}`
          : undefined;

      const res = await tx.documentRecord.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          status: normalizedNextStatus,
          ...(note !== undefined ? { note } : defaultNote ? { note: defaultNote } : {}),
          ...verificationData,
        },
      });
      if (res.count !== 1) {
        throw new NotFoundError("Document not found");
      }

      const fresh = await tx.documentRecord.findFirst({
        where: { id, companyId: ctx.companyId },
      });

      const auditAction =
        normalizedNextStatus === "Verified"
          ? "VERIFY"
          : normalizedNextStatus === "Rejected"
          ? "REJECT"
          : "UPDATE";

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "document",
          entityId: id,
          action: auditAction,
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            status: { from: normalizeDocumentStatus(existing.status), to: normalizedNextStatus },
            ...(normalizedNextStatus === "Rejected"
              ? { rejectionReason: rejectionReason!.trim() }
              : {}),
          },
        },
      });

      return fresh;
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        document: updated
          ? {
              ...updated,
              status: normalizeDocumentStatus(updated.status),
              aadhaarMasked: formatMaskedAadhaar(updated.aadhaarLast4),
              hasStoredFile: Boolean(updated.storagePath),
              storagePath: undefined,
            }
          : null,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update document:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update document status" },
      { status: 500 }
    );
  }
}

export const DOCUMENT_STATUS_CONSTANTS = DOCUMENT_WORKFLOW_STATUSES;
