import crypto from "node:crypto";
import db from "@/lib/db";
import { toJsonSafe } from "@/lib/serialize";
import { hasSupabaseStorageEnv, requirePrivateDocsBucket } from "@/lib/services/document-vault";
import { isPlaceholderValue } from "@/lib/auth/jwt-secret";

export const BACKUP_RETENTION_DAYS = 30;

export interface EncryptedBackupEnvelope {
  version: 1;
  algorithm: "aes-256-gcm";
  ivB64: string;
  authTagB64: string;
  ciphertextB64: string;
  sha256: string;
}

export function getBackupEnvStatus(): {
  configured: boolean;
  cronConfigured: boolean;
  encryptionConfigured: boolean;
  storageConfigured: boolean;
  missingKeys: string[];
} {
  const encKey = (
    process.env.BACKUP_ENCRYPTION_KEY ||
    process.env.INTEGRATION_ENCRYPTION_KEY ||
    ""
  ).trim();
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  const storage = hasSupabaseStorageEnv();

  const missingKeys: string[] = [];
  const encryptionConfigured = Boolean(encKey && encKey.length >= 32 && !isPlaceholderValue(encKey));
  const cronConfigured = Boolean(cronSecret && cronSecret.length >= 16 && !isPlaceholderValue(cronSecret));

  if (!encryptionConfigured) missingKeys.push("BACKUP_ENCRYPTION_KEY");
  if (!cronConfigured) missingKeys.push("CRON_SECRET");
  for (const k of storage.missingVars) {
    if (!missingKeys.includes(k)) missingKeys.push(k);
  }

  return {
    configured: encryptionConfigured && storage.configured,
    cronConfigured,
    encryptionConfigured,
    storageConfigured: storage.configured,
    missingKeys,
  };
}

export function deriveAes256Key(secret: string): Buffer {
  const trimmed = secret.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  return crypto.createHash("sha256").update(trimmed, "utf8").digest();
}

export function encryptBackupPayload(plaintext: Buffer, secret: string): {
  envelopeJson: Buffer;
  sha256: string;
} {
  const key = deriveAes256Key(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const sha256 = crypto.createHash("sha256").update(plaintext).digest("hex");

  const envelope: EncryptedBackupEnvelope = {
    version: 1,
    algorithm: "aes-256-gcm",
    ivB64: iv.toString("base64"),
    authTagB64: authTag.toString("base64"),
    ciphertextB64: encrypted.toString("base64"),
    sha256,
  };

  return {
    envelopeJson: Buffer.from(JSON.stringify(envelope), "utf8"),
    sha256,
  };
}

export function decryptBackupPayload(envelopeBuf: Buffer, secret: string): Buffer {
  const parsed = JSON.parse(envelopeBuf.toString("utf8")) as EncryptedBackupEnvelope;
  if (parsed.version !== 1 || parsed.algorithm !== "aes-256-gcm") {
    throw new Error("Unsupported backup encryption envelope");
  }
  const key = deriveAes256Key(secret);
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(parsed.ivB64, "base64")
  );
  decipher.setAuthTag(Buffer.from(parsed.authTagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.ciphertextB64, "base64")),
    decipher.final(),
  ]);
  const actualHash = crypto.createHash("sha256").update(decrypted).digest("hex");
  if (actualHash !== parsed.sha256) {
    throw new Error("Backup SHA-256 integrity check failed");
  }
  return decrypted;
}

export function computeRetentionExpiry(createdAt: Date, retentionDays = BACKUP_RETENTION_DAYS): Date {
  return new Date(createdAt.getTime() + retentionDays * 86_400_000);
}

export async function runWorkspaceSnapshot(params: {
  companyId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}) {
  const status = getBackupEnvStatus();
  if (!status.encryptionConfigured) {
    throw new Error("BACKUP_ENCRYPTION_KEY (min 32 chars) is not configured.");
  }
  const secret = (
    process.env.BACKUP_ENCRYPTION_KEY ||
    process.env.INTEGRATION_ENCRYPTION_KEY ||
    ""
  ).trim();

  const { supabase, bucket } = await requirePrivateDocsBucket();

  const [leads, contacts, properties, deals, siteVisits, documents, consents, optOuts] =
    await Promise.all([
      db.lead.findMany({ where: { companyId: params.companyId }, take: 5000 }),
      db.contact.findMany({ where: { companyId: params.companyId }, take: 5000 }),
      db.property.findMany({ where: { companyId: params.companyId }, take: 2000 }),
      db.deal.findMany({ where: { companyId: params.companyId }, take: 5000 }),
      db.siteVisit.findMany({ where: { companyId: params.companyId }, take: 5000 }),
      db.documentRecord.findMany({ where: { companyId: params.companyId }, take: 5000 }),
      db.consent.findMany({ where: { companyId: params.companyId }, take: 5000 }),
      db.optOut.findMany({ where: { companyId: params.companyId }, take: 5000 }),
    ]);

  const createdAt = new Date();
  const expiresAt = computeRetentionExpiry(createdAt, BACKUP_RETENTION_DAYS);

  const rawPayload = Buffer.from(
    JSON.stringify(
      toJsonSafe({
        companyId: params.companyId,
        createdAt: createdAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        retentionDays: BACKUP_RETENTION_DAYS,
        data: {
          leads,
          contacts,
          properties,
          deals,
          siteVisits,
          documents,
          consents,
          optOuts,
        },
      })
    ),
    "utf8"
  );

  const { envelopeJson, sha256 } = encryptBackupPayload(rawPayload, secret);
  const datePart = createdAt.toISOString().split("T")[0];
  const storagePath = `${params.companyId}/backups/${datePart}-${crypto.randomUUID()}.enc.json`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(storagePath, envelopeJson, {
      contentType: "application/json",
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Encrypted backup upload failed: ${uploadError.message}`);
  }

  // Enforce 30-day retention: delete expired backup objects for this workspace
  try {
    const { data: listed } = await supabase.storage.from(bucket).list(`${params.companyId}/backups`, {
      limit: 200,
    });
    if (Array.isArray(listed)) {
      const cutoffMs = Date.now() - BACKUP_RETENTION_DAYS * 86_400_000;
      const expiredPaths = listed
        .filter((f) => {
          const ts = f.created_at ? new Date(f.created_at).getTime() : NaN;
          return Number.isFinite(ts) && ts < cutoffMs;
        })
        .map((f) => `${params.companyId}/backups/${f.name}`);
      if (expiredPaths.length > 0) {
        await supabase.storage.from(bucket).remove(expiredPaths);
      }
    }
  } catch (pruneErr) {
    console.warn("[Backup] Non-fatal retention prune warning:", pruneErr);
  }

  const auditEntry = await db.auditLog.create({
    data: {
      companyId: params.companyId,
      entityType: "backup",
      entityId: storagePath,
      action: "SNAPSHOT_CREATED",
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      changes: {
        status: "Completed",
        storagePath,
        sha256,
        sizeBytes: envelopeJson.length,
        retentionDays: BACKUP_RETENTION_DAYS,
        expiresAt: expiresAt.toISOString(),
        algorithm: "aes-256-gcm",
        counts: {
          leads: leads.length,
          contacts: contacts.length,
          properties: properties.length,
          deals: deals.length,
          siteVisits: siteVisits.length,
          documents: documents.length,
        },
      },
    },
  });

  return {
    id: auditEntry.id,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    sha256,
    sizeBytes: envelopeJson.length,
    status: "Completed",
    retentionDays: BACKUP_RETENTION_DAYS,
  };
}
