import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { checkScopedRateLimit, extractTrustedClientIp } from "@/lib/rate-limit";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const ipAddress = extractTrustedClientIp((name) => req.headers.get(name));
    const rate = await checkScopedRateLimit({
      scope: "public_agent_site_get",
      key: ipAddress,
      ipAddress,
      maxAttempts: 60,
      windowMinutes: 1,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds || 60) } }
      );
    }

    const { slug } = await context.params;
    const normalized = decodeURIComponent(slug).toLowerCase().trim();

    const user = await db.user.findUnique({
      where: { miniSiteSlug: normalized },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        miniSiteSlug: true,
        miniSiteTemplate: true,
        miniSiteHeadline: true,
        miniSiteBio: true,
        company: { select: { id: true, name: true, slug: true, reraId: true } },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: "Agent mini-site not found" }, { status: 404 });
    }

    const properties = await db.property.findMany({
      where: { companyId: user.company.id },
      orderBy: { createdAt: "desc" },
      take: 12,
    });

    return NextResponse.json({
      site: {
        id: user.id,
        agentName: user.name,
        agentEmail: user.email,
        whatsappPhone: user.phone || "",
        slug: user.miniSiteSlug,
        template: user.miniSiteTemplate || "Clean",
        headline: user.miniSiteHeadline || `${user.name} · Property Advisory`,
        bio: user.miniSiteBio || "",
        agencyName: user.company.name,
        reraId: user.company.reraId || "",
      },
      properties: properties.map((p) => ({
        id: p.id,
        slug: p.slug || p.id,
        title: p.title,
        locality: p.locality,
        city: p.city || "",
        bhk: p.bhk,
        sqft: p.carpetAreaSqft || 0,
        priceDisplay: p.priceDisplay,
        status: p.status || "Ready",
        imageUrl: p.imageUrl || undefined,
      })),
    });
  } catch (err) {
    console.error("Failed to fetch agent mini-site:", err);
    return NextResponse.json({ error: "Failed to load agent mini-site" }, { status: 500 });
  }
}
