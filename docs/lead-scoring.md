# Lead Qualification Scoring Model (`calculateLeadScore`)

The CRM computes a deterministic 0–100 qualification score and heat tier (`Hot`, `Warm`, `Cold`) in `src/lib/services/lead-score-service.ts`. Every point is explained via the `breakdown` array rendered on the Lead Detail workspace.

## Heat Thresholds
- **Hot:** `>= 75`
- **Warm:** `45 – 74`
- **Cold:** `< 45`

## Terminal & Pool Overrides
- **Booked / Won (or Won / Booking):** `100` (`Hot`)
- **Nurture:** `30` (`Cold`)
- **Lost:** `15` (`Cold`)

## Scoring Rubric (Active Leads, Clamped 10–98)

| Dimension | Max Pts | Rules |
|---|---:|---|
| 1. Pipeline Stage | 35 | `New` = 10, `Contacted` = 16, `Qualified` = 22, `Site Visit Scheduled` = 28, `Site Visit Done` = 32, `Negotiation` = 35 |
| 2. Completeness & Budget | 25 | Budget ≥ ₹1 Cr (+15), ₹40 L–₹99 L (+10), any other budget (+6); BHK set (+5); Locality set (+5) |
| 3. Timeline & Financing Readiness | 20 | Timeline `immediate` (+12), `3_months` (+8), `6_months` (+4); Self-funded or Loan Pre-approved tag/note (+8), Home loan required (+5) |
| 4. Source & Intent Tags | 10 | `Referral` / `Walk-in` (+6), `Website` / `WhatsApp` (+5), other source (+3); `"High Intent"` / `"Hot"` / `"Ready Buyer"` tag (+4) — capped at 10 |
| 5. Multi-touch Engagement | 10 | 4+ activities/enquiries (+10), 2–3 (+6), 1 (+3) |
