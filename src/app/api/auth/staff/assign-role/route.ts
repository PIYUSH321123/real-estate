import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession, getUserSession } from "@/lib/auth-server";
import { CANONICAL_ROLES } from "@/lib/auth/rbac";
import { assignStaffRole } from "@/services/auth.service";

const assignRoleSchema = z
  .object({
    targetUserId: z.string().trim().min(1).max(64),
    newRole: z.enum(CANONICAL_ROLES),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const adminSession = await getAdminSession();
    const userSession = await getUserSession();

    if (!adminSession && !userSession) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!adminSession && userSession?.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Administrator privileges required" },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = assignRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: `Valid targetUserId and canonical newRole (${CANONICAL_ROLES.join(", ")}) are required`,
        },
        { status: 400 }
      );
    }

    const updatedUser = await assignStaffRole({
      targetUserId: parsed.data.targetUserId,
      newRole: parsed.data.newRole,
      actorAdminSession: adminSession,
      actorUserSession: userSession,
    });

    return NextResponse.json({
      success: true,
      message: `Successfully assigned role "${parsed.data.newRole}" to user ${updatedUser.name}`,
      user: updatedUser,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("Unauthorized") || msg.includes("Forbidden")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (msg === "Target user not found") {
      return NextResponse.json({ error: "Target user not found" }, { status: 404 });
    }
    console.error("Error in staff assign-role route:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
