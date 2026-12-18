# Workspace Backups & Disaster Recovery Runbook

## 1. Automated Encrypted Application Snapshots (30-Day Retention)
- **Schedule:** `vercel.json` triggers `GET /api/cron/backup` daily at `20:30 UTC` (`02:00 AM IST`).
- **Authentication:** Requires `Authorization: Bearer $CRON_SECRET` verified in constant time.
- **Encryption:** Payloads are tenant-scoped (`companyId`), serialized via `toJsonSafe`, encrypted with **AES-256-GCM** using `BACKUP_ENCRYPTION_KEY` (32-byte key / SHA-256 derived), signed with a SHA-256 plaintext digest, and uploaded to the private Supabase Storage bucket under `{companyId}/backups/YYYY-MM-DD-<uuid>.enc.json`.
- **Retention:** Each run automatically prunes backup objects older than **30 days** (`BACKUP_RETENTION_DAYS = 30`).
- **Visibility:** Admins can inspect the last backup timestamp, status, digest, and snapshot history under **Data & Backup** (`/data-backup`) and trigger an on-demand encrypted snapshot.

## 2. Database Point-in-Time Recovery (PITR) — Human Action Required
Application JSON snapshots complement, but do **not** replace, Postgres-level backups.
Before launch on production Supabase PostgreSQL:
1. Enable **Daily Backups + Point-in-Time Recovery (PITR)** in **Supabase Project Settings -> Database -> Backups**.
2. Set production secrets in hosting: `CRON_SECRET` (min 16 random chars) and `BACKUP_ENCRYPTION_KEY` (min 32 random chars / 64 hex chars).
3. Test restoring a dump/PITR snapshot to a staging branch and verify `npx prisma migrate status`.

## 3. Decrypting & Restoring an Encrypted Application Snapshot
1. Download the desired `.enc.json` object from the private Supabase Storage bucket (`SUPABASE_DOCS_BUCKET`, default `crm-documents`).
2. Decrypt with Node using `decryptBackupPayload(buffer, process.env.BACKUP_ENCRYPTION_KEY)` in `src/lib/services/workspace-backup.ts`, which automatically verifies the GCM authentication tag and SHA-256 integrity hash.
3. Reconcile or import the restored JSON records against a non-production database first before promoting to production.
