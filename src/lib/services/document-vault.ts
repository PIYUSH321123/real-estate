import crypto from "node:crypto";
import net from "node:net";
import db from "@/lib/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPlaceholderValue } from "@/lib/auth/jwt-secret";
import {
  DOCUMENT_MAX_BYTES,
  DOCUMENT_SIGNED_DOWNLOAD_TTL_SECONDS,
  DOCUMENT_UPLOAD_TTL_HOURS,
  isDownloadAllowedForStatus,
} from "@/lib/constants/documents";

export class StorageNotConfiguredError extends Error {
  statusCode = 503 as const;

  constructor(message = "Private storage bucket not configured") {
    super(message);
    this.name = "StorageNotConfiguredError";
  }
}

export interface DetectedFileMime {
  mime: "application/pdf" | "image/jpeg" | "image/png";
  ext: "pdf" | "jpg" | "png";
}

export interface VirusScanResult {
  scanned: boolean;
  clean: boolean;
  provider: "clamav" | "webhook" | "none";
  reason?: string;
}

export function isDownloadAllowedForDocument(status: string): boolean {
  return isDownloadAllowedForStatus(status);
}

const SAFE_SEGMENT_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function getDocsBucketName(): string {
  return (process.env.SUPABASE_DOCS_BUCKET || "crm-documents").trim() || "crm-documents";
}

/**
 * Checks whether server-side private Supabase Storage credentials are configured.
 * Does not check network/bucket existence (use `requirePrivateDocsBucket` for I/O).
 */
export function hasSupabaseStorageEnv(): {
  configured: boolean;
  bucket: string;
  missingVars: string[];
} {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  const bucket = getDocsBucketName();
  const missingVars: string[] = [];

  if (!url || isPlaceholderValue(url)) missingVars.push("SUPABASE_URL");
  if (!key || isPlaceholderValue(key)) missingVars.push("SUPABASE_SECRET_KEY");

  return {
    configured: missingVars.length === 0,
    bucket,
    missingVars,
  };
}

/**
 * Fails closed if the Supabase client cannot be built OR the bucket is missing / accidentally public.
 */
export async function requirePrivateDocsBucket() {
  const envStatus = hasSupabaseStorageEnv();
  if (!envStatus.configured) {
    throw new StorageNotConfiguredError("Private storage bucket not configured");
  }

  let supabase;
  try {
    supabase = createAdminClient();
  } catch {
    throw new StorageNotConfiguredError("Private storage bucket not configured");
  }

  const { data: bucketMeta, error } = await supabase.storage.getBucket(envStatus.bucket);
  if (error || !bucketMeta) {
    throw new StorageNotConfiguredError("Private storage bucket not configured");
  }

  // Enforce private-only bucket: fail closed if an operator accidentally created it as public
  if (bucketMeta.public === true) {
    throw new StorageNotConfiguredError(
      "Storage bucket is marked public; private bucket access required"
    );
  }

  return { supabase, bucket: envStatus.bucket };
}

/**
 * Verifies real MIME type from magic bytes (never trusts filename or Content-Type alone).
 */
export function detectDocumentMimeFromBytes(buf: Buffer): DetectedFileMime | null {
  if (!buf || buf.length < 8) return null;

  // PDF: %PDF-
  if (
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return { mime: "application/pdf", ext: "pdf" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  return null;
}

/**
 * ClamAV clamd TCP INSTREAM protocol client (port 3310 by default).
 */
async function scanBufferWithClamAv(
  buffer: Buffer,
  host: string,
  port: number
): Promise<VirusScanResult> {
  return new Promise<VirusScanResult>((resolve) => {
    const socket = net.createConnection({ host, port });
    const chunks: Buffer[] = [];
    let settled = false;

    const finish = (res: VirusScanResult) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(res);
    };

    socket.setTimeout(10_000, () => {
      finish({
        scanned: true,
        clean: false,
        provider: "clamav",
        reason: "ClamAV scan timed out (failing closed)",
      });
    });

    socket.on("error", () => {
      finish({
        scanned: true,
        clean: false,
        provider: "clamav",
        reason: "ClamAV daemon unavailable (failing closed)",
      });
    });

    socket.on("data", (d) => chunks.push(d));

    socket.on("end", () => {
      const responseText = Buffer.concat(chunks).toString("utf8").replace(/\0/g, "").trim();
      if (responseText.endsWith("OK")) {
        finish({ scanned: true, clean: true, provider: "clamav" });
      } else if (responseText.includes("FOUND")) {
        finish({
          scanned: true,
          clean: false,
          provider: "clamav",
          reason: `Malware detected by ClamAV: ${responseText}`,
        });
      } else {
        finish({
          scanned: true,
          clean: false,
          provider: "clamav",
          reason: `Unexpected ClamAV response (failing closed): ${responseText || "empty"}`,
        });
      }
    });

    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const sizeBuf = Buffer.alloc(4);
      sizeBuf.writeUInt32BE(buffer.length, 0);
      socket.write(sizeBuf);
      socket.write(buffer);
      const endBuf = Buffer.alloc(4);
      endBuf.writeUInt32BE(0, 0);
      socket.write(endBuf);
    });
  });
}

