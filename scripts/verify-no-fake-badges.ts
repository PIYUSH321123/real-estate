import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const BANNED_STRINGS: Array<{ file: string; needle: string }> = [
  { file: "src/app/(crm)/leads/[id]/page.tsx", needle: "MahaRERA Verified Contact" },
  { file: "src/app/(crm)/leads/[id]/page.tsx", needle: "Verified Property Matches" },
  { file: "src/app/(crm)/ai-voice/page.tsx", needle: "TRAI 140-Series Verified Service Route" },
  { file: "src/app/(crm)/site-visits/page.tsx", needle: "GPS verified on-site" },
  { file: "src/app/(crm)/site-visits/page.tsx", needle: "GPS Location Verified" },
  { file: "src/app/(crm)/properties/page.tsx", needle: 'property.reraNumber || "Verified"' },
  { file: "src/app/(crm)/whatsapp/page.tsx", needle: "Verified Inventory Unit" },
  { file: "src/components/landing/PropertyCard.tsx", needle: 'property.reraNumber || "Verified"' },
  { file: "src/app/(public)/home/page.tsx", needle: 'detailModalProperty.reraNumber || "Verified"' },
  { file: "src/app/(crm)/marketing/ai-ad-studio/create/page.tsx", needle: "<span>Verified Partner</span>" },
];

for (const item of BANNED_STRINGS) {
  const full = path.resolve(item.file);
  const content = fs.readFileSync(full, "utf8");
  assert.equal(
    content.includes(item.needle),
    false,
    `Expected ${item.file} NOT to contain unverified label "${item.needle}"`
  );
  console.log(`PASS | Removed "${item.needle}" from ${item.file}`);
}

console.log(`\nSummary: ${BANNED_STRINGS.length} passed, 0 failed`);
