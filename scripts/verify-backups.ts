import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  BACKUP_RETENTION_DAYS,
  computeRetentionExpiry,
  decryptBackupPayload,
  encryptBackupPayload,
} from "../src/lib/services/workspace-backup";
import { GET as cronBackupGet } from "../src/app/api/cron/backup/route";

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

async function main() {
  await runCheck("Bug 13: AES-256-GCM backup encrypt/decrypt round-trip succeeds and rejects tampered data/wrong key", () => {
    const key = "backup-test-encryption-key-at-least-32-chars!!";
    const sample = Buffer.from(JSON.stringify({ companyId: "c1", leads: [{ name: "Test" }] }), "utf8");
    const { envelopeJson, sha256 } = encryptBackupPayload(sample, key);
    assert.ok(sha256.length === 64);

    const decrypted = decryptBackupPayload(envelopeJson, key);
    assert.equal(decrypted.toString("utf8"), sample.toString("utf8"));

    assert.throws(() => decryptBackupPayload(envelopeJson, "wrong-key-different-secret-32chars!!"));

    const tamperedObj = JSON.parse(envelopeJson.toString("utf8"));
    tamperedObj.sha256 = "0".repeat(64);
    assert.throws(() =>
      decryptBackupPayload(Buffer.from(JSON.stringify(tamperedObj), "utf8"), key)
    );
  });

  await runCheck("Bug 13: 30-day backup retention expiry, vercel.json cron, and BACKUP_RESTORE.md exist", () => {
    assert.equal(BACKUP_RETENTION_DAYS, 30);
    const created = new Date("2026-12-01T00:00:00.000Z");
    const expires = computeRetentionExpiry(created);
    assert.equal(expires.toISOString(), "2026-12-31T00:00:00.000Z");

    const vercelCfg = JSON.parse(fs.readFileSync(path.resolve("vercel.json"), "utf8"));
    assert.equal(vercelCfg.crons[0].path, "/api/cron/backup");
    assert.equal(fs.existsSync(path.resolve("docs/BACKUP_RESTORE.md")), true);
  });

  await runCheck("Bug 13: /api/cron/backup rejects missing or invalid CRON_SECRET with 401", async () => {
    const prevCron = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "expected-cron-secret-123456";
    try {
      const noHeader = await cronBackupGet(new NextRequest("http://localhost:3000/api/cron/backup"));
      assert.equal(noHeader.status, 401);

      const wrongHeader = await cronBackupGet(
        new NextRequest("http://localhost:3000/api/cron/backup", {
          headers: { authorization: "Bearer wrong-secret-123456" },
        })
      );
      assert.equal(wrongHeader.status, 401);
    } finally {
      if (prevCron === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prevCron;
    }
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
