import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { handleAuthError, requireRole } from "@/lib/auth/guards";
import { checkScopedRateLimit } from "@/lib/rate-limit";

const RevealSchema = z
  .object({
    key: z.enum(["META_WEBHOOK_VERIFY_TOKEN"]),
  })
  .strict();

/**
 * POST /api/lead-sources/reveal-secret
 * Strictly Admin-only + rate-limited + audit-logged endpoint to reveal the
 * non-OAuth webhook verify token when viewing the Webhook Setup Guide drawer.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireRole("ADMIN");

    const rate = await checkScopedRateLimit({
      scope: "reveal_webhook_secret",
      key: `${session.companyId}:${session.userId}`,
      maxAttempts: 5,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many secret reveal attempts. Wait before trying again." },
        { status: 429 }
      );
    }

    const raw = await req.json().catch(() => null);
    const parsed = RevealSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid secret key requested." }, { status: 400 });
    }

    const rawVal = process.env[parsed.data.key]?.trim() || "";
    const isPlaceholder =
      !rawVal ||
      rawVal.toUpperCase().startsWith("YOUR") ||
      rawVal.toUpperCase().includes("XXXX");

    await db.auditLog.create({
      data: {
        companyId: session.companyId,
        entityType: "webhook_secret",
        entityId: parsed.data.key,
        action: "REVEAL",
        actorId: session.userId,
        actorName: session.userId,
        actorRole: session.role,
        changes: { key: parsed.data.key, configured: !isPlaceholder },
      },
    });

    return NextResponse.json({
      configured: !isPlaceholder,
      envKey: parsed.data.key,
      value: isPlaceholder ? null : rawVal,
    });
  } catch (error) {
    const authRes = handleAuthError(error);
    if (authRes) return authRes;
    console.error("POST /api/lead-sources/reveal-secret error:", error);
    return NextResponse.json({ error: "Failed to check token status." }, { status: 500 });
  }
}
