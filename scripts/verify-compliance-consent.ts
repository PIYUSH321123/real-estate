import assert from "node:assert/strict";
import {
  resolveConsentStatus,
  resolveDndStatus,
} from "../src/lib/services/consent-status";
import { ComplianceGateService } from "../src/lib/services/compliance-gate";

let passed = 0;
let failed = 0;

function runCheck(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL | ${name} ->`, err instanceof Error ? err.message : err);
    failed++;
  }
}

runCheck("Bug 1: Lead with no consent shows Missing and call is blocked", () => {
  const status = resolveConsentStatus({
    phone: "+919876543210",
    channel: "call",
    purpose: "service",
    consents: [],
    optOuts: [],
  });
  assert.equal(status.status, "Missing");
  assert.equal(status.allowed, false);
  assert.equal(status.channel, "call");
  assert.equal(status.timestamp, null);
  assert.equal(status.source, null);

  const gate = ComplianceGateService.evaluate({
    contactId: "lead-1",
    contactName: "Test Lead",
    phone: "+919876543210",
    channel: "call",
    purpose: "service",
    triggeredBy: "Dialer",
    consents: [],
    optOuts: [],
    dndResult: { isDnd: false, source: "internal_db", reason: "Clear" },
    recentCallLogs: [],
    leadPastCalls: [],
    overrideIstHour: 14,
  });
  assert.equal(gate.allowed, false);
  assert.equal(gate.decision, "Blocked");
  assert.match(gate.reason, /no valid consent/i);
});

runCheck("Bug 1: Lead with valid multi-channel consent shows Verified (with metadata) and service call is allowed", () => {
  const capturedAt = new Date(Date.now() - 2 * 86400_000).toISOString();
  const consents = [
    {
      id: "con-valid-1",
      contactId: "lead-2",
      phone_e164: "+919876543211",
      channel: "call" as const,
      channels: ["call", "whatsapp"] as Array<"call" | "whatsapp">,
      purpose: "service" as const,
      source: "Website digital form",
      status: "active" as const,
      proof: {
        text_version: "v3",
        url: "https://example.com/mini-website",
        ip: "122.170.10.22",
        timestamp: capturedAt,
      },
      createdAt: capturedAt,
    },
  ];

  const callStatus = resolveConsentStatus({
    phone: "+919876543211",
    channel: "call",
    purpose: "service",
    consents,
    optOuts: [],
  });
  assert.equal(callStatus.status, "Verified");
  assert.equal(callStatus.allowed, true);
  assert.equal(callStatus.timestamp, capturedAt);
  assert.equal(callStatus.channel, "call");
  assert.equal(callStatus.source, "Website digital form");

  const waStatus = resolveConsentStatus({
    phone: "+919876543211",
    channel: "whatsapp",
    purpose: "service",
    consents,
    optOuts: [],
  });
  assert.equal(waStatus.status, "Verified");
  assert.equal(waStatus.allowed, true);
  assert.equal(waStatus.channel, "whatsapp");

  const gate = ComplianceGateService.evaluate({
    contactId: "lead-2",
    contactName: "Verified Buyer",
    phone: "+919876543211",
    channel: "call",
    purpose: "service",
    triggeredBy: "Dialer",
    consents,
    optOuts: [],
    dndResult: { isDnd: false, source: "internal_db", reason: "Clear on internal DND" },
    recentCallLogs: [],
    leadPastCalls: [],
    overrideIstHour: 14,
  });
  assert.equal(gate.allowed, true);
  assert.equal(gate.decision, "Allowed");
});

runCheck("Bug 1: Expired and Revoked consent states are detected and blocked", () => {
  const twoYearsAgo = new Date(Date.now() - 730 * 86400_000).toISOString();
  const expired = resolveConsentStatus({
    phone: "+919876543212",
    channel: "call",
    purpose: "service",
    consents: [
      {
        id: "con-old",
        phone_e164: "+919876543212",
        channel: "call",
        purpose: "service",
        status: "active",
        source: "Portal",
        capturedAt: twoYearsAgo,
      },
    ],
    optOuts: [],
  });
  assert.equal(expired.status, "Expired");
  assert.equal(expired.allowed, false);

  const nowIso = new Date().toISOString();
  const revoked = resolveConsentStatus({
    phone: "+919876543212",
    channel: "whatsapp",
    purpose: "service",
    consents: [
      {
        id: "con-new",
        phone_e164: "+919876543212",
        channel: "whatsapp",
        purpose: "service",
        status: "active",
        source: "Website",
        capturedAt: nowIso,
      },
    ],
    optOuts: [
      {
        id: "opt-1",
        phone_e164: "+919876543212",
        channel: "all",
        reason: "STOP",
        createdAt: nowIso,
      },
    ],
  });
  assert.equal(revoked.status, "Revoked");
  assert.equal(revoked.allowed, false);
});

runCheck("Bug 1: NDNC shows Not checked when external provider absent; unknown DND fails closed", () => {
  const dndUnwired = resolveDndStatus({
    dndResult: { isDnd: false, source: "internal_db", externalChecked: false },
    purpose: "service",
    externalNdncWired: false,
  });
  assert.equal(dndUnwired.ndncRegistryState, "Not checked");
  assert.equal(dndUnwired.passed, true);

  const dndPromoUnwired = resolveDndStatus({
    dndResult: { isDnd: false, source: "internal_db", externalChecked: false },
    purpose: "promotional",
    externalNdncWired: false,
  });
  assert.equal(dndPromoUnwired.ndncRegistryState, "Not checked");
  assert.equal(dndPromoUnwired.dndStatus, "Unknown");
  assert.equal(dndPromoUnwired.passed, false);

  const dndFakeClientStore = resolveDndStatus({
    dndResult: { isDnd: false, source: "store" },
    purpose: "service",
    externalNdncWired: false,
  });
  assert.equal(dndFakeClientStore.dndStatus, "Unknown");
  assert.equal(dndFakeClientStore.passed, false);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
