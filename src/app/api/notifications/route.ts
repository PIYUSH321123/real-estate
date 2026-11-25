import { NextRequest, NextResponse } from "next/server";
import { gharsetuStore } from "@/lib/mock/store";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const unreadOnly = searchParams.get("unread") === "true";
    const userName = searchParams.get("userName") || "Sameer Khan";

    let notifications = [...gharsetuStore.notifications];

    if (userName && userName !== "all") {
      notifications = notifications.filter(
        (n) => !n.userName || n.userName.toLowerCase() === userName.toLowerCase()
      );
    }

    if (unreadOnly) {
      notifications = notifications.filter((n) => !n.isRead);
    }

    const unreadCount = gharsetuStore.notifications.filter(
      (n) => !n.isRead && (!n.userName || n.userName.toLowerCase() === userName.toLowerCase())
    ).length;

    return NextResponse.json({
      success: true,
      data: notifications,
      unreadCount,
    });
  } catch (error) {
    console.error("Failed to fetch notifications:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch notifications" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, markAllRead, userName } = body;

    if (markAllRead) {
      gharsetuStore.markAllNotificationsRead(userName);
      return NextResponse.json({ success: true, message: "All notifications marked as read" });
    }

    if (id) {
      gharsetuStore.markNotificationRead(id);
      return NextResponse.json({ success: true, message: "Notification marked as read" });
    }

    return NextResponse.json(
      { success: false, error: "Missing notification id or markAllRead flag" },
      { status: 400 }
    );
  } catch (error) {
    console.error("Failed to update notification:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
