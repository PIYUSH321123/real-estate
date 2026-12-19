import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { toJsonSafe } from "@/lib/serialize";
import {
  assertUserInCompany,
  handleTenantGuardError,
  requirePermission,
} from "@/lib/tenant-guard";
import { checkScopedRateLimit } from "@/lib/rate-limit";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (ctx.userRole.toUpperCase() !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only workspace administrators may reactivate team members." },
        { status: 403 }
      );
    }
    requirePermission(ctx, "users:manage");

    const rate = await checkScopedRateLimit({
      scope: "staff_reactivate",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 10,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many reactivation requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const { id } = await params;
    const targetUser = await assertUserInCompany(id, ctx.companyId, { allowInactive: true });

    const res = await db.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: targetUser.id,
          companyId: ctx.companyId,
          isActive: false,
        },
        data: {
          isActive: true,
          deactivatedAt: null,
        },
      });

      if (updated.count === 1) {
        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "user",
            entityId: targetUser.id,
            action: "REACTIVATE",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: {
              status: { from: "INACTIVE", to: "ACTIVE" },
              targetName: targetUser.name,
            },
          },
        });
      }

      return { alreadyActive: updated.count === 0 };
    });

    return NextResponse.json(
      toJsonSafe({
        success: true,
        alreadyActive: res.alreadyActive,
        targetUserId: targetUser.id,
        targetUserName: targetUser.name,
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("POST /api/staff/[id]/reactivate error:", error);
    return NextResponse.json({ error: "Failed to reactivate member." }, { status: 500 });
  }
}
