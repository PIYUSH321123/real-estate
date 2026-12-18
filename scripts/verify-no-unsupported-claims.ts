import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const BANNED_CLAIMS: Array<{ file: string; needle: string }> = [
  { file: "src/app/(crm)/site-visits/page.tsx", needle: "reduces no-shows by 45%" },
  { file: "src/app/(crm)/site-visits/page.tsx", needle: "eliminates double-booking" },
  { file: "src/app/(crm)/site-visits/page.tsx", needle: "150m of property geo-fence" },
  { file: "src/app/(crm)/site-visits/page.tsx", needle: "Travel Time Saved" },
  { file: "src/app/(crm)/site-visits/page.tsx", needle: "Driving Circuit" },
  { file: "src/app/(crm)/site-visits/page.tsx", needle: "todayVisits.length - 1) * 12" },
  { file: "src/app/(crm)/site-visits/page.tsx", needle: "todayVisits.length * 4.5" },
  { file: "src/app/(crm)/calls/page.tsx", needle: "Sentiment: Positive (88%)" },
];

for (const item of BANNED_CLAIMS) {
  const full = path.resolve(item.file);
  const content = fs.readFileSync(full, "utf8");
  assert.equal(
    content.includes(item.needle),
    false,
    `Expected ${item.file} NOT to contain unsupported claim "${item.needle}"`
  );
  console.log(`PASS | Removed "${item.needle}" from ${item.file}`);
}

console.log(`\nSummary: ${BANNED_CLAIMS.length} passed, 0 failed`);
