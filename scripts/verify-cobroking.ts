import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildSafeCoBrokingDto,
  COBROKING_REQUEST_STATUSES,
  CoBrokingRequestStatusSchema,
  isCompanyPartyToCoBrokingRequest,
  isListingVisibleToCaller,
  validateCommissionSplitPair,
} from "../src/lib/services/co-broking";

function run() {
  console.log("Running Co-broking Network isolation & security tests...");

  // 1. Visibility rule: NULL or TENANT visibility MUST NOT appear to other companies
  const now = new Date("2026-12-18T12:00:00Z");
  assert.equal(
    isListingVisibleToCaller({
      listingCompanyId: "comp_A",
      callerCompanyId: "comp_B",
      visibility: null,
      now,
    }),
    false,
    "visibility NULL must behave as TENANT and remain hidden from comp_B"
  );
  assert.equal(
    isListingVisibleToCaller({
      listingCompanyId: "comp_A",
      callerCompanyId: "comp_B",
      visibility: "TENANT",
      now,
    }),
    false
  );
  assert.equal(
    isListingVisibleToCaller({
      listingCompanyId: "comp_A",
      callerCompanyId: "comp_A",
      visibility: null,
      now,
    }),
    true,
    "Owning company always sees its own listing even when visibility is NULL"
  );
  assert.equal(
    isListingVisibleToCaller({
      listingCompanyId: "comp_A",
      callerCompanyId: "comp_B",
      visibility: "NETWORK",
      validUntil: new Date("2026-12-17T00:00:00Z"),
      now,
    }),
    false,
    "Expired NETWORK listing must not be shown cross-tenant"
  );
  assert.equal(
    isListingVisibleToCaller({
      listingCompanyId: "comp_A",
      callerCompanyId: "comp_B",
      visibility: "NETWORK",
      validUntil: new Date("2026-12-31T00:00:00Z"),
      now,
    }),
    true
  );

  // 2. Commission split validation must sum to 100
  assert.equal(validateCommissionSplitPair(50, 50).valid, true);
  assert.equal(validateCommissionSplitPair(62.5, 37.5).valid, true);
  assert.equal(validateCommissionSplitPair(60, 50).valid, false);
  assert.equal(validateCommissionSplitPair(0, 100).valid, false);

  // 3. CoBrokingRequest access check: third-party company is denied
  assert.equal(
    isCompanyPartyToCoBrokingRequest({
      callerCompanyId: "comp_C",
      requesterCompanyId: "comp_B",
      ownerCompanyId: "comp_A",
    }),
    false
  );
  assert.equal(
    isCompanyPartyToCoBrokingRequest({
      callerCompanyId: "comp_B",
      requesterCompanyId: "comp_B",
      ownerCompanyId: "comp_A",
    }),
    true
  );

  // 4. Request statuses zod enum check (Pending / Accepted / Declined / Withdrawn)
  for (const s of COBROKING_REQUEST_STATUSES) {
    assert.equal(CoBrokingRequestStatusSchema.safeParse(s).success, true);
  }
  assert.equal(CoBrokingRequestStatusSchema.safeParse("Approved").success, false);

  // 5. Verified flag & DTO whitelist: verified true ONLY when reraId AND verifiedAt set; no companyId/owner PII leaked
  const unverifiedDto = buildSafeCoBrokingDto({
    row: {
      id: "list_1",
      companyId: "comp_A",
      title: "Skyline 3BHK",
      locality: "Baner",
      sharedByAgent: "Rohan Sharma",
      type: "3 BHK",
      priceDisplay: "₹1.25 Cr",
      askingPriceRupees: 12500000,
      commissionSplit: "50/50",
      ownerSplitPct: 50,
      partnerSplitPct: 50,
      visibility: "NETWORK",
      validUntil: null,
      status: "Available",
      agreementStatus: "Draft",
      agreementUpdatedById: "user_1",
      agreementUpdatedAt: now,
      agreementHistory: [],
      createdAt: now,
      company: {
        name: "Alpha Realty",
        reraId: "A52100012345",
        verifiedAt: null,
      },
    },
    callerCompanyId: "comp_B",
  });
  assert.equal(unverifiedDto.partnerReraVerified, false);
  assert.equal(unverifiedDto.ownerContactHidden, true);
  assert.equal(unverifiedDto.sharedByAgent, "Rohan");
  assert.equal("companyId" in unverifiedDto, false);

  // 6. Platform-only partner verification guard: verify /api/companies PATCH enforces requireSuperAdmin()
  const companiesRouteSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/companies/route.ts"),
    "utf8"
  );
  const patchIdx = companiesRouteSrc.indexOf("export async function PATCH");
  assert.ok(patchIdx > -1, "PATCH /api/companies handler must exist");
  const patchBody = companiesRouteSrc.slice(patchIdx);
  assert.ok(
    patchBody.includes("await requireSuperAdmin()"),
    "PATCH /api/companies must require platform-level SUPER_ADMIN (blocking tenant admins)"
  );

  // Verify tenant settings route never touches verifiedAt or verifiedById
  const settingsRouteSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/settings/route.ts"),
    "utf8"
  );
  assert.equal(settingsRouteSrc.includes("verifiedAt"), false);
  assert.equal(settingsRouteSrc.includes("verifiedById"), false);

  console.log("All Co-broking Network tests passed!");
}

run();
