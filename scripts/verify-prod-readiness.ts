import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseSentryDsn, scrubPii } from "../src/lib/monitoring";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`, err);
    failed++;
  }
}

test("1. Dockerfile and .dockerignore exist with non-root runner & healthcheck", () => {
  const df = fs.readFileSync(path.join(process.cwd(), "Dockerfile"), "utf8");
  const di = fs.readFileSync(path.join(process.cwd(), ".dockerignore"), "utf8");
  assert.ok(df.includes("FROM node:20-alpine AS runner"));
  assert.ok(df.includes("USER nextjs"));
  assert.ok(df.includes("HEALTHCHECK"));
  assert.ok(df.includes("/api/health"));
  assert.ok(di.includes(".env.*"));
  assert.ok(/\r?\n\.env\r?\n/.test(di));
  assert.ok(di.includes("node_modules"));
});

test("2. .env.production.example contains required production placeholders and zero live secrets", () => {
  const prodEnv = fs.readFileSync(path.join(process.cwd(), ".env.production.example"), "utf8");
  for (const key of [
    "JWT_SECRET",
    "INTEGRATION_ENCRYPTION_KEY",
    "BACKUP_ENCRYPTION_KEY",
    "CRON_SECRET",
    "UPSTASH_REDIS_REST_URL",
    "DATABASE_URL",
    "DIRECT_URL",
    "APP_BASE_URL",
    "TWILIO_ACCOUNT_SID",
    "SENTRY_DSN",
  ]) {
    assert.ok(prodEnv.includes(`${key}=`), `Missing ${key} in .env.production.example`);
  }
  assert.equal(/AIza[0-9A-Za-z_-]{20,}/.test(prodEnv), false);
  assert.equal(/\bSK[0-9a-fA-F]{32}\b/.test(prodEnv), false);
});

test("3. PII scrubber & Sentry DSN parser work safely", () => {
  const scrubbed = scrubPii(
    "Call failed for +919876543210 email buyer.test@example.com with Bearer secret_token_123"
  );
  assert.equal(scrubbed.includes("9876543210"), false);
  assert.equal(scrubbed.includes("buyer.test@example.com"), false);
  assert.equal(scrubbed.includes("secret_token_123"), false);
  assert.ok(scrubbed.includes("[REDACTED_PHONE]"));
  assert.ok(scrubbed.includes("[REDACTED_EMAIL]"));

  const dsn = parseSentryDsn("https://publicKey123@o123.ingest.sentry.io/456789");
  assert.deepEqual(dsn, {
    storeUrl: "https://o123.ingest.sentry.io/api/456789/store/",
    publicKey: "publicKey123",
  });
  assert.equal(parseSentryDsn(""), null);
});

test("4. Public and OTP routes all apply rate limiting & health route checks DB/security", () => {
  const rateLimitedFiles = [
    "src/app/api/public/inquiry/route.ts",
    "src/app/api/public/consent/route.ts",
    "src/app/api/public/properties/route.ts",
    "src/app/api/agent-sites/[slug]/route.ts",
    "src/app/api/otp/send/route.ts",
    "src/app/api/otp/verify/route.ts",
  ];
  for (const rel of rateLimitedFiles) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.ok(
      src.includes("checkScopedRateLimit") || src.includes("checkLoginRateLimit"),
      `${rel} must apply distributed rate limiting`
    );
  }

  const healthSrc = fs.readFileSync(path.join(process.cwd(), "src/app/api/health/route.ts"), "utf8");
  assert.ok(healthSrc.includes("SELECT 1"));
  assert.ok(healthSrc.includes("no-store"));
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
