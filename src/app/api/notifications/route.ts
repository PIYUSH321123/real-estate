import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { handleTenantGuardError, requirePermission } from "@/lib/tenant-guard";

const PatchNotificationSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    markAllRead: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Boolean(d.id || d.markAllRead), {
    message: "Missing notification id or markAllRead",
  });

function getNotificationOwnershipWhere(ctx: {
  companyId: string;
  userId: string;
  userName: string;
}) {
  return {
    companyId: ctx.companyId,
    OR: [
      { userId: ctx.userId },
      {
        userId: null,
        userName: { equals: ctx.userName, mode: "insensitive" as const },
      },
    ],
  };
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "notifications:view");

    const { searchParams } = new URL(request.url);
    const unreadOnly = searchParams.get("unread") === "true";

    const rows = await db.notification.findMany({
      where: {
        ...getNotificationOwnershipWhere(ctx),
        ...(unreadOnly ? { isRead: false } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const unreadCount = rows.filter((n) => !n.isRead).length;

    return NextResponse.json({
      success: true,
      data: rows.map((n) => ({
        id: n.id,
        userId: n.userId || undefined,
        userName: n.userName || undefined,
        type: n.type,
        title: n.title,
        message: n.message,
        linkUrl: n.linkUrl || undefined,
        isRead: n.isRead,
        severity: n.severity,
        isUrgent: n.isUrgent,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount,
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch notifications:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch notifications" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requirePermission(ctx, "notifications:view");

    const rawBody = await request.json();
    const parsed = PatchNotificationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { id, markAllRead } = parsed.data;
    const ownerWhere = getNotificationOwnershipWhere(ctx);

    if (markAllRead) {
      await db.notification.updateMany({
        where: { ...ownerWhere, isRead: false },
        data: { isRead: true },
      });
      return NextResponse.json({ success: true, message: "All notifications marked as read" });
    }

    if (id) {
      const updated = await db.notification.updateMany({
        where: { id, ...ownerWhere },
        data: { isRead: true },
      });
      if (updated.count === 0) {
        return NextResponse.json(
          { success: false, error: "Notification not found" },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, message: "Notification marked as read" });
    }

    return NextResponse.json(
      { success: false, error: "Missing notification id or markAllRead" },
      { status: 400 }
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to update notification:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update notification" },
      { status: 500 }
    );
  }
}
