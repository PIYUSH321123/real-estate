import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pickWorkspaceCallerId } from "../src/lib/services/telephony-service";
import { isWhatsAppCloudConfigured } from "../src/lib/services/whatsapp-cloud";
import {
  extractLeadFromEmailText,
  parsePortalLeadPayload,
  verifyPortalWebhookAuth,
} from "../src/lib/services/portal-ingest";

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

test("1. Workspace caller ID overrides global TWILIO_PHONE_NUMBER and falls back cleanly", () => {
  assert.equal(
    pickWorkspaceCallerId({ outboundCallerId: "+911600123456" }, "+912200000000"),
    "+911600123456"
  );
  assert.equal(
    pickWorkspaceCallerId({ outboundCallerId: "" }, "+912200000000"),
    "+912200000000"
  );
  assert.equal(
    pickWorkspaceCallerId({ outboundCallerId: "invalid-caller" }, "+912200000000"),
    "+912200000000"
  );
});

test("2. WhatsApp Cloud adapter fails closed when credentials are placeholders or unset", () => {
  const prevTok = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN;
  const prevId = process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID;
  try {
    process.env.WHATSAPP_CLOUD_ACCESS_TOKEN = "your-token";
    process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID = "1234567890";
    assert.equal(isWhatsAppCloudConfigured(), false);

    process.env.WHATSAPP_CLOUD_ACCESS_TOKEN = "EAAG_real_looking_test_token";
    process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID = "1234567890123";
    assert.equal(isWhatsAppCloudConfigured(), true);
  } finally {
    if (prevTok === undefined) delete process.env.WHATSAPP_CLOUD_ACCESS_TOKEN;
    else process.env.WHATSAPP_CLOUD_ACCESS_TOKEN = prevTok;
    if (prevId === undefined) delete process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID;
    else process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID = prevId;
  }
});

test("3. Portal webhook verifies HMAC-SHA256 + Bearer and parses JSON + email parser leads", () => {
  const secret = "test-portal-webhook-secret-123";
  const body = JSON.stringify({
    portal: "99acres",
    leadName: "Aarav Deshmukh",
    mobile: "9876543210",
    projectTitle: "Skyline Wakad",
  });
  const sig = "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");

  assert.equal(
    verifyPortalWebhookAuth({ rawBody: body, signatureHeader: sig, secret }),
    true
  );
  assert.equal(
    verifyPortalWebhookAuth({ rawBody: body, signatureHeader: "sha256=" + "0".repeat(64), secret }),
    false
  );
  assert.equal(
    verifyPortalWebhookAuth({ rawBody: body, authorizationHeader: `Bearer ${secret}`, secret }),
    true
  );

  const parsedJson = parsePortalLeadPayload(JSON.parse(body));
  assert.equal(parsedJson.ok, true);
  if (parsedJson.ok) {
    assert.equal(parsedJson.data.source, "99acres");
    assert.equal(parsedJson.data.phoneE164, "+919876543210");
  }

  const parsedEmail = parsePortalLeadPayload({
    emailSubject: "MagicBricks Alert: Project: Emerald Bay",
    emailBody: "Buyer: Neha Patil\nContact: +91 9822011223\nInterested in 3 BHK.",
  });
  assert.equal(parsedEmail.ok, true);
  if (parsedEmail.ok) {
    assert.equal(parsedEmail.data.source, "Email Parser");
    assert.equal(parsedEmail.data.name, "Neha Patil");
    assert.equal(parsedEmail.data.phoneE164, "+919822011223");
  }

  const extracted = extractLeadFromEmailText("Lead Alert", "Enquirer: Rohan Kulkarni | 9988776655");
  assert.equal(extracted.phone, "+919988776655");
});

test("4. docs/compliance-flows.md documents consent, DND, window, opt-out and audit flows", () => {
  const doc = fs.readFileSync(path.join(process.cwd(), "docs/compliance-flows.md"), "utf8");
  for (const needle of [
    "resolveConsentStatus",
    "resolveDndStatus",
    "09:00",
    "Not checked",
    "ComplianceLog",
    "AuditLog",
  ]) {
    assert.ok(doc.includes(needle), `docs/compliance-flows.md missing ${needle}`);
  }
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
