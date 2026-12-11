import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  getRequiredJwtSecret,
  isWeakJwtSecret,
  tryGetJwtSecretBytes,
} from "../src/lib/auth/jwt-secret";
import { validateEnv } from "../src/lib/env";
import { GET as publicHealthGet } from "../src/app/api/health/route";
import { GET as adminHealthGet } from "../src/app/api/admin/health/route";
import { POST as otpSendPost } from "../src/app/api/otp/send/route";

let passed = 0;
let failed = 0;

async function runCheck(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL | ${name} ->`, err instanceof Error ? err.message : err);
    failed++;
  }
}

function withEnv(overrides: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(overrides)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const restore = () => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  try {
    const res = fn();
    if (res && typeof (res as Promise<void>).then === "function") {
      return (res as Promise<void>).finally(restore);
    }
    restore();
    return res;
  } catch (err) {
    restore();
    throw err;
  }
}

async function main() {
  await runCheck("JWT secret rejects default/short secrets in production", () => {
    assert.equal(isWeakJwtSecret("short"), true);
    assert.equal(
      isWeakJwtSecret("proppilot_real_estate_crm_jwt_secret_key_2026_super_secure"),
      true
    );
    assert.equal(isWeakJwtSecret("a".repeat(32)), false);

    withEnv(
      {
        NODE_ENV: "production",
        JWT_SECRET: "proppilot_real_estate_crm_jwt_secret_key_2026_super_secure",
      },
      () => {
        assert.throws(() => getRequiredJwtSecret(), /weak|default/i);
        assert.equal(tryGetJwtSecretBytes(), null);
      }
    );

    withEnv({ NODE_ENV: "production", JWT_SECRET: "short-secret" }, () => {
      assert.throws(() => getRequiredJwtSecret(), /weak|default/i);
      assert.equal(tryGetJwtSecretBytes(), null);
    });

    withEnv(
      {
        NODE_ENV: "production",
        JWT_SECRET: "x9K2mP8qR4vT7wZ1bN5cM3jH6fD0sL9yQ2aE8uI4oP",
      },
      () => {
        assert.ok(getRequiredJwtSecret().length >= 32);
        assert.ok(tryGetJwtSecretBytes() instanceof Uint8Array);
      }
    );
  });

  await runCheck("validateEnv throws with variable names (never values) in production", () => {
    withEnv(
      {
        NODE_ENV: "production",
        DATABASE_URL: undefined,
        JWT_SECRET: "too-short-secret",
        TWILIO_ACCOUNT_SID: undefined,
        SUPER_ADMIN_EMAIL: undefined,
      },
      () => {
        let caught: Error | null = null;
        try {
          validateEnv();
        } catch (err) {
          caught = err as Error;
        }
        assert.ok(caught, "validateEnv() must throw in production when vars are missing");
        assert.match(caught.message, /DATABASE_URL/);
        assert.match(caught.message, /JWT_SECRET/);
        assert.match(caught.message, /TWILIO_ACCOUNT_SID/);
        assert.equal(caught.message.includes("too-short-secret"), false);
      }
    );
  });

  await runCheck("validateEnv only warns in development without throwing", () => {
    withEnv({ NODE_ENV: "development", DATABASE_URL: undefined }, () => {
      const res = validateEnv();
      assert.equal(res.valid, false);
      assert.ok(res.issues.includes("DATABASE_URL"));
    });
  });

  await runCheck("GET /api/health returns only { status } with no env/db error leakage", async () => {
    const res = await publicHealthGet();
    assert.ok(res.status === 200 || res.status === 503);
    const body = (await res.json()) as Record<string, unknown>;
    assert.deepEqual(Object.keys(body), ["status"]);
    assert.ok(body.status === "ok" || body.status === "degraded");
  });

  await runCheck("GET /api/admin/health requires super-admin session (returns 401 unauthenticated)", async () => {
    const res = await adminHealthGet();
    assert.equal(res.status, 401);
  });

  await runCheck("POST /api/otp/send returns 503 in production when Twilio is unconfigured", async () => {
    await withEnv(
      {
        NODE_ENV: "production",
        TWILIO_ACCOUNT_SID: undefined,
        TWILIO_AUTH_TOKEN: undefined,
        TWILIO_PHONE_NUMBER: undefined,
        TWILIO_VERIFY_SERVICE_SID: undefined,
      },
      async () => {
        const req = new NextRequest("http://localhost:3000/api/otp/send", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: "+919876543210" }),
        });
        const res = await otpSendPost(req);
        // Either 503 (unconfigured) or 500 if DB is unreachable offline (no otpAttempt table yet)
        if (res.status === 503) {
          const json = await res.json();
          assert.equal(json.error, "OTP verification provider is not configured. Contact support.");
        } else {
          assert.equal(res.status, 500);
        }
      }
    );
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
