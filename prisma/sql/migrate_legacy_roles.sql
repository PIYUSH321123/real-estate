-- Data Migration: Legacy Roles -> Canonical 6 CRM Roles
-- Run manually against your PostgreSQL database BEFORE removing
-- COMPANY_ADMIN and STAFF from `enum UserRole` in `prisma/schema.prisma`.
-- Do NOT execute automatically in CI or against unbacked databases.

BEGIN;

UPDATE "User"
SET "role" = 'ADMIN'
WHERE "role"::text = 'COMPANY_ADMIN';

UPDATE "User"
SET "role" = 'SALES_AGENT'
WHERE "role"::text = 'STAFF';

COMMIT;
