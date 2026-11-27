# PROPPILOT TECHNICAL & ARCHITECTURAL DECISIONS

### Decision 1: Safe Dual-Layer Data Storage (Prisma + Reactive Mock Store)
- **Context**: The existing CRM was built with Prisma PostgreSQL schemas, but also includes a robust, client-hydrated reactive store (`GharsetuStore` in `src/lib/mock/store.ts` using `useSyncExternalStore`).
- **Decision**: Preserve both layers seamlessly. All new features (e.g. Compliance Gate, PI-2 Matching, Enquiries array, Lost reasons) are implemented in the TypeScript domain types and `GharsetuStore`, while API routes in `/v1/*` provide standard REST contracts ready for direct Prisma query delegation.
- **Benefits**: Zero downtime during development; completely offline/demo capable without database server crashes; 100% type-safe.

### Decision 2: E.164 Phone Normalization Standard
- **Context**: Indian phone numbers arrive in multiple formats: `+919890145210`, `9890145210`, `09890145210`, `91 98901 45210`.
- **Decision**: All incoming phone numbers are normalized using `toE164(raw)` to `+91XXXXXXXXXX`. Deduplication matches on both normalized 10-digit phone and E.164 string to ensure zero duplicate contact creation across all lead sources.

### Decision 3: Integer Paise Convention for Financials
- **Context**: Real estate transactions in India span from Lakhs (₹45 L) to Crores (₹15 Cr). Floating-point math introduces rounding errors.
- **Decision**: All financial figures are stored in integer paise (`₹1 = 100 paise`). For display, helper formatters convert to standard Indian Crore/Lakh notations (`₹1.2 Cr`, `₹85 L`).

### Decision 4: Non-Destructive Multi-Touch Deduplication (`lead.enquiry_added`)
- **Context**: When an existing lead submits a second inquiry (e.g. from 99acres after an initial Facebook Ad), standard CRMs either reject the inquiry or create a fragmented duplicate lead.
- **Decision**: The system intercepts matching phone/email within the tenant, appends a new `Enquiry` object to `existingLead.enquiries`, recalculates the lead score (+12 multi-touch engagement boost), logs an activity, and returns `{ isDuplicate: true, status: "merged" }`.

### Decision 5: Mandatory Lost Reason Validation
- **Context**: Unqualified leads marked as "Lost" without tracking reason leads to pipeline blindness.
- **Decision**: Moving to `Lost` stage strictly requires a `lost_reason` chosen from canonical codes (`budget`, `location`, `bought_elsewhere`, `not_reachable`, `fake`, `other`). The API rejects requests without a reason.

### Decision 6: Automated 09:00 - 21:00 IST Compliance Gatekeeping
- **Context**: TRAI TCCCPR regulations impose severe penalties for calls outside 09:00 - 21:00 IST or calls made without verifiable consent.
- **Decision**: All outbound AI calls through `POST /v1/ai-calls` are pre-screened by `ComplianceGateService`. Calls outside the window receive a `422 Unprocessable Entity` with decision `Deferred`, scheduling the call for 09:00 AM the next day. Calls without active v3 consent or to numbers on the opt-out list are blocked with `403 Forbidden`.
