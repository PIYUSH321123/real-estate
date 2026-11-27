# PROPPILOT IMPLEMENTATION MASTER CONTROLLER
## Existing CRM | Incremental Full-Stack Development | Phase-Based Execution

### 1. Project Objective & Vision
Evolve the existing Next.js Real Estate CRM (GharSetu / PropPilot prototype) into the production-ready **PropPilot Real Estate CRM + Marketing + AI Calling platform** according to the reference specifications:
- **Reference Spec 1**: `PropPilot — Screen Mockups.pdf` (Visual layouts, interactions, workflows, responsive states)
- **Reference Spec 2**: `PropPilot — Real Estate CRM + Marketing + AI Calling description.pdf` (Functional requirements, business logic, TRAI/DPDP compliance, AI voice calling, WhatsApp marketing, multi-touch enquiry deduplication)

Target milestone requested: **Implement through Phase 8 (Compliance Center & TRAI/DPDP Audit Gate)** while rigorously preserving existing working code, models, routes, and design system.

---

### 2. Core Architecture & Tech Stack
- **Framework**: Next.js 16.2.9 (App Router, Turbopack, React 19)
- **Language**: TypeScript 5+ (Strict Mode)
- **Styling**: Tailwind CSS + Radix UI + Lucide React + Sonner Toasts
- **Database / ORM**: PostgreSQL + Prisma ORM (with in-memory & localStorage hydrated mock store `gharsetuStore` supporting offline/standalone modes and server-rendered API endpoints)
- **API Conventions**:
  - `/v1/*` REST endpoints with Zod schema validation
  - Backward-compatible `/api/*` existing routes preserved
  - E.164 standard phone format (`+91XXXXXXXXXX`)
  - Financial amounts stored in integer paise (₹1 = 100 paise; e.g. ₹1.2 Cr = 120,000,000 paise)
  - Timestamps stored in UTC (ISO 8601) and formatted in IST (`UTC+05:30`) for display

---

### 3. Non-Negotiable Safety & Preservation Principles
1. **Never Rebuild from Scratch**: Preserve all existing working routes (`dashboard`, `leads`, `properties`, `site-visits`, `calls`, `whatsapp`, `compliance`, etc.).
2. **Extend Rather Than Overwrite**: When new fields or methods are added, maintain optionality or defaults so existing consumers never break.
3. **Dual Data Layer Compatibility**: Maintain parity between Prisma models and the reactive external store (`GharsetuStore`), ensuring local demo reliability and database persistence.
4. **Backend Enforcement**: Never rely solely on frontend hiding for permissions, compliance checks, or stage transitions.

---

### 4. Phase-Based Roadmap (Phases 0 through 8)

| Phase | Module Name | Scope & Key Deliverables | Status |
|---|---|---|---|
| **Phase 0** | Architecture Discovery & Tracker | Complete codebase inspection, dependency audit, tracking files creation | **VERIFIED** |
| **Phase 1** | CRM Core | Leads list (W4), Pipeline Kanban (W5), Lead detail (W6), 9 PropPilot stages, dedupe, scoring | **IMPLEMENTED** |
| **Phase 2** | Property Inventory & Matching | Property CRUD, catalog (W7), PI-2 matching algorithm, unit specifications | **IN_PROGRESS** |
| **Phase 3** | Site Visits, Deals & Commission | Visit scheduling/check-in (W11), Deals pipeline, token amount, commission ledger | **PENDING** |
| **Phase 4** | Team, Users, Roles & Permissions | User management, RBAC (Admin, Manager, Agent, Telecaller), ownership rules | **PENDING** |
| **Phase 5** | Communication Infrastructure | WhatsApp inbox/templates (W8), click-to-call dialer (W9), telephony adapters | **PENDING** |
| **Phase 6** | AI Voice Agent & Scripts | AI Agent builder (W15), qualification scripts, 8 languages, TTS/STT orchestration | **PENDING** |
| **Phase 7** | Marketing Campaigns & Automation | Campaign builder (W14), audience segmentation, visual automation execution engine | **PENDING** |
| **Phase 8** | Compliance Center & Audit Gate | TRAI TCCCPR 2018 gate, DPDP Act, Screen W21, consent v3, opt-outs, 09:00-21:00 window | **IMPLEMENTED** |

---

### 5. Execution Protocol
Every phase requires:
1. Requirements & mockup cross-referencing.
2. Gap analysis against current code.
3. Additive implementation (Zero destructive changes).
4. Type checking (`npx tsc --noEmit`) and build verification (`npm run build`).
5. Progress logging in `docs/PropPilot/PROPPILOT_PROGRESS.md`.
