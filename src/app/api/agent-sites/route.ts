import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { handleTenantGuardError } from "@/lib/tenant-guard";
import {
  generateUniqueSlug,
  normalizeEditableSlug,
} from "@/lib/utils/slugify";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const user = await db.user.findUnique({
      where: { id: ctx.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        miniSiteSlug: true,
        miniSiteTemplate: true,
        miniSiteHeadline: true,
        miniSiteBio: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const fallbackSlug =
      user.miniSiteSlug || generateUniqueSlug(user.name, [], "agent");

    return NextResponse.json({
      site: {
        id: user.id,
        userId: user.id,
        agentName: user.name,
        agentEmail: user.email,
        slug: fallbackSlug,
        template: user.miniSiteTemplate || "Clean",
        headline: user.miniSiteHeadline || `${user.name} · Property Advisory`,
        bio: user.miniSiteBio || "",
        whatsappPhone: user.phone || "",
        published: Boolean(user.miniSiteSlug),
      },
    });
  } catch (err) {
    const guarded = handleTenantGuardError(err);
    if (guarded) return guarded;
    console.error("Error fetching agent mini-sites:", err);
    return NextResponse.json({ error: "Failed to load agent mini-sites" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    const requestedSlug = normalizeEditableSlug(String(body.slug || ""));
    if (!requestedSlug) {
      return NextResponse.json(
        { error: "Please enter a valid URL slug (letters, numbers, hyphens)" },
        { status: 400 }
      );
    }

    const template = String(body.template || "Clean");
    const headline = body.headline ? String(body.headline).trim() : undefined;
    const bio = body.bio ? String(body.bio).trim() : undefined;

    const otherSlugs = await db.user.findMany({
      where: { id: { not: ctx.userId }, miniSiteSlug: { not: null } },
      select: { miniSiteSlug: true },
      take: 500,
    });

    const slugSet = new Set(
      otherSlugs.map((u) => u.miniSiteSlug!.toLowerCase()).filter(Boolean)
    );
    const uniqueSlug = slugSet.has(requestedSlug)
      ? generateUniqueSlug(requestedSlug, slugSet)
      : requestedSlug;

    const updated = await db.user.update({
      where: { id: ctx.userId },
      data: {
        miniSiteSlug: uniqueSlug,
        miniSiteTemplate: template,
        ...(headline !== undefined ? { miniSiteHeadline: headline } : {}),
        ...(bio !== undefined ? { miniSiteBio: bio } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        miniSiteSlug: true,
        miniSiteTemplate: true,
        miniSiteHeadline: true,
        miniSiteBio: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      site: {
        id: updated.id,
        userId: updated.id,
        agentName: updated.name,
        agentEmail: updated.email,
        slug: updated.miniSiteSlug,
        template: updated.miniSiteTemplate || "Clean",
        headline: updated.miniSiteHeadline || "",
        bio: updated.miniSiteBio || "",
        whatsappPhone: updated.phone || "",
        published: true,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    const guarded = handleTenantGuardError(err);
    if (guarded) return guarded;
    console.error("Error updating agent mini-site:", err);
    return NextResponse.json({ error: "Failed to update agent mini-site" }, { status: 500 });
  }
}
