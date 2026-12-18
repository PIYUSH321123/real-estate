import crypto from "node:crypto";
import { z } from "zod";
import db from "@/lib/db";
import { toE164 } from "@/lib/utils/phone-normalize";

export const SUPPORTED_PORTAL_SOURCES = [
  "99acres",
  "MagicBricks",
  "Housing.com",
  "NoBroker",
  "Email Parser",
  "Portal Webhook",
] as const;

export type SupportedPortalSource = (typeof SUPPORTED_PORTAL_SOURCES)[number];

const RawPortalWebhookSchema = z
  .object({
    portal: z.string().trim().min(1).max(60).optional(),
    source: z.string().trim().min(1).max(60).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    leadName: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().min(6).max(32).optional(),
    mobile: z.string().trim().min(6).max(32).optional(),
    email: z.string().trim().email().max(160).optional().or(z.literal("")),
    projectTitle: z.string().trim().max(160).optional(),
    propertyTitle: z.string().trim().max(160).optional(),
    locality: z.string().trim().max(120).optional(),
    bhk: z.string().trim().max(40).optional(),
    message: z.string().trim().max(1000).optional(),
    notes: z.string().trim().max(1000).optional(),
    externalId: z.string().trim().max(120).optional(),
    emailSubject: z.string().trim().max(240).optional(),
    emailBody: z.string().trim().max(4000).optional(),
  })
  .strict();

export interface NormalizedPortalLead {
  source: SupportedPortalSource;
  name: string;
  phoneE164: string;
  email: string | null;
  locality: string | null;
  bhk: string | null;
  note: string;
  externalId: string | null;
}

function normalizePortalSource(raw?: string): SupportedPortalSource {
  const s = (raw || "").trim().toLowerCase();
  if (s.includes("99")) return "99acres";
  if (s.includes("magic")) return "MagicBricks";
  if (s.includes("housing")) return "Housing.com";
  if (s.includes("nobroker")) return "NoBroker";
  if (s.includes("email")) return "Email Parser";
  return "Portal Webhook";
}

/**
 * Extracts a first Indian mobile (+91 / 10-digit) and sender name from an inbound
 * portal alert email body when structured fields are omitted.
 */
export function extractLeadFromEmailText(subject?: string, body?: string): {
  name?: string;
  phone?: string;
  projectTitle?: string;
} {
  const combined = `${subject || ""}\n${body || ""}`;
  const phoneMatch = combined.match(/(?:\+91[\s-]?)?([6-9]\d{9})\b/);
  const nameMatch = combined.match(/(?:Name|Buyer|Enquirer)\s*:\s*([^\n\r,;]{2,80})/i);
  const projectMatch = combined.match(/(?:Project|Property|Listing)\s*:\s*([^\n\r]{2,120})/i);

  return {
    phone: phoneMatch ? `+91${phoneMatch[1]}` : undefined,
    name: nameMatch ? nameMatch[1].trim() : undefined,
    projectTitle: projectMatch ? projectMatch[1].trim() : undefined,
  };
}

/**
 * Verifies inbound webhook authenticity using HMAC-SHA256 (`x-portal-signature: sha256=...`)
 * or exact Bearer secret (`Authorization: Bearer ...`) with timingSafeEqual.
 */
