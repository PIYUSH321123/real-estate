import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  signConsentRequestToken,
  verifyConsentRequestToken,
} from "../src/lib/consent-token";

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
  await runCheck("Bug 2: Signed consent request token verifies and rejects tampered payload", async () => {
    const prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "test-secret-key-at-least-32-chars-long!!";
    try {
      const token = await signConsentRequestToken({
        companyId: "comp-1",
        leadId: "lead-1",
        phoneE164: "+919876543210",
        formId: "lead-consent-v3",
      });
      const verified = await verifyConsentRequestToken(token);
      assert.ok(verified);
      assert.equal(verified.companyId, "comp-1");
      assert.equal(verified.leadId, "lead-1");
      assert.equal(verified.phoneE164, "+919876543210");
      assert.equal(verified.formId, "lead-consent-v3");

      const tampered = token.slice(0, -4) + "xxxx";
      assert.equal(await verifyConsentRequestToken(tampered), null);
    } finally {
      if (prevSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevSecret;
    }
  });

  await runCheck("Bug 2: No fabricated consent proof IP or Facebook Ad default remains in Add Lead / Lead Detail", () => {
    const leadDetailPath = path.resolve("src/app/(crm)/leads/[id]/page.tsx");
    const leadsPagePath = path.resolve("src/app/(crm)/leads/page.tsx");
    const dashPagePath = path.resolve("src/app/(crm)/dashboard/page.tsx");

    const leadDetail = fs.readFileSync(leadDetailPath, "utf8");
    const leadsPage = fs.readFileSync(leadsPagePath, "utf8");
    const dashPage = fs.readFileSync(dashPagePath, "utf8");

    assert.equal(leadDetail.includes("103.212.144.12"), false);
    assert.ok(leadDetail.includes("No consent captured. Request consent before calling"));
    assert.ok(leadDetail.includes("Send consent request"));
    assert.equal(leadsPage.includes('useState<LeadSource>("Facebook Ad")'), false);
    assert.equal(dashPage.includes('useState<LeadSource>("Facebook Ad")'), false);
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
