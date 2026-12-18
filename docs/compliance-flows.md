# Compliance, Consent & TRAI Outreach Flows (Audit Reference)

This document describes the **actual implemented behaviour** across consent capture, DND verification, calling-window gates, outbound outreach, and audit logging in this codebase so your legal counsel and compliance officer can review it against DPDP Act 2023 and TRAI TCCCPR rules.

---

## 1. Consent Capture & Proof Provenance

| Entry Path | Consent Created? | Stored Proof Fields | Status Before Proof |
| :--- | :--- | :--- | :--- |
| Public Website Inquiry (`POST /api/public/inquiry`) | **No automatic outreach consent** (creates lead + `LeadActivity` `INQUIRY` only) | — | `Missing` (`No consent captured`) |
| Buyer Self-Service Consent Link (`POST /api/leads/[id]/consent-request` -> `/consent/[token]` -> `POST /api/public/consent`) | **Yes** (`Consent` row) | Signed HMAC token verified, exact consent `source` (`"consent_link"`), channels (`call`, `whatsapp`, `ai_voice`, `sms`), `purpose`, `consentTextVersion`, `ipAddress` (trusted proxy IP), `capturedAt` | `Missing` until buyer accepts via link |
| Explicit CRM API Consent Recording (`POST /v1/consents`) | **Yes** (`Consent` row, RBAC guarded) | Authenticated `companyId`, lead/contact ref, channels, `purpose`, `evidenceRef`, `consentTextVersion`, `ipAddress`, `capturedAt`, `expiresAt` | `Missing` until recorded |
| Manual / Portal Lead Import (`POST /api/leads`, `POST /api/webhooks/portals`, CSV import) | **No** | — | `Missing` (UI displays *"No consent captured. Request consent before calling"* with a button to generate a consent link) |

**Single Source of Truth (`src/lib/services/consent-status.ts`):**
- `resolveConsentStatus()` evaluates `Consent` and `OptOut` rows scoped strictly to `companyId`.
- Returns one of: `Verified`, `Missing`, `Expired`, or `Revoked` (if `OptOut` exists or consent is marked revoked), together with stored `timestamp`, `source`, `ipAddress`, `channel`, and `consentTextVersion`.
- The Lead detail page (`src/app/(crm)/leads/[id]/page.tsx`) renders ONLY stored proof fields from this resolver — never fallback/static IPs or unstored copy.

---

## 2. DND / NDNC Verification (`src/lib/services/dnd-provider.ts` & `consent-status.ts`)

1. **Internal Opt-Out / DND List:** Checked on every outbound evaluation against workspace `OptOut` records (`companyId` scoped). Numbers on `OptOut` are blocked immediately (`dndState = "DND_REGISTERED"`).
2. **External National NDNC Registry (`isExternalNdncWired()`):**
   - Currently returns **`false`** (no licensed TRAI/NDNC registry provider is wired by default).
   - `resolveDndStatus()` therefore reports **`"Not checked"`** (amber state) when no live NDNC scrub result exists, **never** `"Service Overridden"` or green.
   - Because unknown DND status fails closed (`evaluateLeadComplianceSnapshot()` / `ComplianceGateService.evaluate()`), automated calls/messages must have explicit service/transactional consent **and** a known non-DND status unless your licensed external scrub provider populates `dndResult`.

---

## 3. Outbound Enforcement Matrix

| Outbound Route | Consent Checked? | Opt-Out / DND Checked? | IST Calling Window (`09:00–21:00 IST`) Enforced? | Frequency / Rate Caps | Audit / Compliance Logging |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST /api/telephony/call` | Yes (`evaluateServerCompliance`) | Yes (`OptOut` + `resolveDndStatus`) | Yes (`Asia/Kolkata` server time) | Yes (user hourly + company daily + 4h cool-off + 2/day, 6/week rules in `ComplianceGateService`) | `CallLog` + `ComplianceLog` |
| `POST /api/telephony/whatsapp` | Yes (`lead.whatsappOptIn === true` + `evaluateServerCompliance`) | Yes | Yes | Yes | `WhatsAppMessage` + `ComplianceLog` |
| `POST /api/whatsapp` | Yes (`evaluateServerCompliance`) | Yes | Yes | Approved templates + consent gating | `WhatsAppMessage` + `ComplianceLog` |
| `POST /v1/ai-calls` | Yes (`evaluateServerCompliance`) | Yes (`dndStatus` checked) | Yes (`Asia/Kolkata` server clock; `overrideIstHour` ignored/removed) | Tenant rate/cap rules evaluated via `evaluateServerCompliance` | `ComplianceLog` + AI call record |
| `POST /api/smart-matches` (Bulk WhatsApp) | Yes (`whatsappOptIn` + consent check per recipient) | Yes (skips DND / opt-out leads and reports skip counts) | Yes | Rate limited + confirmation modal | `ComplianceLog` + `AuditLog` |

---

## 4. Opt-Out & Revocation Flow

- Triggered via Compliance Center (`Opt-Out Contact` with confirmation dialog) or API `OptOut` write (`companyId` + `phoneE164`).
- Immediately marks consent status for that workspace+phone as **`Revoked`** across Lead detail, Click-to-Call, WhatsApp, and AI Calls.
- Writes an append-only `AuditLog` entry (`actorUserId`, `companyId`, action, target metadata) and `ComplianceLog` record.

---

## 5. Operator / Legal Counsel Sign-Off Checklist (Human Action Required)

1. **Privacy & Consent Text Review:** Confirm exact DPDP Act 2023 notice text displayed on `/consent/[token]` and public inquiry forms with your legal advisor.
2. **External NDNC Registry Scrub:** Procure and wire a licensed TRAI DLT / NDNC scrub provider inside `src/lib/services/dnd-provider.ts` so `isExternalNdncWired()` can return `true` for promotional outreach.
3. **Retention Policy:** Configure retention windows (currently daily encrypted backups prune after **30 days** in `workspace-backup.ts`; audit/compliance DB tables are append-only until your archive policy is finalized).
4. **TRAI 1600 / DLT Registration:** Register your agency's DLT Principal Entity ID (`TWILIO_DLT_ENTITY_ID`), Sender ID (`TWILIO_DLT_SENDER_ID`), approved templates, and transactional 1600/DID caller IDs before live Indian PSTN dialing.
