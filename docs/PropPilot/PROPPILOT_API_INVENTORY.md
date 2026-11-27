# PROPPILOT API INVENTORY

All PropPilot `/v1` endpoints strictly enforce E.164 phone formats, integer paise monetary conventions, UTC timestamps, and tenant scoping.

---

### Lead Management Endpoints (`LM-1` to `LM-7`)

#### 1. `POST /v1/leads`
- **Purpose**: Ingests new lead or merges multi-touch enquiry into existing lead.
- **Auth / Scope**: Bearer Token / Tenant Scoped.
- **Validation**: Zod schema (`CreateLeadSchema`).
- **Request Body**:
  ```json
  {
    "name": "Rahul Sharma",
    "mobile": "+919890145210",
    "email": "rahul@example.com",
    "city": "Pune",
    "bhk": "2 BHK",
    "locality": "Baner",
    "budgetPaise": 1200000000,
    "source": "Facebook Ad",
    "assignedAgent": "Sameer Khan",
    "consent": {
      "channels": ["call", "whatsapp"],
      "purpose": "service",
      "text_version": "v3"
    }
  }
  ```
- **Response**:
  - Status `201 Created`: `{ status: "created", isDuplicate: false, lead: Lead, enquiry: Enquiry, fuzzySuggestions: [] }`
  - Status `200 OK`: `{ status: "merged", isDuplicate: true, lead: Lead, enquiry: Enquiry }`

#### 2. `GET /v1/leads`
- **Purpose**: Retrieves filtered list of leads.
- **Query Params**: `q`, `stage`, `owner`, `source`, `minScore`, `maxScore`, `limit`, `offset`.
- **Response**: `{ total: number, leads: Lead[] }`

#### 3. `GET /v1/leads/{id}`
- **Purpose**: Retrieves detailed lead record with consent summary and SLA status.
- **Response**: `{ lead: Lead & { phoneE164: string, consentSummary: object } }`

#### 4. `PATCH /v1/leads/{id}`
- **Purpose**: Updates lead requirements, assigned agent, or stage.
- **Validation**: If `stage === "Lost"`, `lost_reason` is mandatory.
- **Response**: `{ success: true, lead: Lead }`

#### 5. `POST /v1/leads/{id}/assign`
- **Purpose**: Assigns single lead or bulk-assigns multiple leads.
- **Request Body**: `{ agentName: string, leadIds?: string[], actorName?: string }`
- **Response**: `{ success: true, count: number, leads: Lead[] }`

#### 6. `GET /v1/leads/{id}/timeline`
- **Purpose**: Reverse-chronological timeline of enquiries, activities, chatter, and visits (LM-6).
- **Response**: `{ leadId: string, total: number, timeline: TimelineItem[] }`

#### 7. `GET /v1/leads/{id}/matches`
- **Purpose**: Calculates matched properties using PI-2 matching engine.
- **Response**: `{ leadId: string, total: number, matches: PropertyMatchResult[] }`

---

### Compliance Center Endpoints (TRAI / DPDP)

#### 8. `POST /v1/ai-calls`
- **Purpose**: Evaluates compliance gate and dispatches outbound AI call.
- **Validation**: Zod schema (`AiCallSchema`).
- **Response**:
  - `200 OK` (Allowed): `{ success: true, decision: "Allowed", numberSeries: string, log: ComplianceLog }`
  - `422 Unprocessable` (Deferred): `{ success: false, decision: "Deferred", reason: string }`
  - `403 Forbidden` (Blocked): `{ success: false, decision: "Blocked", reason: string }`

#### 9. `GET /v1/compliance/audit`
- **Purpose**: Returns immutable audit trail of all gatekeeper decisions.
- **Response**: `{ total: number, logs: ComplianceLog[] }`

#### 10. `GET /v1/compliance/stats`
- **Purpose**: Retrieves compliance KPI metrics and number routing rules.
- **Response**: `{ stats: ComplianceStats, routes: NumberRouteItem[] }`

#### 11. `POST /v1/consents`
- **Purpose**: Records or updates explicit consent proof.
- **Response**: `{ success: true, consent: ConsentRecord }`

#### 12. `POST /v1/opt-outs`
- **Purpose**: Records opt-out and instantly revokes active consents across matching channels.
- **Response**: `{ success: true, optOut: OptOutRecord }`

---

### Property & Inventory Endpoints (`PI-2`)

#### 13. `GET /v1/properties`
- **Purpose**: Retrieves filtered list of properties (locality, BHK, status, minPrice, maxPrice).
- **Response**: `{ success: true, total: number, properties: Property[] }`

#### 14. `GET /v1/properties/{id}/matches`
- **Purpose**: Executes reverse PI-2 matching engine to return all qualified buyers in the tenant for a given property.
- **Response**: `{ success: true, propertyId: string, propertyTitle: string, totalMatchedBuyers: number, matches: LeadMatchResult[] }`

---

### Site Visits & Deals Endpoints

#### 15. `GET /v1/site-visits`
- **Purpose**: Retrieves scheduled and completed site visits filtered by lead, status, or assigned agent.
- **Response**: `{ success: true, total: number, siteVisits: SiteVisit[] }`

#### 16. `POST /v1/site-visits`
- **Purpose**: Schedules a new site visit with agent time-slot conflict detection, route ordering, and auto-advances lead stage.
- **Response**: `{ success: true, siteVisit: SiteVisit }`

#### 17. `GET /v1/deals`
- **Purpose**: Returns the deals and brokerage commission ledger with payout statuses.
- **Response**: `{ success: true, total: number, deals: Deal[] }`

#### 18. `POST /v1/deals`
- **Purpose**: Records a closed deal, calculates 2.0% brokerage and agent splits, advances lead stage to `Booked / Won`, and logs chatter.
- **Response**: `{ success: true, deal: Deal }`
