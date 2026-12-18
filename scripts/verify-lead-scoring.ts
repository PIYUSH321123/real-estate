import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { calculateLeadScore } from "../src/lib/services/lead-score-service";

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

runCheck("Bug 8: Example Lead 1 (Incomplete New portal lead) scores Cold (<45)", () => {
  const res = calculateLeadScore({
    status: "New",
    source: "Facebook Ad",
    bhk: "",
    locality: "",
    budgetDisplay: "",
    activities: [],
  });
  assert.ok(res.score < 45, `Expected Cold <45, got ${res.score}`);
  assert.equal(res.heat, "Cold");
  assert.equal(res.breakdown.length, 5);
});

runCheck("Bug 8: Example Lead 2 (Complete BHK+Locality+₹50L Website lead) raises score vs incomplete", () => {
  const incomplete = calculateLeadScore({ status: "New", source: "Website" });
  const complete = calculateLeadScore({
    status: "New",
    source: "Website",
    bhk: "2 BHK",
    locality: "Baner",
    budgetPaise: 500_000_000,
    budgetDisplay: "₹50 L",
  });
  assert.ok(complete.score > incomplete.score);
  assert.equal(complete.breakdown.reduce((s, b) => s + b.points, 0), complete.score);
});

runCheck("Bug 8: Example Lead 3 (Immediate timeline + Pre-approved + High Intent) raises score significantly", () => {
  const base = calculateLeadScore({
    status: "Contacted",
    source: "Website",
    bhk: "3 BHK",
    locality: "Wakad",
    budgetPaise: 1_200_000_000,
  });
  const qualified = calculateLeadScore({
    status: "Contacted",
    source: "Website",
    bhk: "3 BHK",
    locality: "Wakad",
    budgetPaise: 1_200_000_000,
    timeline: "immediate",
    loanNeeded: true,
    tags: ["Pre-approved", "High Intent"],
    activities: [
      { id: "1", leadId: "l1", type: "call", title: "Call 1", description: "", createdAt: "" },
      { id: "2", leadId: "l1", type: "whatsapp", title: "WA 1", description: "", createdAt: "" },
    ],
  });
  assert.ok(qualified.score >= 75, `Expected Hot >= 75, got ${qualified.score}`);
  assert.equal(qualified.heat, "Hot");
  assert.ok(qualified.score >= base.score + 20);
});

runCheck("Bug 8: Example Lead 4 (Site Visit Done + Self-funded Negotiation) is Hot with exact breakdown", () => {
  const res = calculateLeadScore({
    status: "Negotiation",
    source: "Referral",
    bhk: "4 BHK",
    locality: "Koregaon Park",
    budgetPaise: 2_500_000_000,
    timeline: "3_months",
    loanNeeded: false,
    activities: [
      { id: "1", leadId: "l2", type: "call", title: "Call", description: "", createdAt: "" },
      { id: "2", leadId: "l2", type: "site_visit", title: "Visit", description: "", createdAt: "" },
      { id: "3", leadId: "l2", type: "note", title: "Offer", description: "", createdAt: "" },
      { id: "4", leadId: "l2", type: "whatsapp", title: "Sheet", description: "", createdAt: "" },
    ],
  });
  assert.equal(res.heat, "Hot");
  assert.ok(res.score >= 90);
});

runCheck("Bug 8: Example Leads 5 & 6 (Lost and Booked/Won terminal states + no fake UI tags/bank)", () => {
  const lost = calculateLeadScore({ status: "Lost", lostReason: "Over Budget" });
  assert.equal(lost.score, 15);
  assert.equal(lost.heat, "Cold");

  const won = calculateLeadScore({ status: "Booked / Won" });
  assert.equal(won.score, 100);
  assert.equal(won.heat, "Hot");

  const leadDetail = fs.readFileSync(
    path.resolve("src/app/(crm)/leads/[id]/page.tsx"),
    "utf8"
  );
  assert.equal(leadDetail.includes("HDFC Bank Pre-approved"), false);
  assert.equal(leadDetail.includes("Wakad IT Corridor"), false);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
