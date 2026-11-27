# PROPPILOT FEATURE AUDIT MATRIX
## Comprehensive Mapping of Reference Specification vs Existing Codebase

Statuses: `EXISTING_COMPLETE` | `EXISTING_PARTIAL` | `MISSING` | `IN_PROGRESS` | `IMPLEMENTED` | `VERIFIED` | `BLOCKED`

---

### Phase 1: CRM Core

| Feature | Reference Spec / Mockup | Existing Files / Routes | Current Status | Notes & Gaps |
|---|---|---|---|---|
| **Lead Creation & Ingestion** | LM-1, Spec Sec 4.1 | `src/app/v1/leads/route.ts`, `src/lib/mock/store.ts` | `VERIFIED` | Normalizes to E.164, captures v3 consent, validates schema. |
| **Deduplication & Multi-touch** | LM-2, Spec Sec 4.1 | `store.addLead(...)`, `DuplicateWarningDialog` | `VERIFIED` | Merges duplicate inquiries into `lead.enquiries` array without data loss. |
| **Fuzzy Name Suggestions** | LM-2 | `store.findFuzzyNameMatches(...)`, `leads/page.tsx` | `VERIFIED` | Suggests potential matches instead of auto-merging different numbers. |
| **Lead Scoring (0-100)** | LM-4, Spec Sec 6.1 | `src/lib/services/lead-score-service.ts` | `VERIFIED` | Evaluates stage, budget fit, BHK fit, timeline, engagement, and source. |
| **9-Stage Lifecycle** | Spec Sec 4.1, W5 | `src/types/real-estate.ts`, `kanban-column.tsx` | `VERIFIED` | New, Contacted, Qualified, Site Visit Scheduled, Site Visit Done, Negotiation, Booked/Won, Nurture, Lost. |
| **Mandatory Lost Reason** | Spec Sec 4.1, W6 | `LostReasonModal.tsx`, `store.moveLeadStage` | `VERIFIED` | Enforces budget, location, bought_elsewhere, not_reachable, fake, other. |
| **Leads List (W4)** | Screen W4 | `src/app/(app)/c/[company]/dashboard/leads/page.tsx` | `VERIFIED` | Full table view, selection checkboxes, bulk assignment toolbar, SLA status. |
| **Pipeline Kanban (W5)** | Screen W5 | `leads/page.tsx`, `kanban-column.tsx` | `VERIFIED` | Drag & quick stage advance, total pipeline value calculation, collapsed states. |
| **Lead Detail (W6)** | Screen W6 | `src/app/(app)/c/[company]/dashboard/leads/[id]/page.tsx` | `VERIFIED` | 60/40 two-column layout, requirement card, consent proof, PI-2 matches, activity planning, chatter. |
| **Unified Timeline (LM-6)** | LM-6, Spec Sec 4.1 | `src/app/v1/leads/[id]/timeline/route.ts`, `store.getLeadTimeline` | `VERIFIED` | Reverse-chronological aggregation of enquiries, activities, chatter, visits. |

---

### Phase 2: Property Inventory & Matching

| Feature | Reference Spec / Mockup | Existing Files / Routes | Current Status | Notes & Gaps |
|---|---|---|---|---|
| **Property Catalog (W7)** | Screen W7, Spec Sec 6.2 | `c/[company]/dashboard/properties/page.tsx` | `VERIFIED` | Full unit specs (carpet sqft, tower, floor, facing, furnishing, RERA ID, price/sqft). |
| **PI-2 Matching Engine** | PI-2, Spec Sec 6.2 | `src/lib/services/property-matching.ts`, `v1/leads/[id]/matches`, `v1/properties/[id]/matches` | `VERIFIED` | Forward and reverse matching evaluating Locality (35%), BHK (30%), Budget ±15% (25%), Readiness (10%). |
| **Matched Buyers Drawer** | Screen W7, Spec Sec 6.2 | `properties/page.tsx` | `VERIFIED` | Slide-over drawer with 1-click WhatsApp brochure sharing, direct calling, and visit booking. |
| **Property Brochure Sharing** | Spec Sec 6.2 | `LeadDetailPage.tsx`, `properties/page.tsx` | `VERIFIED` | PDF brochure sharing triggers WhatsApp clipboard/web simulation. |

---

### Phase 3: Site Visits, Deals & Commission

| Feature | Reference Spec / Mockup | Existing Files / Routes | Current Status | Notes & Gaps |
|---|---|---|---|---|
| **Site Visit Scheduling (W11)** | Screen W11, Spec Sec 6.3 | `dashboard/site-visits/page.tsx`, `src/app/v1/site-visits/route.ts` | `VERIFIED` | Calendar & list views, agent assignment, conflict detection, auto-advancing lead. |
| **Visit Feedback & Check-in** | Spec Sec 6.3 | `site-visits/page.tsx`, `store.updateSiteVisit` | `VERIFIED` | GPS check-in verification, reaction logging, and auto-scheduling next-morning task. |
| **Deals Pipeline** | Spec Sec 6.4 | `store.deals`, `dashboard/commissions/page.tsx`, `v1/deals` | `VERIFIED` | Auto-deal creation upon Booked/Won stage transition. |
| **Commission Ledger (W10)** | Screen W10, Spec Sec 6.4 | `dashboard/commissions/page.tsx` | `VERIFIED` | 2.0% brokerage calculation, agent splits, overdue payment reminders, GST CSV export. |

---

### Phase 4: Team, Users, Roles & Permissions (Section 3 & Page 6 Specification)

