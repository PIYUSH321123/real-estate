# Production Security & Integration Setup Guide

Complete these manual configuration steps in your environment and provider dashboards before enabling live telephony, Meta Ads OAuth, or AI Voice in production.

---

## 1. Core Application Secrets

1. **`JWT_SECRET`**: Generate at least 32 random bytes (`openssl rand -base64 48`) and set in production. Never reuse the development default.
2. **`INTEGRATION_ENCRYPTION_KEY`**: Generate a 32-byte AES-256-GCM key (`openssl rand -hex 32`) for encrypting stored OAuth access tokens. Losing or rotating this key without re-encrypting `Integration.config` rows invalidates stored Meta tokens.
3. **`NEXT_PUBLIC_APP_URL`**: Set to your exact canonical HTTPS origin (e.g. `https://app.proppilot.in`, no trailing slash). Twilio `X-Twilio-Signature` validation computes the expected URL strictly from `NEXT_PUBLIC_APP_URL + pathname + search`.

---

## 2. Twilio Dashboard Configuration

1. **Account & Phone Number**:
   - Copy **Account SID** (`AC...`) -> `TWILIO_ACCOUNT_SID`
   - Copy **Auth Token** -> `TWILIO_AUTH_TOKEN`
   - Purchase/configure an Indian virtual number (E.164 `+91...`) -> `TWILIO_PHONE_NUMBER`
   - Set **WhatsApp Sender** (`whatsapp:+91...`) -> `TWILIO_WHATSAPP_NUMBER`
   - Set `ALLOWED_CALL_COUNTRIES="IN"` (default), `TELEPHONY_COMPANY_DAILY_CAP="100"`, and `TELEPHONY_USER_HOURLY_LIMIT="20"`.

2. **WebRTC Softphone (Browser Calling)**:
   - In Twilio Console -> **Account -> API keys & tokens**, create a **Standard** API Key:
     - `TWILIO_API_KEY` (`SK...`)
     - `TWILIO_API_SECRET`
   - In Twilio Console -> **Voice -> Manage -> TwiML Apps**, create a TwiML App:
     - Set **Voice Request URL** (`HTTP POST`) to:
       `https://<YOUR_DOMAIN>/api/telephony/voice-webhook`
     - Copy the TwiML App SID (`AP...`) -> `TWILIO_TWIML_APP_SID`

3. **Status Callbacks**:
   - Outbound calls specify `https://<YOUR_DOMAIN>/api/telephony/callbacks/voice` as `statusCallback`.
   - Confirm your reverse proxy preserves HTTPS and does not rewrite paths or query parameters, because Twilio signs the exact `NEXT_PUBLIC_APP_URL + pathname + search` URL.

4. **WhatsApp Pre-Approved Templates & Consent**:
   - Register and get Meta/Twilio approval for the template messages used in `WHATSAPP_APPROVED_TEMPLATES` (`brochure_dispatch`, `site_visit_confirmation`, `follow_up_reminder`, `callback_confirmation`).
   - Leads must have `Lead.whatsappOptIn = true` (and no matching `OptOut` record) before outbound WhatsApp template dispatch is permitted.

5. **TRAI DLT (SMS / OTP)**:
   - If using Twilio Verify, set `TWILIO_VERIFY_SERVICE_SID` (`VA...`).
   - For Indian SMS, register Entity ID & Sender ID on your DLT portal and set `TWILIO_DLT_ENTITY_ID` and `TWILIO_DLT_SENDER_ID`.

---

## 3. Meta App Dashboard Configuration (OAuth)

1. In **Meta for Developers -> Your App -> Facebook Login for Business / Settings**:
   - Add the exact Valid OAuth Redirect URI:
     `https://<YOUR_DOMAIN>/api/integrations/meta/callback`
   - Set `META_CLIENT_ID`, `META_CLIENT_SECRET`, and `META_REDIRECT_URI` to match.
   - Ensure your app has live permissions for `ads_management`, `leads_retrieval`, `pages_manage_metadata`, `pages_show_list`, and `pages_read_engagement`.
   - Note: `/settings/integrations/meta-mock-auth` and `code=mock_*` are disabled (404 / 403) when `NODE_ENV === "production"`.

2. **Meta Webhooks (If Added Later)**:
   - Currently, no Meta Lead Ads or WhatsApp Cloud webhook route exists in `src/app/api`.
   - When adding one, verify `X-Hub-Signature-256` (HMAC-SHA256 over the raw request body using `META_CLIENT_SECRET` with `crypto.timingSafeEqual`) and implement the `GET` `hub.challenge` verification using `META_WEBHOOK_VERIFY_TOKEN`.

---

## 4. AI Voice Qualification Studio

- Configure at least one LLM key (`OPENAI_API_KEY`, `GEMINI_API_KEY`, or `GROQ_API_KEY`) alongside STT (`DEEPGRAM_API_KEY`) and TTS (`ELEVENLABS_API_KEY` or `SARVAM_API_KEY`).
- In production (`NODE_ENV === "production"`), `/api/ai-voice/simulate` returns HTTP `503` if no LLM provider key is configured, and rate-limits authenticated users to `AI_VOICE_USER_RATE_LIMIT` (default `30` requests per `10` minutes).

---

## 5. Database Migration Reminder

After pulling schema updates (`Lead.whatsappOptIn`, `CallLog.callSid`), run against your target database:
```bash
npx prisma db push
npx prisma contract emit
```
*(Or `npx prisma7 generate` if using the Prisma 7 client config.)*