export function verifyPortalWebhookAuth(params: {
  rawBody: string;
  signatureHeader?: string | null;
  authorizationHeader?: string | null;
  secret?: string;
}): boolean {
  const secret = (params.secret ?? process.env.PORTAL_WEBHOOK_SECRET ?? "").trim();
  if (!secret || secret === "your-portal-webhook-secret") {
    return false;
  }

  const sigRaw = (params.signatureHeader || "").trim();
  if (sigRaw) {
    const providedHex = sigRaw.startsWith("sha256=") ? sigRaw.slice(7) : sigRaw;
    if (/^[0-9a-fA-F]{64}$/.test(providedHex)) {
      const expectedHex = crypto
        .createHmac("sha256", secret)
        .update(params.rawBody, "utf8")
        .digest("hex");
      return crypto.timingSafeEqual(
        Buffer.from(providedHex.toLowerCase(), "utf8"),
        Buffer.from(expectedHex, "utf8")
      );
    }
  }

  const authRaw = (params.authorizationHeader || "").trim();
  if (authRaw.toLowerCase().startsWith("bearer ")) {
    const token = authRaw.slice(7).trim();
    const a = Buffer.from(token, "utf8");
    const b = Buffer.from(secret, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  return false;
}

export function parsePortalLeadPayload(rawJson: unknown):
  | { ok: true; data: NormalizedPortalLead }
  | { ok: false; error: string } {
  const parsed = RawPortalWebhookSchema.safeParse(rawJson);
  if (!parsed.success) {
    return { ok: false, error: "Invalid portal payload schema." };
  }

  const d = parsed.data;
  const emailExtracted =
    d.emailSubject || d.emailBody ? extractLeadFromEmailText(d.emailSubject, d.emailBody) : {};

  const rawPhone = d.mobile || d.phone || emailExtracted.phone || "";
  const phoneE164 = toE164(rawPhone);
  if (!/^\+\d{8,15}$/.test(phoneE164)) {
    return { ok: false, error: "A valid lead mobile number is required." };
  }

  const source = normalizePortalSource(
    d.portal || d.source || (d.emailSubject || d.emailBody ? "Email Parser" : undefined)
  );
  const name = (d.name || d.leadName || emailExtracted.name || "Portal Lead").trim();
  const project = d.projectTitle || d.propertyTitle || emailExtracted.projectTitle || "";
  const noteParts = [
    `Inbound ${source}`,
    project ? `Project: ${project}` : "",
    d.externalId ? `Ref: ${d.externalId}` : "",
    d.message || d.notes || "",
  ].filter(Boolean);

  return {
    ok: true,
    data: {
      source,
      name,
      phoneE164,
      email: d.email && d.email.trim() ? d.email.trim().toLowerCase() : null,
      locality: d.locality?.trim() || null,
      bhk: d.bhk?.trim() || null,
      note: noteParts.join(" | ").slice(0, 900),
      externalId: d.externalId || null,
    },
  };
}

/**
 * Tenant-scoped portal lead ingestion with `(companyId, phone)` deduplication.
 * NEVER overwrites existing lead fields; appends a `LeadActivity` on duplicates.
 */
export async function ingestPortalLead(params: {
  companyId: string;
  lead: NormalizedPortalLead;
}): Promise<{ ok: true; leadId: string; deduplicated: boolean }> {
  const existing = await db.lead.findFirst({
    where: {
      companyId: params.companyId,
      OR: [{ phone: params.lead.phoneE164 }, { mobile: params.lead.phoneE164 }],
    },
    select: { id: true },
  });

  if (existing) {
    await db.leadActivity.create({
      data: {
        leadId: existing.id,
        type: "PORTAL_INQUIRY",
        title: `Inbound ${params.lead.source} Inquiry`,
        description: params.lead.note,
        operator: params.lead.source,
      },
    });
    return { ok: true, leadId: existing.id, deduplicated: true };
  }

  try {
    const created = await db.lead.create({
      data: {
        companyId: params.companyId,
        name: params.lead.name,
        mobile: params.lead.phoneE164,
        phone: params.lead.phoneE164,
        phoneE164: params.lead.phoneE164,
        email: params.lead.email,
        locality: params.lead.locality,
        bhk: params.lead.bhk,
        source: params.lead.source,
        status: "NEW",
        notes: params.lead.note,
      },
      select: { id: true },
    });

    await db.leadActivity.create({
      data: {
        leadId: created.id,
        type: "PORTAL_INQUIRY",
        title: `Inbound ${params.lead.source} Lead Captured`,
        description: params.lead.note,
        operator: params.lead.source,
      },
    });

    return { ok: true, leadId: created.id, deduplicated: false };
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? (err as { code?: string }).code
        : undefined;
    if (code === "P2002") {
      const concurrent = await db.lead.findFirst({
        where: {
          companyId: params.companyId,
          OR: [{ phone: params.lead.phoneE164 }, { mobile: params.lead.phoneE164 }],
        },
        select: { id: true },
      });
      if (concurrent) {
        await db.leadActivity.create({
          data: {
            leadId: concurrent.id,
            type: "PORTAL_INQUIRY",
            title: `Inbound ${params.lead.source} Inquiry`,
            description: params.lead.note,
            operator: params.lead.source,
          },
        });
        return { ok: true, leadId: concurrent.id, deduplicated: true };
      }
    }
    throw err;
  }
}
