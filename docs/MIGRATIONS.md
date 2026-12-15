# Database Migrations & Production Sync Runbook

This project uses **Prisma Migrate** (`prisma@7.8.0`) with PostgreSQL (`prisma.config.ts` reads `DIRECT_URL || DATABASE_URL`).
Never run `prisma db push` against staging or production databases.

## Migration Inventory

All migrations under `prisma/migrations/`:

1. `20260717084052_init` — Original legacy schema (`PlatformUser`, `Company`, `User`, `SubscriptionPlan`, `Project`, `Patient`, `Session`, `TreatmentPlan`, `Campaign`, `Lead`, `LostReason`, `Exercise`, `ExercisePrescription`).
2. `20260724125723_add_access_config` — Adds `Company.status`, `Patient.password`, and `CompanyAccessConfig`.
3. `20261209183200_realestate_crm_baseline` — Real Estate CRM baseline: expands `UserRole` (`ADMIN`, `SALES_MANAGER`, `SALES_AGENT`, `TELECALLER`, `MARKETING`, `CHANNEL_PARTNER`), updates `Company`/`User`/`Lead` columns, and creates 24 Real Estate CRM tables (`Branch`, `Contact`, `Enquiry`, `Property`, `SiteVisit`, `Deal`, `ComplianceLog`, `Consent`, `OptOut`, `AuditLog`, `CrmActivity`, `ChatterMessage`, `LeadActivity`, `FollowUpTask`, `Notification`, `CoBrokingListing`, `LoanApplication`, `DocumentRecord`, `Referral`, `CallLog`, `WhatsAppMessage`, `NumberRoute`, `Buyer`, `OtpAttempt`).
4. `20261210125500_add_dnd_entry` — Adds `DndEntry` table for TRAI DND checks.
5. `20261210173000_add_multitenant_indexes` — Adds 55 multi-tenant `[companyId]` and composite indexes across 28 tenant tables. **(Must be applied via `migrate deploy`, NOT `--resolved` as already applied unless you manually ran its index DDL!)**

---

## Production Runbook: Syncing Migration History on an Existing Database

If your production database was created or modified earlier with `prisma db push`, run the steps below **in exact order**. Ensure `DIRECT_URL` (direct PostgreSQL session port `5432`, not the PgBouncer transaction pooler) is exported in your environment.

### Step 1: Take a Full Backup & Verify Restore

Before touching migration history or schema:

1. Create a full logical dump or Supabase snapshot:
   ```bash
   pg_dump "$DIRECT_URL" --format=custom --no-owner --no-acl -f "backup_$(date +%Y%m%d_%H%M%S).dump"
   ```
2. Verify the dump is valid and restores cleanly into a throwaway local/temporary database:
   ```bash
   pg_restore --list backup_YYYYMMDD_HHMMSS.dump | head -n 20
   ```
   Do **not** proceed unless you have confirmed a working backup restore.

### Step 2: Inspect Current Migration Status

```bash
npx prisma migrate status
```

- If `_prisma_migrations` does not exist yet or shows historical baseline migrations as unapplied while those tables already exist in PostgreSQL, continue to Step 3.

### Step 3: Verify Baseline Matches Live DB (Drift Check Before `--resolve`)

Compare what the migration history creates against your live production database **before** marking any migration applied (`--from-config-datasource` reads `DIRECT_URL || DATABASE_URL` from `prisma.config.ts`):

```bash
# Option A (uses a local shadow DB to replay prisma/migrations vs live DB):
npx prisma migrate diff \
  --from-config-datasource \
  --to-migrations ./prisma/migrations \
  --script
```

*(Note: `--to-migrations` replays migrations in a shadow database; ensure a local shadow DB or `SHADOW_DATABASE_URL` is configured if your managed Postgres user cannot create temporary databases. You can also inspect `npx prisma migrate diff --from-config-datasource --to-schema ./prisma/schema.prisma --script` as a read-only sanity check.)*

#### How to read the diff output:

