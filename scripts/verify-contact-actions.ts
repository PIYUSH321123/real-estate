import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildCallIntent,
  buildWhatsAppIntent,
  isMobileUserAgent,
} from "../src/lib/utils/contact-actions";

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

runCheck("Bug 9: Desktop Call routes to in-app dialer instead of bare tel: protocol popup", () => {
  assert.equal(
    isMobileUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0"),
    false
  );
  assert.equal(
    isMobileUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36"),
    true
  );

  const desktop = buildCallIntent({
    phone: "9876543210",
    leadId: "lead-1",
    isMobile: false,
  });
  assert.equal(desktop.mode, "in_app_dialer");
  assert.equal(desktop.dialerPath, "/calls?phone=%2B919876543210&leadId=lead-1");

  const mobile = buildCallIntent({
    phone: "9876543210",
    leadId: "lead-1",
    isMobile: true,
  });
  assert.equal(mobile.mode, "tel");
  assert.equal(mobile.href, "tel:+919876543210");
});

runCheck("Bug 9: WhatsApp uses E.164 wa.me link or in-app hub (never whatsapp://)", () => {
  const waWeb = buildWhatsAppIntent({
    phone: "9876543210",
    leadId: "lead-2",
  });
  assert.equal(waWeb.mode, "wa_me");
  assert.equal(waWeb.url, "https://wa.me/919876543210");

  const waHub = buildWhatsAppIntent({
    phone: "+91 98••••3210",
    leadId: "lead-2",
  });
  assert.equal(waHub.mode, "in_app_hub");
  assert.equal(waHub.hubPath, "/whatsapp?leadId=lead-2");
});

runCheck("Bug 9: CRM pages have zero raw tel: links triggering desktop browser popups", () => {
  const files = [
    "src/app/(crm)/leads/page.tsx",
    "src/app/(crm)/leads/[id]/page.tsx",
    "src/app/(crm)/dashboard/page.tsx",
    "src/app/(crm)/follow-ups/page.tsx",
    "src/app/(crm)/activity-management/page.tsx",
    "src/app/(crm)/mobile-agent/page.tsx",
    "src/app/(crm)/whatsapp/page.tsx",
    "src/components/dashboard/lead-side-panel.tsx",
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.resolve(rel), "utf8");
    assert.equal(content.includes("tel:${"), false, `Unexpected raw tel: template in ${rel}`);
  }
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