/**
 * Malware-scan hook: uses ClamAV (`CLAMAV_HOST` + `CLAMAV_PORT`) or
 * HTTP webhook (`DOCUMENT_VIRUS_SCAN_WEBHOOK_URL`).
 * When no scanner is configured, returns `{ scanned: false, clean: false, provider: "none" }`
 * so uploads remain in `"Pending scan"` and downloads stay blocked.
 */
export async function scanDocumentBuffer(
  buffer: Buffer,
  mime: string
): Promise<VirusScanResult> {
  const clamHost = process.env.CLAMAV_HOST?.trim();
  if (clamHost) {
    const clamPort = Number.parseInt(process.env.CLAMAV_PORT || "3310", 10) || 3310;
    return scanBufferWithClamAv(buffer, clamHost, clamPort);
  }

  const webhookUrl = process.env.DOCUMENT_VIRUS_SCAN_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return {
      scanned: false,
      clean: false,
      provider: "none",
      reason: "No malware scanner configured; file held in Pending scan.",
    };
  }

  try {
    const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sha256, byteLength: buffer.length, mime }),
    });
    if (!res.ok) {
      return {
        scanned: true,
        clean: false,
        provider: "webhook",
        reason: "Malware scan service rejected upload",
      };
    }
    const json = (await res.json().catch(() => ({}))) as { clean?: boolean; reason?: string };
    return {
      scanned: true,
      clean: json.clean === true,
      provider: "webhook",
      reason: json.clean ? undefined : json.reason || "File flagged by malware scanner",
    };
  } catch {
    // Fail closed if a configured scanner is unreachable
    return {
      scanned: true,
      clean: false,
      provider: "webhook",
      reason: "Malware scan service unavailable",
    };
  }
}

export function resolvePostUploadStatus(scanResult: VirusScanResult): "Uploaded" | "Pending scan" {
  return scanResult.scanned && scanResult.clean ? "Uploaded" : "Pending scan";
}

/**
 * Builds private bucket storage object key with zero PII: {companyId}/{leadId}/{uuid}.{ext}
 */
export function buildPrivateDocumentStoragePath(
  companyId: string,
  leadId: string | null | undefined,
  ext: "pdf" | "jpg" | "png"
): string {
  if (!SAFE_SEGMENT_REGEX.test(companyId)) {
    throw new Error("Invalid company segment for storage path");
  }
  const safeLeadSeg =
    leadId && SAFE_SEGMENT_REGEX.test(leadId) ? leadId : "deal";
  return `${companyId}/${safeLeadSeg}/${crypto.randomUUID()}.${ext}`;
}

/**
 * Validates optional Aadhaar last-4 field. Never accepts >4 digits to prevent full Aadhaar storage.
 */
export function validateAadhaarLast4Input(raw?: string | null): {
  valid: boolean;
  last4: string | null;
  error?: string;
} {
  if (raw === undefined || raw === null || raw.trim() === "") {
    return { valid: true, last4: null };
  }
  const cleaned = raw.replace(/[\s-]/g, "");
  if (cleaned.length > 4) {
    return {
      valid: false,
      last4: null,
      error:
        "Never enter your full 12-digit Aadhaar number. Enter ONLY the last 4 digits (or leave blank for non-Aadhaar ID).",
    };
  }
  if (!/^\d{4}$/.test(cleaned)) {
    return {
      valid: false,
      last4: null,
      error: "Aadhaar reference must be exactly 4 digits (e.g. 1234).",
    };
  }
  return { valid: true, last4: cleaned };
}

