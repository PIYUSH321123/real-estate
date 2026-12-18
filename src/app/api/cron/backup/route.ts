import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { runWorkspaceSnapshot } from "@/lib/services/workspace-backup";

function isAuthorizedCronRequest(req: NextRequest): boolean {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!secret || secret.length < 16) return false;

  const authHeader = req.headers.get("authorization") || "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function handleCronBackup(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized cron invocation" }, { status: 401 });
  }

  try {
    const companies = await db.company.findMany({
      where: { status: "Active" },
      select: { id: true, slug: true },
      take: 200,
    });

    const results: Array<{ companyId: string; status: "ok" | "failed"; error?: string }> = [];
    for (const c of companies) {
      try {
        await runWorkspaceSnapshot({
          companyId: c.id,
          actorId: "system-cron",
          actorName: "Scheduled Daily Backup",
          actorRole: "SYSTEM",
        });
        results.push({ companyId: c.id, status: "ok" });
      } catch (err) {
        results.push({
          companyId: c.id,
          status: "failed",
          error: err instanceof Error ? err.message : "Snapshot failed",
        });
      }
    }

    const okCount = results.filter((r) => r.status === "ok").length;
    return NextResponse.json({
      success: okCount === results.length,
      processed: results.length,
      succeeded: okCount,
      failed: results.length - okCount,
      results,
    });
  } catch (err) {
    console.error("Cron backup job error:", err);
    return NextResponse.json({ error: "Scheduled backup failed" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handleCronBackup(req);
}

export async function POST(req: NextRequest) {
  return handleCronBackup(req);
}
