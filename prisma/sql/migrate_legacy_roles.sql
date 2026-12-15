-- Conditional, idempotent data migration for legacy UserRole values.
-- Covers all schema columns using enum `UserRole`: `"User"."role"`.
--
-- PREREQUISITES:
-- 1. Take a verified database backup first.
-- 2. Run `prisma/sql/check_legacy_roles.sql` and proceed ONLY if legacy count > 0.
-- 3. Execute with ON_ERROR_STOP=1:
--      psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f prisma/sql/migrate_legacy_roles.sql

BEGIN;

UPDATE "User"
SET "role" = 'ADMIN'
WHERE "role"::text = 'COMPANY_ADMIN';

UPDATE "User"
SET "role" = 'SALES_AGENT'
WHERE "role"::text = 'STAFF';

-- Safety guard: fail and roll back if any tenant with users is left without an ADMIN,
-- or if any unknown/legacy UserRole values remain anywhere in `"User"."role"`.
DO $$
DECLARE
  missing_admin_companies TEXT;
  remaining_legacy_count BIGINT;
BEGIN
  SELECT COUNT(*)
  INTO remaining_legacy_count
  FROM "User"
  WHERE "role"::text IN ('COMPANY_ADMIN', 'STAFF');

  IF remaining_legacy_count > 0 THEN
    RAISE EXCEPTION 'Legacy role migration incomplete: % legacy role row(s) still remain.', remaining_legacy_count;
  END IF;

  SELECT string_agg(c."slug" || ' (' || c."id" || ')', ', ')
  INTO missing_admin_companies
  FROM "Company" c
  WHERE EXISTS (SELECT 1 FROM "User" u WHERE u."companyId" = c."id")
    AND NOT EXISTS (
      SELECT 1
      FROM "User" u
      WHERE u."companyId" = c."id"
        AND u."role"::text = 'ADMIN'
    );

  IF missing_admin_companies IS NOT NULL THEN
    RAISE EXCEPTION 'Legacy role migration aborted: company/companies left with users but zero ADMINs: %', missing_admin_companies;
  END IF;
END $$;

COMMIT;