export function formatMaskedAadhaar(last4?: string | null): string | null {
  if (!last4 || !/^\d{4}$/.test(last4)) return null;
  return `XXXX-XXXX-${last4}`;
}

export function hashDocumentToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Creates a cryptographically random opaque token, stores only its SHA-256 hash in DB,
 * and returns the raw token for single-time delivery (no companyId in token/URL).
 */
export async function issueDocumentToken(params: {
  companyId: string;
  leadId?: string | null;
  documentId?: string | null;
  purpose: "upload" | "docket";
  createdById?: string | null;
  ttlHours?: number;
  ttlSeconds?: number;
  maxUses?: number;
}): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashDocumentToken(rawToken);
  const ttlMs = params.ttlSeconds
    ? params.ttlSeconds * 1000
    : (params.ttlHours ?? DOCUMENT_UPLOAD_TTL_HOURS) * 3600 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);

  await db.documentUploadToken.create({
    data: {
      companyId: params.companyId,
      leadId: params.leadId || null,
      documentId: params.documentId || null,
      tokenHash,
      purpose: params.purpose,
      expiresAt,
      maxUses: Math.max(1, params.maxUses ?? 1),
      useCount: 0,
      createdById: params.createdById || null,
    },
  });

  return { rawToken, expiresAt };
}

/**
 * Uploads verified bytes directly into the private Supabase Storage bucket.
 */
export async function uploadPrivateDocumentBytes(params: {
  companyId: string;
  leadId?: string | null;
  buffer: Buffer;
  declaredMime?: string;
}): Promise<{
  storagePath: string;
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  fileSizeBytes: number;
  scanResult: VirusScanResult;
}> {
  if (params.buffer.length === 0) {
    throw new Error("Uploaded file is empty");
  }
  if (params.buffer.length > DOCUMENT_MAX_BYTES) {
    throw new Error("File exceeds maximum allowed size of 10 MB");
  }

  const detected = detectDocumentMimeFromBytes(params.buffer);
  if (!detected) {
    throw new Error("Only valid PDF, JPG, or PNG files are accepted");
  }

  if (
    params.declaredMime &&
    params.declaredMime !== "application/octet-stream" &&
    params.declaredMime !== detected.mime
  ) {
    throw new Error("File content does not match declared file type");
  }

  const scanResult = await scanDocumentBuffer(params.buffer, detected.mime);
  if (scanResult.scanned && !scanResult.clean) {
    throw new Error(scanResult.reason || "Uploaded file failed security scan");
  }

  const { supabase, bucket } = await requirePrivateDocsBucket();
  const storagePath = buildPrivateDocumentStoragePath(
    params.companyId,
    params.leadId,
    detected.ext
  );

  const { error } = await supabase.storage
    .from(bucket)
    .upload(storagePath, params.buffer, {
      contentType: detected.mime,
      upsert: false,
    });

  if (error) {
    throw new Error("Failed to store document in private storage");
  }

  return {
    storagePath,
    mimeType: detected.mime,
    fileSizeBytes: params.buffer.length,
    scanResult,
  };
}

/**
 * Issues an ephemeral signed download URL (max 5 minutes). Never store or log the returned URL.
 */
export async function createEphemeralSignedDownloadUrl(
  storagePath: string,
  ttlSeconds = DOCUMENT_SIGNED_DOWNLOAD_TTL_SECONDS
): Promise<string> {
  const safeTtl = Math.min(300, Math.max(30, Math.trunc(ttlSeconds)));
  const { supabase, bucket } = await requirePrivateDocsBucket();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(storagePath, safeTtl);

  if (error || !data?.signedUrl) {
    throw new Error("Could not generate temporary download URL");
  }

  return data.signedUrl;
}

/**
 * Best-effort cleanup of an uploaded private storage blob if DB token consumption fails.
 */
export async function deletePrivateDocumentObject(storagePath: string): Promise<void> {
  try {
    const { supabase, bucket } = await requirePrivateDocsBucket();
    await supabase.storage.from(bucket).remove([storagePath]);
  } catch {
    // Cleanup is best-effort
  }
}
