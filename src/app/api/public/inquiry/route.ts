import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { resolveTenant } from "@/lib/tenant";
import { getBuyerSession, getClientIp } from "@/lib/buyer-auth";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { toE164 } from "@/lib/utils/phone-normalize";

const publicInquirySchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(20).optional(),
    message: z.string().trim().max(500).optional(),
    propertyId: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

async function verifyTurnstileIfRequired(req: NextRequest, ipAddress: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || process.env.NODE_ENV !== "production") {
    return true;
  }

  const token =
    req.headers.get("x-turnstile-token")?.trim() ||
    req.headers.get("cf-turnstile-response")?.trim();
  if (!token) {
    return false;
  }

  try {
    const formData = new URLSearchParams({
      secret,
      response: token,
      ...(ipAddress !== "unknown" ? { remoteip: ipAddress } : {}),
    });
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formData.toString(),
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data?.success);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    // 1. Resolve tenant strictly from Host header subdomain
    const tenant = await resolveTenant(req);
    if (!tenant) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    // 2. Always require OTP-verified buyer_session on every request to this path
    const buyerSession = await getBuyerSession();
    if (!buyerSession || !buyerSession.phone) {
      return NextResponse.json(
        { error: "Phone OTP verification is required." },
        { status: 401 }
      );
    }

    // 3. Validate strict body schema (rejects unknown fields such as status, companyId, assignedTo)
    const rawBody = await req.json().catch(() => null);
    const parsed = publicInquirySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid inquiry payload." },
        { status: 400 }
      );
    }

    // 4. Bot protection (Turnstile in production when TURNSTILE_SECRET_KEY is configured)
    const ipAddress = getClientIp(req);
    const turnstileOk = await verifyTurnstileIfRequired(req, ipAddress);
    if (!turnstileOk) {
      return NextResponse.json(
        { error: "Bot verification failed." },
        { status: 403 }
      );
    }

    // 5. Rate limits: 5 requests per 10 minutes per IP and per phone
    const verifiedPhone = toE164(buyerSession.phone);
    if (ipAddress !== "unknown") {
      const ipRate = await checkScopedRateLimit({
        scope: "public_inquiry_ip",
        key: `${tenant.id}:ip:${ipAddress}`,
        ipAddress,
        maxAttempts: 5,
        windowMinutes: 10,
      });
      if (!ipRate.allowed) {
        return NextResponse.json(
          { error: "Too many inquiry requests. Please wait a few minutes." },
          { status: 429 }
        );
      }
    }

    const phoneRate = await checkScopedRateLimit({
      scope: "public_inquiry_phone",
      key: `${tenant.id}:phone:${verifiedPhone}`,
      ipAddress,
      maxAttempts: 5,
      windowMinutes: 10,
    });
    if (!phoneRate.allowed) {
      return NextResponse.json(
        { error: "Too many inquiry requests for this number. Please wait a few minutes." },
        { status: 429 }
      );
    }

    // 6. Optional tenant-scoped property reference
    let propertyLabel = "";
    let propertyBhk: string | null = null;
    let propertyLocality: string | null = null;
    if (parsed.data.propertyId) {
      const prop = await db.property.findFirst({
        where: {
          companyId: tenant.id,
          OR: [{ id: parsed.data.propertyId }, { slug: parsed.data.propertyId }],
        },
        select: { title: true, bhk: true, locality: true },
      });
      if (prop) {
        propertyLabel = prop.title;
        propertyBhk = prop.bhk;
        propertyLocality = prop.locality;
      }
    }

    const inquiryNote = [
      parsed.data.message || "Website inquiry submitted",
      propertyLabel ? `Property: ${propertyLabel}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    // 7. Create lead if new; NEVER overwrite an existing lead (record INQUIRY activity instead)
    const existingLead = await db.lead.findFirst({
      where: {
        companyId: tenant.id,
        OR: [{ phone: verifiedPhone }, { mobile: verifiedPhone }],
      },
      select: { id: true },
    });

    if (existingLead) {
      await db.leadActivity.create({
        data: {
          leadId: existingLead.id,
          type: "INQUIRY",
          title: "Website Inquiry",
          description: inquiryNote,
          operator: "Website",
        },
      });
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    try {
      const created = await db.lead.create({
        data: {
          companyId: tenant.id,
          name: parsed.data.name,
          mobile: verifiedPhone,
          phone: verifiedPhone,
          phoneE164: verifiedPhone,
          bhk: propertyBhk,
          locality: propertyLocality,
          source: "WEBSITE",
          status: "NEW",
          notes: parsed.data.message || null,
        },
        select: { id: true },
      });

      await db.leadActivity.create({
        data: {
          leadId: created.id,
          type: "INQUIRY",
          title: "Website Inquiry",
          description: inquiryNote,
          operator: "Website",
        },
      });
    } catch (err: unknown) {
      const prismaCode =
        typeof err === "object" && err !== null && "code" in err
          ? (err as { code?: string }).code
          : undefined;
      if (prismaCode === "P2002") {
        const concurrentLead = await db.lead.findFirst({
          where: {
            companyId: tenant.id,
            OR: [{ phone: verifiedPhone }, { mobile: verifiedPhone }],
          },
          select: { id: true },
        });
        if (concurrentLead) {
          await db.leadActivity.create({
            data: {
              leadId: concurrentLead.id,
              type: "INQUIRY",
              title: "Website Inquiry",
              description: inquiryNote,
              operator: "Website",
            },
          });
        }
      } else {
        throw err;
      }
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Failed to process public inquiry:", error);
    return NextResponse.json(
      { error: "Unable to submit inquiry right now." },
      { status: 500 }
    );
  }
}