| Feature | Reference Spec / Mockup | Existing Files / Routes | Current Status | Notes & Gaps |
|---|---|---|---|---|
| **Canonical Role Matrix** | Spec Sec 3, Page 6 | `src/lib/auth/rbac.ts`, `src/types/real-estate.ts` | `VERIFIED` | 6 canonical roles (ADMIN, SALES_MANAGER, SALES_AGENT, TELECALLER, MARKETING, CHANNEL_PARTNER) across 14 modules. |
| **API Phone Number Masking** | Spec Sec 3, Page 6 Rule 2 | `src/app/v1/leads/route.ts`, `src/lib/auth/rbac.ts` | `VERIFIED` | Full phones strictly blocked at API layer (`+91 98XXX XX210`) for Marketing & Channel Partner roles. |
| **Owner Lead Export Challenge** | Spec Sec 3, Page 6 Rule 1 | `src/app/v1/leads/route.ts`, `leads/page.tsx` | `VERIFIED` | Owner only, gated by step-up 6-digit OTP challenge (`123456`), exporting compliance-watermarked CSV. |
| **Automated Queue Reassignment** | Spec Sec 3, Page 6 Rule 4 | `src/lib/mock/store.ts`, `team-reports/page.tsx` | `VERIFIED` | `store.deactivateUser`: Departed/deactivated agent leads immediately reassign to "Unassigned (Team Lead)". |
| **Dynamic Navigation Scoping** | Spec Sec 3, Page 6 | `src/app/(app)/c/[company]/dashboard/_navigation/app-sidebar.tsx` | `VERIFIED` | Sidebar items filtered by `canAccessSidebarModule(role, moduleId)` with zero flash of forbidden modules. |
| **User & Team Management** | Spec Sec 9, W18 | `dashboard/team-reports/page.tsx`, `use-active-agent.ts` | `VERIFIED` | Conversion funnel analytics, agent profiles, live lead reassignment modal, consultant deactivation modal. |
| **Agent Performance Scorecard** | Spec Sec 5.2, W18 | `store.getAgentScorecards()`, `team-reports/page.tsx` | `VERIFIED` | Open tasks, overdue tasks, on-time response rate, closed deals, revenue generated. |

---

### Phase 5: Communication Infrastructure

| Feature | Reference Spec / Mockup | Existing Files / Routes | Current Status | Notes & Gaps |
|---|---|---|---|---|
| **WhatsApp Inbox & Automation (W8)** | Screen W8, Spec Sec 8.1 | `dashboard/whatsapp/page.tsx` | `VERIFIED` | Multi-chat workspace, message templates, brochure sharing, DPDP opt-out compliance gate check. |
| **Click-to-Call Dialer (W9)** | Screen W9, Spec Sec 8.2 | `dashboard/calls/page.tsx`, `calls/route.ts` | `VERIFIED` | Virtual PBX dialer, call recording simulation, duration timer, TRAI gate check on every call. |
| **Outbound Gateway Integration** | Spec Sec 8.2 | `src/app/v1/ai-calls/route.ts` | `VERIFIED` | Intercepts all calls with Compliance Gatekeeper before dispatch. |

---

### Phase 6: AI Voice Agent

| Feature | Reference Spec / Mockup | Existing Files / Routes | Current Status | Notes & Gaps |
|---|---|---|---|---|
| **AI Call Dispatch & Gate** | Spec Sec 7.1, 7.2 | `src/app/v1/ai-calls/route.ts` | `VERIFIED` | Evaluates consent, opt-out, 09:00-21:00 window, frequency cap (2/day, 6/week). |
| **AI Voice Studio (Screen W15)** | Screen W15, Spec Sec 7.3 | `dashboard/ai-voice/page.tsx` | `VERIFIED` | Complete studio with 8 Indian languages, latency tuning, prompt editor, live qualification tester. |
| **8 Indian Languages Config** | Spec Sec 7.1 | `dashboard/ai-voice/page.tsx`, `compliance.ts` | `VERIFIED` | Hindi, English, Hinglish, Marathi, Tamil, Telugu, Kannada, Gujarati, Bengali personas. |

---

### Phase 7: Marketing Campaigns & Automation

| Feature | Reference Spec / Mockup | Existing Files / Routes | Current Status | Notes & Gaps |
|---|---|---|---|---|
| **Campaign Builder (W14)** | Screen W14, Spec Sec 8.3 | `dashboard/marketing/page.tsx`, `campaign/` | `VERIFIED` | Meta Ads, 99acres integration, budget, audience selection, CPL tracking. |
| **Visual Automation Engine** | Spec Sec 8.4 | `api/tasks/automation/route.ts`, `store.evaluateAutomationRules` | `VERIFIED` | Auto-triggers 15m initial call task, 24h site visit feedback, 7d stale buyer revival. |

---

### Phase 8: Compliance Center

| Feature | Reference Spec / Mockup | Existing Files / Routes | Current Status | Notes & Gaps |
|---|---|---|---|---|
| **Screen W21 Compliance Center** | Screen W21, Spec Sec 7.2 | `dashboard/compliance/page.tsx` | `VERIFIED` | 5 KPI metrics, numbers & routing cards, TRAI/DPDP rules, real-time simulator, audit trail. |
| **TRAI TCCCPR Gate Service** | Spec Sec 7.2 | `src/lib/services/compliance-gate.ts` | `VERIFIED` | 09:00-21:00 IST window, consent v3, opt-outs, frequency caps, cool-off period. |
| **Compliance Audit Trail** | Spec Sec 7.2 | `src/app/v1/compliance/audit/route.ts` | `VERIFIED` | Immutable audit log of all gatekeeper decisions (Allowed, Blocked, Deferred). |
| **Opt-Out & Revocation Engine** | Spec Sec 7.2 | `src/app/v1/opt-outs/route.ts`, `store.recordOptOut` | `VERIFIED` | Instant revocation of matching channel consents upon opt-out. |
