import { NextResponse } from "next/server";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { CANONICAL_ROLES, hasPermission } from "@/lib/auth/rbac";
import { checkScopedRateLimit } from "@/lib/rate-limit";

/**
 * GET /api/ai-voice/leads
 * Returns lightweight tenant- and role-scoped leads for "Test with a real lead" in Voice Studio.
 * Never returns phone numbers, emails, or cross-tenant records.
 */
export async function GET() {
  try {
    const session = await requireRole(...CANONICAL_ROLES);

    const rate = await checkScopedRateLimit({
      scope: "ai_voice_leads_get",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: 60,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many requests. Wait a moment." },
        { status: 429 }
      );
    }

    const canViewCompany =
      hasPermission(session.role, "leads:view_all") ||
      hasPermission(session.role, "leads:view_team");

    const rows = await db.lead.findMany({
      where: {
        companyId: session.companyId,
        ...(!canViewCompany
          ? {
              OR: [
                { assignedTherapistId: session.userId },
                { assignedAgentName: session.name },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        status: true,
        bhk: true,
        locality: true,
        city: true,
        siteVisits: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            property: {
              select: { title: true },
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });

    const leads = rows.map((row) => {
      const visitProperty = row.siteVisits[0]?.property?.title;
      const fallbackProperty = [row.bhk, row.locality || row.city].filter(Boolean).join(" in ");
      return {
        id: row.id,
        name: row.name,
        status: row.status,
        propertyName: visitProperty || fallbackProperty || "Featured Residences",
      };
    });

    return NextResponse.json({ success: true, leads });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("[AI Voice Leads GET Error]:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Failed to load leads." },
      { status: 500 }
    );
  }
}