- **Safe / Expected baseline state** (if migrations 1–4 are already in prod via `db push`, and migration 5 is pending):
  - The SQL output contains **only additive `CREATE INDEX ...` statements** matching `prisma/migrations/20261210173000_add_multitenant_indexes/migration.sql`.
  - There are **zero** `DROP TABLE`, `DROP COLUMN`, `ALTER COLUMN`, or missing `CREATE TABLE` statements.
- **Zero output** (or exit code `0` with `--exit-code`):
  - Live database already matches all migrations 100% (including indexes).
- **Unexpected `DROP`, `ALTER`, or `CREATE TABLE` statements** (exit code `2` with extra DDL beyond pending migrations):
  - **STOP.** Your live DB has schema drift relative to the migrations. Inspect the SQL manually and reconcile before resolving.

### Step 4: Mark ONLY Already-Applied Baseline Migrations as Resolved

For each migration whose tables/columns **already exist** in your production database, run `--resolve --applied` **once**.

- **NEVER** run `--resolve --applied` on `20261210173000_add_multitenant_indexes` (or any newer migration whose DDL is NOT yet in the live DB) — doing so would skip creating those indexes!

```bash
# Only resolve the migrations whose objects ALREADY exist in your live DB:
npx prisma migrate resolve --applied 20260717084052_init
npx prisma migrate resolve --applied 20260724125723_add_access_config
npx prisma migrate resolve --applied 20261209183200_realestate_crm_baseline
npx prisma migrate resolve --applied 20261210125500_add_dnd_entry
```

*(If `npx prisma migrate status` showed any of the earlier ones were already recorded in `_prisma_migrations`, skip those specific lines.)*

### Step 5: Apply Remaining Migrations (`migrate deploy`) & Confirm Zero Drift

```bash
npx prisma migrate deploy
npx prisma migrate status
```

Expected final output from `npx prisma migrate status`:

```text
Database schema is up to date!
```

And a subsequent drift check:

```bash
npx prisma migrate diff \
  --from-config-datasource \
  --to-schema ./prisma/schema.prisma \
  --exit-code
```

Expected exit code: `0` (empty diff / no drift).

---

## Legacy `UserRole` Data Migration Check (Conditional)

If the database previously ran with legacy role values (`COMPANY_ADMIN`, `STAFF`), run the **read-only check** first:

```bash
psql "$DIRECT_URL" -f prisma/sql/check_legacy_roles.sql
```

- Run `prisma/sql/migrate_legacy_roles.sql` **ONLY if** the legacy row count returned by `check_legacy_roles.sql` is `> 0`, and **only after** taking a verified backup:

```bash
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f prisma/sql/migrate_legacy_roles.sql
```

`prisma/sql/migrate_legacy_roles.sql` runs inside a single transaction, maps `COMPANY_ADMIN -> ADMIN` and `STAFF -> SALES_AGENT`, and raises an exception (rolling back) if any active/existing company would be left without an `ADMIN` user.

---

## Fresh / Empty Database Setup

For a brand-new empty PostgreSQL database (staging, CI, or local throwaway testing):

```bash
npx prisma migrate deploy
npx prisma migrate status
npm run seed
npm run verify:lookups
```

---

## Running Baseline Seeds in CI / Hosting Without `devDependencies`

`npm run seed` invokes `tsx prisma/seed.ts` (with `tsx` declared in `devDependencies`).

- **Recommended (CI / Pre-deploy step):** Run `npm run seed` in your CI workflow or release job **before** pruning `devDependencies`, where `tsx` is available:
  ```bash
  npx prisma migrate deploy && npm run seed && npm run verify:lookups
  ```
- **Production runtime container built with `npm install --omit=dev`:** Do **not** install `tsx` into production runtime images. Either:
  1. Execute migrations + `npm run seed` in an ephemeral CI/CD release step (recommended), OR
  2. Run a compiled JS seed or Node's built-in TypeScript execution (Node `>=22.18` / `24.x` supports `.ts` natively when imports use explicit `.ts` / standard Node modules without `tsx`-only path aliases — `prisma/seed.ts` is kept self-contained with relative imports and zero Next.js/alias imports for this reason).
