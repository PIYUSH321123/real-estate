-- Read-only diagnostic query for legacy UserRole values (`COMPANY_ADMIN`, `STAFF`).
-- Run BEFORE `migrate_legacy_roles.sql`:
--   psql "$DIRECT_URL" -f prisma/sql/check_legacy_roles.sql
-- Only run `migrate_legacy_roles.sql` (after taking a verified backup) if total legacy count > 0.

-- 1. List every table/column in PostgreSQL using the `UserRole` enum type
SELECT
  table_schema,
  table_name,
  column_name,
  udt_name
FROM information_schema.columns
WHERE udt_name = 'UserRole'
ORDER BY table_schema, table_name, column_name;

-- 2. Count legacy `COMPANY_ADMIN` and `STAFF` rows per table/column (`User.role`)
SELECT
  'User' AS table_name,
  'role' AS column_name,
  COUNT(*) FILTER (WHERE "role"::text = 'COMPANY_ADMIN') AS company_admin_count,
  COUNT(*) FILTER (WHERE "role"::text = 'STAFF') AS staff_count,
  COUNT(*) FILTER (WHERE "role"::text IN ('COMPANY_ADMIN', 'STAFF')) AS total_legacy_count
FROM "User";

-- 3. Full breakdown by role
SELECT
  "role"::text AS role_value,
  COUNT(*) AS user_count
FROM "User"
GROUP BY "role"::text
ORDER BY user_count DESC, role_value ASC;

-- 4. Verify every company with users has at least one ADMIN (or legacy COMPANY_ADMIN)
SELECT
  c."id" AS company_id,
  c."slug" AS company_slug,
  COUNT(u."id") AS total_users,
  COUNT(u."id") FILTER (WHERE u."role"::text IN ('ADMIN', 'COMPANY_ADMIN')) AS admin_or_legacy_admin_count
FROM "Company" c
LEFT JOIN "User" u ON u."companyId" = c."id"
GROUP BY c."id", c."slug"
HAVING COUNT(u."id") > 0
   AND COUNT(u."id") FILTER (WHERE u."role"::text IN ('ADMIN', 'COMPANY_ADMIN')) = 0;
