import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES, hasPermission } from "@/lib/auth/rbac";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { assertLeadInCompany, handleTenantGuardError } from "@/lib/tenant-guard";
import { signConsentRequestToken } from "@/lib/consent-token";
import { toE164 } from "@/lib/utils/phone-normalize";
import { getServerAppBaseUrl } from "@/lib/env";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(...CANONICAL_ROLES);
    const canRequest =
      hasPermission(session.role, "leads:edit") ||
      hasPermission(session.role, "compliance:manage");
    if (!canRequest) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const rate = await checkScopedRateLimit({
      scope: "lead_consent_request",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: 30,
      windowMinutes: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many consent request links generated. Wait before trying again." },
        { status: 429 }
      );
    }

    const { id } = await params;
    const lead = await assertLeadInCompany(id, session.companyId);

    const canViewAll =
      hasPermission(session.role, "leads:view_all") ||
      hasPermission(session.role, "leads:view_team");
    if (!canViewAll) {
      const isAssigned =
        lead.assignedTherapistId === session.userId ||
        (lead.assignedAgentName || "").toLowerCase().trim() ===
          session.name.toLowerCase().trim();
      if (!isAssigned) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const phoneE164 = toE164(lead.phoneE164 || lead.mobile || "");
    if (!phoneE164 || phoneE164.length < 8) {
      return NextResponse.json(
        { error: "Lead does not have a valid phone number for consent capture." },
        { status: 400 }
      );
    }

    const formId = "lead-consent-v3";
    const token = await signConsentRequestToken({
      companyId: session.companyId,
      leadId: lead.id,
      phoneE164,
      formId,
    });

    const { baseUrl } = getServerAppBaseUrl();
    const consentUrl = `${baseUrl || ""}/consent/${encodeURIComponent(token)}`;

    await Promise.all([
      db.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "form",
          title: "Consent Request Sent",
          description: `Generated digital consent request link (${formId}, valid for 72h).`,
          operator: session.name,
        },
      }),
      db.crmActivity.create({
        data: {
          leadId: lead.id,
          type: "whatsapp",
          summary: "Consent request link generated",
          dueDate: new Date(),
          status: "done",
          assignedToName: session.name,
          doneAt: new Date(),
          doneByName: session.name,
          feedback: `Share link with customer to record DPDP/TRAI affirmative consent (${formId}).`,
        },
      }),
      db.auditLog.create({
        data: {
          companyId: session.companyId,
          entityType: "lead",
          entityId: lead.id,
          action: "CONSENT_REQUEST",
          actorId: session.userId,
          actorName: session.name,
          actorRole: session.role,
          changes: { formId },
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      consentUrl,
      expiresInHours: 72,
      formId,
      message: "Consent request link generated. Share it with the buyer to capture consent.",
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("POST /api/leads/[id]/consent-request error:", error);
    return NextResponse.json({ error: "Failed to create consent request." }, { status: 500 });
  }
}
