import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getAllCrmNavItems } from "../src/config/crm-nav";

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

runCheck("Bug 10: Shared CRM nav config includes Dashboard, Settings, and Agent Mobile App", () => {
  const urls = new Set(getAllCrmNavItems().map((item) => item.url));
  assert.equal(urls.has("/dashboard"), true);
  assert.equal(urls.has("/settings"), true);
  assert.equal(urls.has("/mobile-agent"), true);
  assert.equal(urls.has("/leads"), true);
});

runCheck("Bug 10: All authenticated CRM routes share the single (crm)/layout.tsx and AppSidebar", () => {
  const crmDir = path.resolve("src/app/(crm)");
  const layoutFiles: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.startsWith("layout.")) layoutFiles.push(full);
    }
  };
  walk(crmDir);
  assert.equal(layoutFiles.length, 1, "Expected exactly one shared layout.tsx under src/app/(crm)");

  const mobilePage = fs.readFileSync(path.join(crmDir, "mobile-agent/page.tsx"), "utf8");
  assert.ok(mobilePage.includes('href="/dashboard"'));
  assert.ok(mobilePage.includes('href="/settings"'));
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
