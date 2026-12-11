import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { toJsonSafe } from "../src/lib/serialize";
import {
  COMPLIANCE_THRESHOLDS,
  ComplianceGateService,
} from "../src/lib/services/compliance-gate";
import {
  checkDndStatus,
  registerExternalDndProvider,
} from "../src/lib/services/dnd-provider";
import {
  TelephonyService,
  TwilioConfigError,
} from "../src/lib/services/telephony-service";
import {
  AiVoiceConfigError,
  AiVoiceQualificationEngine,
} from "../src/lib/services/ai-voice-qualification";
import { GET as voiceTokenGet } from "../src/app/api/telephony/token/route";
import { POST as simulatePost } from "../src/app/api/ai-voice/simulate/route";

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

function withEnv<T>(
  overrides: Record<string, string | undefined>,
  fn: () => T
): T {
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
    const out = fn();
    if (out && typeof (out as unknown as Promise<unknown>).then === "function") {
      return (out as unknown as Promise<unknown>).finally(restore) as unknown as T;
    }
    restore();
    return out;
  } catch (err) {
    restore();
    throw err;
  }
}

async function main() {
  // 1. Phase 1: toJsonSafe BigInt serialization without global patch
  await runCheck("toJsonSafe handles safe BigInt, >MAX_SAFE_INTEGER BigInt, nested objects/Date without global prototype patch", () => {
    assert.equal("toJSON" in BigInt.prototype, false);

    const payload = {
      budgetPaise: BigInt(150000000),
      overflowPaise: BigInt("9007199254740993"),
      nested: [{ brokeragePaise: BigInt(3000000), createdAt: new Date("2026-12-10T00:00:00.000Z") }],
    };

    const safe = toJsonSafe(payload);
    assert.equal(safe.budgetPaise, 150000000);
    assert.equal(safe.overflowPaise, "9007199254740993");
    assert.equal(safe.nested[0].brokeragePaise, 3000000);
    assert.equal(typeof safe.nested[0].createdAt, "string");
    assert.doesNotThrow(() => JSON.stringify(safe));
  });

  // 2. Phase 3: generateVoiceToken throws on missing or non-SK API key
  await runCheck("generateVoiceToken throws TwilioConfigError on missing or non-SK key, succeeds with SK key", () => {
    const dummyAccountSid = `AC${"0".repeat(32)}`;
    const dummyApiKeySid = `SK${"0".repeat(32)}`;
    const dummyTwimlAppSid = `AP${"0".repeat(32)}`;

    withEnv(
      {
        TWILIO_ACCOUNT_SID: dummyAccountSid,
        TWILIO_API_KEY_SID: dummyAccountSid, // non-SK!
        TWILIO_API_KEY: undefined,
        TWILIO_API_KEY_SECRET: "secret-val",
        TWILIO_API_SECRET: undefined,
        TWILIO_TWIML_APP_SID: dummyTwimlAppSid,
      },
      () => {
        assert.throws(
          () => TelephonyService.generateVoiceToken("comp_user"),
          (err: unknown) =>
            err instanceof TwilioConfigError &&
            err.message.includes("TWILIO_API_KEY_SID") &&
            !err.message.includes("secret-val")
        );
      }
    );

    withEnv(
      {
        TWILIO_ACCOUNT_SID: dummyAccountSid,
        TWILIO_API_KEY_SID: undefined,
        TWILIO_API_KEY: undefined,
        TWILIO_API_KEY_SECRET: undefined,
        TWILIO_API_SECRET: undefined,
        TWILIO_TWIML_APP_SID: dummyTwimlAppSid,
      },
      () => {
        assert.throws(() => TelephonyService.generateVoiceToken("comp_user"), TwilioConfigError);
      }
    );

    withEnv(
      {
        TWILIO_ACCOUNT_SID: dummyAccountSid,
        TWILIO_API_KEY_SID: dummyApiKeySid,
        TWILIO_API_KEY_SECRET: "test-api-secret-xyz",
        TWILIO_TWIML_APP_SID: dummyTwimlAppSid,
      },
      () => {
        const res = TelephonyService.generateVoiceToken("comp_user");
        assert.equal(res.success, true);
        assert.equal(res.ttl, 600);
        assert.ok(typeof res.token === "string" && res.token.split(".").length === 3);
      }
    );
  });

  // 3. Phase 4: Compliance checks fail closed + real CallLog metrics + DND provider interface
  await runCheck("ComplianceGateService fails closed when lookup data is missing or errored", () => {
    const missingAll = ComplianceGateService.evaluate({
      contactId: "c1",
      contactName: "Test",
      phone: "+919876543210",
      channel: "call",
      purpose: "service",
      triggeredBy: "Test",
      // intentionally omit consents, optOuts, dndResult, recentCallLogs, leadPastCalls
    });
    assert.equal(missingAll.allowed, false);
    assert.equal(missingAll.checks.consent.passed, false);
    assert.equal(missingAll.checks.optOut.passed, false);
    assert.equal(missingAll.checks.dnd.passed, false);
    assert.equal(missingAll.checks.frequencyCap.passed, false);
    assert.equal(missingAll.checks.spamRisk.passed, false);
  });

  await runCheck("ComplianceGateService allows valid consent + clear DND + healthy CallLog metrics, blocks bad metrics or DND", () => {
    const allowed = ComplianceGateService.evaluate({
      contactId: "c1",
      contactName: "Aarav",
      phone: "+919876543210",
      channel: "call",
      purpose: "service",
      triggeredBy: "Click-to-Call",
      consents: [
        {
          id: "con-1",
          contactId: "c1",
          phone_e164: "+919876543210",
          channel: "call",
          purpose: "service",
          source: "database",
          status: "active",
          proof: { text_version: "v3", url: "", ip: "", timestamp: new Date().toISOString() },
          createdAt: new Date().toISOString(),
        },
      ],
      optOuts: [],
      dndResult: { isDnd: false, source: "internal_db", reason: "Clear" },
      recentCallLogs: [
        { status: "Answered", createdAt: new Date() },
        { status: "Answered", createdAt: new Date() },
        { status: "Missed", createdAt: new Date() },
      ],
      leadPastCalls: [],
      overrideIstHour: 14,
    });
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.checks.spamRisk.answerRatePct, 66.7);
    assert.equal(allowed.checks.spamRisk.blockRatePct, 0);

    // Fails when consent missing
    const noConsent = ComplianceGateService.evaluate({
      contactId: "c1",
      contactName: "Aarav",
      phone: "+919876543210",
      channel: "call",
      purpose: "service",
      triggeredBy: "Click-to-Call",
      consents: [],
      optOuts: [],
      dndResult: { isDnd: false },
      recentCallLogs: [],
      leadPastCalls: [],
      overrideIstHour: 14,
    });
    assert.equal(noConsent.allowed, false);
    assert.match(noConsent.reason, /consent/i);

    // Fails when number is on DND
    const onDnd = ComplianceGateService.evaluate({
      contactId: "c1",
      contactName: "Aarav",
      phone: "+919876543210",
      channel: "call",
      purpose: "service",
      triggeredBy: "Click-to-Call",
      consents: allowed.checks.consent.passed
        ? [
            {
              id: "con-1",
              contactId: "c1",
              phone_e164: "+919876543210",
              channel: "call",
              purpose: "service",
              source: "database",
              status: "active",
              proof: { text_version: "v3", url: "", ip: "", timestamp: new Date().toISOString() },
              createdAt: new Date().toISOString(),
            },
          ]
        : [],
      optOuts: [],
      dndResult: { isDnd: true, source: "internal_db", reason: "Number is on DND" },
      recentCallLogs: [],
      leadPastCalls: [],
      overrideIstHour: 14,
    });
    assert.equal(onDnd.allowed, false);
    assert.match(onDnd.reason, /DND/i);

    // Fails when CallLog blockRatePct exceeds MAX_BLOCK_RATE_PCT
    const badMetrics = ComplianceGateService.evaluate({
      contactId: "c1",
      contactName: "Aarav",
      phone: "+919876543210",
      channel: "call",
      purpose: "service",
      triggeredBy: "Click-to-Call",
      consents: [
        {
          id: "con-1",
          contactId: "c1",
          phone_e164: "+919876543210",
          channel: "call",
          purpose: "service",
          source: "database",
          status: "active",
          proof: { text_version: "v3", url: "", ip: "", timestamp: new Date().toISOString() },
          createdAt: new Date().toISOString(),
        },
      ],
      optOuts: [],
      dndResult: { isDnd: false },
      recentCallLogs: [
        { status: "Blocked", autoAction: "Blocked", createdAt: new Date() },
        { status: "Blocked", autoAction: "Blocked", createdAt: new Date() },
        { status: "Answered", createdAt: new Date() },
      ],
      leadPastCalls: [],
      overrideIstHour: 14,
    });
    assert.equal(badMetrics.allowed, false);
    assert.equal(badMetrics.checks.spamRisk.passed, false);
    assert.ok(badMetrics.checks.spamRisk.blockRatePct > COMPLIANCE_THRESHOLDS.MAX_BLOCK_RATE_PCT);

    // Outside IST window (e.g. 22:00 IST) -> Deferred (allowed: false)
    const afterHours = ComplianceGateService.evaluate({
      contactId: "c1",
      contactName: "Aarav",
      phone: "+919876543210",
      channel: "call",
      purpose: "service",
      triggeredBy: "Click-to-Call",
      consents: [
        {
          id: "con-1",
          contactId: "c1",
          phone_e164: "+919876543210",
          channel: "call",
          purpose: "service",
          source: "database",
          status: "active",
          proof: { text_version: "v3", url: "", ip: "", timestamp: new Date().toISOString() },
          createdAt: new Date().toISOString(),
        },
      ],
      optOuts: [],
      dndResult: { isDnd: false },
      recentCallLogs: [],
      leadPastCalls: [],
      overrideIstHour: 22,
    });
    assert.equal(afterHours.allowed, false);
    assert.equal(afterHours.decision, "Deferred");
  });

  // 4. Phase 4: DND provider fails closed on missing args or DB/external error
  await runCheck("checkDndStatus fails closed when missing args or lookup fails", async () => {
    const missing = await checkDndStatus({ companyId: "", phoneE164: "+919876543210" });
    assert.equal(missing.isDnd, true);
    assert.equal(missing.lookupFailed, true);

    registerExternalDndProvider({
      name: "broken_ndnc",
      async checkNumber() {
        throw new Error("NDNC unreachable");
      },
    });
    try {
      // With DB offline, internal already fails closed cleanly
      const offline = await checkDndStatus({ companyId: "c1", phoneE164: "+919876543210" });
      assert.equal(offline.isDnd, true);
      assert.equal(offline.lookupFailed, true);
    } finally {
      registerExternalDndProvider(null);
    }
  });

  // 5. Phase 5: AI Voice fails with AiVoiceConfigError in production if unconfigured, dev_mock in dev
  await runCheck("AiVoiceQualificationEngine throws in production if unconfigured and labels mock in development", async () => {
    await withEnv(
      {
        NODE_ENV: "production",
        LLM_API_KEY: undefined,
        OPENAI_API_KEY: undefined,
        GEMINI_API_KEY: undefined,
        GROQ_API_KEY: undefined,
      },
      async () => {
        await assert.rejects(
          () =>
            AiVoiceQualificationEngine.generateQualificationTurn({
              personaId: "hindi-female",
              language: "Hindi",
              userMessage: "Looking for 3 BHK in Baner",
              history: [],
            }),
          AiVoiceConfigError
        );
      }
    );

    await withEnv(
      {
        NODE_ENV: "development",
        LLM_API_KEY: undefined,
        OPENAI_API_KEY: undefined,
        GEMINI_API_KEY: undefined,
        GROQ_API_KEY: undefined,
      },
      async () => {
        const res = await AiVoiceQualificationEngine.generateQualificationTurn({
          personaId: "hindi-female",
          language: "Hindi",
          userMessage: "Looking for 3 BHK in Baner for 1.5 Cr",
          history: [],
        });
        assert.equal(res.mock, true);
        assert.equal(res.provider, "dev_mock");
        assert.match(res.aiResponse, /^\[DEV MOCK\]/);
        assert.equal(res.entities.bhk, "3 BHK");
        assert.equal(res.entities.locality, "Baner");
      }
    );
  });

  // 6. Unauthenticated route checks for /api/telephony/token and /api/ai-voice/simulate
  await runCheck("GET /api/telephony/token and POST /api/ai-voice/simulate fail cleanly without session", async () => {
    const tokenRes = await voiceTokenGet();
    assert.ok(tokenRes.status === 401 || tokenRes.status === 503);

    const simRes = await simulatePost(
      new NextRequest("http://localhost:3000/api/ai-voice/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userMessage: "Hello" }),
      })
    );
    assert.equal(simRes.status, 401);
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
