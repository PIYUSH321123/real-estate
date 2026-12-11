# Database Migrations Guide

This project uses **Prisma Migrate** (`prisma@7.8.0`) with PostgreSQL. Never run `prisma db push` in production.

The migration history preserves the original two PhysioYoga migrations followed by the Real Estate CRM baseline migration:

1. `20260717084052_init`
2. `20260724125723_add_access_config`
3. `20261209183200_realestate_crm_baseline`
4. `20261210125500_add_dnd_entry`

## (a) Fresh / Empty Database

For a brand-new PostgreSQL database with no tables:

```bash
# Ensure DIRECT_URL (direct/session connection, port 5432 on Supabase) is set in .env
npx prisma migrate deploy
npx prisma migrate status
```

`prisma migrate deploy` applies all 3 migrations in order from zero, and `prisma migrate status` confirms `Database schema is up to date!`.

## (b) Existing Database Created Previously with `prisma db push`

If your existing staging/production database already contains all tables from `prisma/schema.prisma` (because it was previously synced using `prisma db push`), **do not** run `migrate deploy` blindly first or PostgreSQL will fail with "relation already exists".

Instead, back up your database first, then mark the already-applied baseline migration(s) ONCE before deploying:

1. Check current migration status:
   ```bash
   npx prisma migrate status
   ```
2. If `_prisma_migrations` already has `20260717084052_init` and `20260724125723_add_access_config`, mark only the new baseline migration as applied:
   ```bash
   npx prisma migrate resolve --applied 20261209183200_realestate_crm_baseline
   ```
   *(If `_prisma_migrations` does not exist yet because the DB was initialized purely with `db push`, mark all three historical baselines once in order:)*
   ```bash
   npx prisma migrate resolve --applied 20260717084052_init
   npx prisma migrate resolve --applied 20260724125723_add_access_config
   npx prisma migrate resolve --applied 20261209183200_realestate_crm_baseline
   ```
3. Verify status and run any future migrations normally:
   ```bash
   npx prisma migrate status
   npx prisma migrate deploy
   ```

## Creating Future Migrations (Development Only)

1. Edit `prisma/schema.prisma`.
2. Run against your local dev / shadow database (never against production):
   ```bash
   npx prisma migrate dev --name <descriptive_change_name>
   ```
3. Commit the generated SQL file under `prisma/migrations/`.
