import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  decodeTimeCursor,
  encodeTimeCursor,
  parseIstDateBoundary,
  redactPhonesInJson,
  redactPhonesInText,
  validateOccurredAt,
} from "../src/lib/services/activity-audit";

function run() {
  console.log("Running Activity Stream & Audit Trail tests...");

  // 1. Phone masking in free-text descriptions & nested AuditLog JSON
  const rawNote = "Called buyer on +91 98901 45210 and 9876543210 for visit.";
  const maskedNote = redactPhonesInText(rawNote);
  assert.equal(maskedNote.includes("9890145210"), false);
  assert.equal(maskedNote.includes("9876543210"), false);
  assert.ok(maskedNote.includes("+91 98XXX XX210"));
  assert.ok(maskedNote.includes("+91 98XXX XX210") || maskedNote.includes("XX"));

  const maskedJson = redactPhonesInJson({
    leadPhone: "+919890145210",
    nested: { note: "Reached 9876543210 via WhatsApp" },
    stage: { from: "New", to: "Qualified" },
  }) as { leadPhone: string; nested: { note: string }; stage: { from: string; to: string } };

  assert.equal(maskedJson.leadPhone, "+91 98XXX XX210");
  assert.equal(maskedJson.nested.note.includes("9876543210"), false);
  assert.equal(maskedJson.stage.to, "Qualified");

  // 2. OccurredAt rejects future timestamps
  const fixedNow = new Date("2026-12-18T10:00:00.000Z").getTime();
  assert.equal(
    validateOccurredAt("2026-12-18T11:00:00.000Z", fixedNow).valid,
    false,
    "Future occurredAt must be rejected"
  );
  assert.equal(validateOccurredAt("2026-12-18T09:30:00.000Z", fixedNow).valid, true);
  assert.equal(validateOccurredAt(undefined, fixedNow).valid, true);

  // 3. IST date boundary parsing
  const start = parseIstDateBoundary("2026-12-18", false);
  const end = parseIstDateBoundary("2026-12-18", true);
  assert.ok(start && end && end.getTime() > start.getTime());

  // 4. Cursor encoding/decoding
  const sampleDate = new Date("2026-12-18T09:00:00.000Z");
  const encoded = encodeTimeCursor(sampleDate, "act_123");
  const decoded = decodeTimeCursor(encoded);
  assert.ok(decoded);
  assert.equal(decoded!.id, "act_123");
  assert.equal(decoded!.createdAt.toISOString(), sampleDate.toISOString());
  assert.equal(decodeTimeCursor("invalid-cursor"), null);

  // 5. Verify append-only invariant in application source (zero auditLog.update / auditLog.delete calls)
  const srcRoot = path.join(process.cwd(), "src");
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "generated") out.push(...walk(full));
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        out.push(full);
      }
    }
    return out;
  };
  for (const file of walk(srcRoot)) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(
      /auditLog\.(update|updateMany|delete|deleteMany)\s*\(/i.test(content),
      false,
      `Found unexpected AuditLog mutation in ${file}`
    );
  }

  console.log("All Activity Stream & Audit Trail tests passed!");
}

run();
