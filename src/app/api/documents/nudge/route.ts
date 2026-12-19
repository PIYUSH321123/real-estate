import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { hasPermission } from "@/lib/auth/rbac";
import { isPlaceholderValue } from "@/lib/auth/jwt-secret";
import { getServerAppBaseUrl } from "@/lib/env";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { normalizeDocumentStatus } from "@/lib/constants/documents";
import { issueDocumentToken } from "@/lib/services/document-vault";
import { evaluateServerCompliance } from "@/lib/services/compliance-server";
import {
  normalizeAndValidateLeadPhone,
  TelephonyService,
} from "@/lib/services/telephony-service";
import {
  ForbiddenError,
  handleTenantGuardError,
  requireAnyPermission,
} from "@/lib/tenant-guard";

const NudgeRequestSchema = z
  .object({
    documentIds: z.array(z.string().trim().min(1).max(64)).min(1).max(25),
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

/**
 * POST /api/documents/nudge
 * Sends compliant WhatsApp upload reminders for missing/requested documents.
 * Enforces RBAC, rate limit, consent/OptOut/DND gate, and issues 48h single-use upload tokens.
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["deals:edit", "deals:create"]);

    const rate = await checkScopedRateLimit({
      scope: "documents_nudge",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many nudge requests. Please wait before trying again.",
        },
        { status: 429 }
      );
    }

    const whatsappConfig = getWhatsAppConfigStatus();
    if (!whatsappConfig.configured) {
      return NextResponse.json(
        {
          success: false,
          error: `WhatsApp provider is not configured (missing: ${whatsappConfig.missingKeys.join(", ")}).`,
        },
        { status: 503 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = NudgeRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Select 1 to 25 valid document items." },
        { status: 400 }
      );
    }

    const uniqueIds = Array.from(new Set(parsed.data.documentIds));
    const docs = await db.documentRecord.findMany({
      where: {
        companyId: ctx.companyId,
        id: { in: uniqueIds },
      },
      include: {
        lead: {
          select: {
            id: true,
            name: true,
            contactId: true,
            mobile: true,
            phone: true,
            phoneE164: true,
            assignedTherapistId: true,
            assignedAgentName: true,
          },
        },
      },
    });

    if (docs.length !== uniqueIds.length) {
      return NextResponse.json(
        { success: false, error: "One or more requested documents were not found." },
        { status: 404 }
      );
    }

    const canViewAll =
      hasPermission(ctx.userRole, "deals:view_all") ||
      hasPermission(ctx.userRole, "deals:view_team");

    for (const doc of docs) {
      if (
        !canViewAll &&
        doc.lead &&
        doc.lead.assignedTherapistId !== ctx.userId &&
        (doc.lead.assignedAgentName || "").toLowerCase() !== ctx.userName.toLowerCase()
      ) {
        throw new ForbiddenError("You can only nudge leads assigned to you.");
      }
    }

    const baseUrlInfo = getServerAppBaseUrl();
    const sentIds: string[] = [];
    const skipped: Array<{ documentId: string; docTitle: string; reason: string }> = [];

    for (const doc of docs) {
      const workflowStatus = normalizeDocumentStatus(doc.status);
      if (workflowStatus === "Verified") {
        skipped.push({
          documentId: doc.id,
          docTitle: doc.docTitle,
          reason: "Already verified",
        });
        continue;
      }

      if (!doc.lead) {
        skipped.push({
          documentId: doc.id,
          docTitle: doc.docTitle,
          reason: "No CRM lead linked to this checklist item",
        });
        continue;
      }

      const phoneE164 = normalizeAndValidateLeadPhone(
        doc.lead.phoneE164 || doc.lead.phone || doc.lead.mobile
      );
      if (!phoneE164) {
        skipped.push({
          documentId: doc.id,
          docTitle: doc.docTitle,
          reason: "Lead has no valid phone number on file",
        });
        continue;
      }

      const compliance = await evaluateServerCompliance({
        companyId: ctx.companyId,
        phoneE164,
        contactId: doc.lead.contactId || undefined,
        contactName: doc.lead.name,
        leadId: doc.lead.id,
        channel: "whatsapp",
        purpose: "service",
        triggeredBy: "document_nudge",
        dltTemplateId: "document_upload_request",
        persistLog: true,
      });

      if (compliance.decision !== "Allowed") {
        skipped.push({
          documentId: doc.id,
          docTitle: doc.docTitle,
          reason: compliance.reason,
        });
        continue;
      }

      const { rawToken } = await issueDocumentToken({
        companyId: ctx.companyId,
        leadId: doc.lead.id,
        documentId: doc.id,
        purpose: "upload",
        createdById: ctx.userId,
        maxUses: 1,
      });

      const uploadUrl = baseUrlInfo.baseUrl
        ? `${baseUrlInfo.baseUrl}/u/${rawToken}`
        : `/u/${rawToken}`;

      const renderedMessage = `Hello ${doc.lead.name}, to proceed with ${doc.dealName}, please upload a clear PDF/JPG/PNG copy of "${doc.docTitle}" using this single-use expiring link (valid 48h): ${uploadUrl}`;

      const dispatchRes = await TelephonyService.sendWhatsAppTemplate({
        companyId: ctx.companyId,
        leadId: doc.lead.id,
        leadName: doc.lead.name,
        leadPhoneE164: phoneE164,
        agentName: ctx.userName,
        templateId: "document_upload_request",
        renderedMessage,
      });

      if (!dispatchRes.success) {
        skipped.push({
          documentId: doc.id,
          docTitle: doc.docTitle,
          reason: dispatchRes.error || "WhatsApp provider delivery failed",
        });
        continue;
      }

      await db.documentRecord.updateMany({
        where: { id: doc.id, companyId: ctx.companyId },
        data: {
          note: `WhatsApp upload reminder sent on ${new Date().toLocaleDateString("en-IN")}`,
        },
      });

      await db.leadActivity.create({
        data: {
          leadId: doc.lead.id,
          type: "whatsapp",
          title: "Document Upload Reminder Sent",
          description: `Sent 48h single-use upload link for "${doc.docTitle}" (${doc.dealName}).`,
          operator: ctx.userName,
        },
      });

      sentIds.push(doc.id);
    }

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "document_nudge",
        entityId: ctx.companyId,
        action: "WHATSAPP_NUDGE",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          requestedCount: uniqueIds.length,
          sentCount: sentIds.length,
          skippedCount: skipped.length,
          sentIds,
          skippedReasons: skipped.map((s) => ({
            documentId: s.documentId,
            reason: s.reason,
          })),
        },
      },
    });

    return NextResponse.json({
      success: true,
      sentCount: sentIds.length,
      skippedCount: skipped.length,
      sentIds,
      skipped,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed in POST /api/documents/nudge");
    return NextResponse.json(
      { success: false, error: "Failed to dispatch document reminders" },
      { status: 500 }
    );
  }
}
