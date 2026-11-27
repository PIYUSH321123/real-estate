import {
  Lead,
  Contact,
  Property,
  SiteVisit,
  Deal,
  AgentScorecard,
  FollowUpTask,
  SmartMatch,
  CoBrokingListing,
  DocumentItem,
  Referral,
  NotificationItem,
  TeamMember,
  CrmActivity,
  ChatterMessage,
  LostReason,
} from "@/types/real-estate";

export const GHARSETU_TEAM: TeamMember[] = [
  {
    id: "user-1",
    name: "Vikram Malhotra",
    email: "vikram.malhotra@gharsetu.com",
    phone: "+91 98200 11001",
    role: "ADMIN",
    roleDisplay: "Agency Owner & Director",
    initials: "VM",
    agency: "Gharsetu Real Estate",
    branch: "HQ - Baner, Pune",
    activeLeadsCount: 0,
  },
  {
    id: "user-2",
    name: "Rajesh Varma",
    email: "rajesh.varma@gharsetu.com",
    phone: "+91 98200 22002",
    role: "SALES_MANAGER",
    roleDisplay: "Sales Team Lead & Manager",
    initials: "RV",
    agency: "Gharsetu Real Estate",
    branch: "Baner branch, Pune",
    activeLeadsCount: 0,
  },
  {
    id: "user-3",
    name: "Sameer Khan",
    email: "sameer.khan@gharsetu.com",
    phone: "+91 98201 44521",
    role: "SALES_AGENT",
    roleDisplay: "Senior Property Consultant",
    initials: "SK",
    agency: "Gharsetu Real Estate",
    branch: "Baner branch, Pune",
    activeLeadsCount: 0,
  },
  {
    id: "user-4",
    name: "Anita Rao",
    email: "anita.rao@gharsetu.com",
    phone: "+91 98201 55632",
    role: "SALES_AGENT",
    roleDisplay: "Residential Property Specialist",
    initials: "AR",
    agency: "Gharsetu Real Estate",
    branch: "Wakad branch, Pune",
    activeLeadsCount: 0,
  },
  {
    id: "user-5",
    name: "Pooja Iyer",
    email: "pooja.iyer@gharsetu.com",
    phone: "+91 98201 66743",
    role: "SALES_AGENT",
    roleDisplay: "Luxury & Villa Specialist",
    initials: "PI",
    agency: "Gharsetu Real Estate",
    branch: "Kharadi branch, Pune",
    activeLeadsCount: 0,
  },
  {
    id: "user-6",
    name: "Kavita Deshmukh",
    email: "kavita.deshmukh@gharsetu.com",
    phone: "+91 98201 77854",
    role: "TELECALLER",
    roleDisplay: "Senior Telecaller & Inbound Advisor",
    initials: "KD",
    agency: "Gharsetu Real Estate",
    branch: "HQ - Baner, Pune",
    activeLeadsCount: 0,
  },
  {
    id: "user-7",
    name: "Snehal Shinde",
    email: "snehal.shinde@gharsetu.com",
    phone: "+91 98201 88965",
    role: "MARKETING",
    roleDisplay: "Campaigns & Channel Partner Lead",
    initials: "SS",
    agency: "Gharsetu Real Estate",
    branch: "HQ - Baner, Pune",
    activeLeadsCount: 0,
  },
  {
    id: "user-8",
    name: "Rahul Sharma",
    email: "rahul.sharma@gharsetu.com",
    phone: "+91 78230 77952",
    role: "SALES_AGENT",
    roleDisplay: "Property Consultant",
    initials: "RS",
    agency: "Gharsetu Real Estate",
    branch: "Wakad branch, Pune",
    activeLeadsCount: 0,
  },
];

export const GHARSETU_USER = GHARSETU_TEAM[2]; // Sameer Khan as default signed-in agent

export const GHARSETU_BRANCHES = [
  "Baner branch, Pune",
  "Wakad branch, Pune",
  "Hinjewadi IT Park branch",
  "Kharadi East branch",
];

// Clean Slate: 0 default customer mock contacts
export const INITIAL_CONTACTS: Contact[] = [];

// Clean Slate: 0 default customer mock leads
export const INITIAL_LEADS: Lead[] = [];

// Portfolio inventory of verified Pune developments
export const INITIAL_PROPERTIES: Property[] = [
  {
    id: "skyline",
    slug: "skyline",
    title: "Skyline Heights",
    project: "Skyline Developers",
    locality: "Baner",
    city: "Pune",
    bhk: "3 BHK",
    sqft: 1280,
    price: 14500000,
    priceDisplay: "₹1.45 Cr",
    status: "Ready",
    type: "Apartment",
    builder: "Skyline Developers",
    featured: true,
    possessionDate: "Immediate",
    imageUrl: "/properties/skyline-1.jpg",
    reraNumber: "P52100024890",
    amenities: ["Swimming Pool", "Clubhouse", "2 Car Parks", "Gym"],
    description: "Premium high-rise apartment near Vibgyor School, modular kitchen, 2 covered car parkings.",
  },
  {
    id: "green",
    slug: "green",
    title: "Green Acres",
    project: "Greenfield Realty",
    locality: "Wakad",
    city: "Pune",
    bhk: "2 BHK",
    sqft: 950,
    price: 8200000,
    priceDisplay: "₹82 L",
    status: "Under construction",
    type: "Apartment",
    builder: "Greenfield Realty",
    featured: true,
    possessionDate: "Dec 2027",
    imageUrl: "/properties/green-1.jpg",
    reraNumber: "P52100031245",
    amenities: ["EV Charging Station", "Kids Play Park", "Jogging Track", "Power Backup"],
    description: "Smart lifestyle homes in the heart of Wakad, minutes from Hinjewadi IT park phase 1.",
  },
  {
    id: "orchid",
    slug: "orchid",
    title: "Orchid Villas",
    project: "Orchid Builders",
    locality: "Kharadi",
    city: "Pune",
    bhk: "4 BHK Villa",
    sqft: 2400,
    price: 32000000,
    priceDisplay: "₹3.2 Cr",
    status: "Ready",
    type: "Villa",
    builder: "Orchid Builders",
    featured: true,
    possessionDate: "Immediate",
    imageUrl: "/properties/orchid-1.jpg",
    reraNumber: "P52100019876",
    amenities: ["Private Garden", "Rooftop Deck", "Clubhouse", "3 Car Parks"],
    description: "Exclusive gated villa community with private garden and clubhouse amenities.",
  },
  {
    id: "lake",
    slug: "lake",
    title: "Lake View Plots",
    project: "Sahyadri Estates",
    locality: "Lonavala",
    city: "Pune Rural",
    bhk: "Plot",
    sqft: 1500,
    price: 6000000,
    priceDisplay: "₹60 L",
    status: "Available",
    type: "Plot",
    builder: "Sahyadri Estates",
    possessionDate: "Immediate Registry",
    imageUrl: "/properties/lake-1.jpg",
    reraNumber: "P52100041289",
    amenities: ["NA Sanctioned", "Gated Security", "Internal Tar Road", "Water & Electricity"],
    description: "NA sanctioned residential plots overlooking Pavna basin, ideal for a second home.",
  },
  {
    id: "metro",
    slug: "metro",
    title: "Metro Square",
    project: "Metro Group",
    locality: "Hinjewadi",
    city: "Pune",
    bhk: "Commercial Shop",
    sqft: 420,
    price: 9500000,
    priceDisplay: "₹95 L",
    status: "Ready",
    type: "Commercial",
    builder: "Metro Group",
    possessionDate: "Ready for fitouts",
    imageUrl: "/properties/metro-1.jpg",
    reraNumber: "P52100038910",
    amenities: ["High Footfall", "Glass Facade", "24/7 Power", "Ample Visitor Parking"],
    description: "High footfall retail storefront on the main IT park arterial road.",
  },
  {
    id: "river",
    slug: "river",
    title: "Riverside 1BHK",
    project: "Kalyani Developers",
    locality: "Hadapsar",
    city: "Pune",
    bhk: "1 BHK",
    sqft: 560,
    price: 4800000,
    priceDisplay: "₹48 L",
    status: "Ready",
    type: "Apartment",
    builder: "Kalyani Developers",
    possessionDate: "Ready to move",
    imageUrl: "/properties/river-1.jpg",
    reraNumber: "P52100027533",
    amenities: ["River View", "Gymnasium", "Community Hall", "Children Play Area"],
    description: "Affordable compact living close to Magarpatta City and SP Infocity.",
  },
];

// Clean Slate: 0 default follow-up tasks
export const INITIAL_FOLLOW_UPS: FollowUpTask[] = [];

// Clean Slate: 0 default notifications
export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

// Clean Slate: 0 default site visits
export const INITIAL_SITE_VISITS: SiteVisit[] = [];

// Clean Slate: 0 default deals
export const INITIAL_DEALS: Deal[] = [];

// Clean Slate: 0 default agent scorecards
export const INITIAL_SCORECARDS: AgentScorecard[] = [];

// Clean Slate: 0 default smart matches
export const INITIAL_SMART_MATCHES: SmartMatch[] = [];

// Clean Slate: 0 default co-broking listings
export const INITIAL_CO_BROKING: CoBrokingListing[] = [];

// Clean Slate: 0 default documents
export const INITIAL_DOCUMENTS: DocumentItem[] = [];

// Clean Slate: 0 default referrals
export const INITIAL_REFERRALS: Referral[] = [];

// Clean Slate: 0 default planned activities
export const INITIAL_CRM_ACTIVITIES: CrmActivity[] = [];

// Clean Slate: 0 default chatter / timeline messages
export const INITIAL_CHATTER_MESSAGES: ChatterMessage[] = [];

// Master catalog of Lost Reasons for deal disposition
export const INITIAL_LOST_REASONS: LostReason[] = [
  {
    id: "lr-1",
    code: "budget_mismatch",
    label: "Budget Mismatch / Financial Constraints",
    description: "Customer budget is below minimum inventory price points",
    isActive: true,
    displayOrder: 1,
  },
  {
    id: "lr-2",
    code: "competitor_won",
    label: "Bought from Competitor / Direct Developer",
    description: "Client finalized another project or booked directly with builder",
    isActive: true,
    displayOrder: 2,
  },
  {
    id: "lr-3",
    code: "loan_ineligible",
    label: "Loan Ineligible / Low CIBIL Score",
    description: "Bank rejected home loan application or high FOIR",
    isActive: true,
    displayOrder: 3,
  },
  {
    id: "lr-4",
    code: "location_unsuitable",
    label: "Location Unsuitable / Commute Distance",
    description: "Client relocated or found area connectivity unsuitable",
    isActive: true,
    displayOrder: 4,
  },
  {
    id: "lr-5",
    code: "dropped_plan",
    label: "Dropped Purchase Plan / Postponed",
    description: "Postponed property purchase indefinitely due to personal reasons",
    isActive: true,
    displayOrder: 5,
  },
  {
    id: "lr-6",
    code: "unresponsive",
    label: "Unresponsive / Invalid Contact Number",
    description: "No answer after 5+ attempts over WhatsApp and voice calls",
    isActive: true,
    displayOrder: 6,
  },
];

// ============================================================================
// PROPPILOT COMPLIANCE, CONSENTS & TRAI GATE DATA (Screen W21)
// ============================================================================

import {
  ConsentRecord,
  OptOutRecord,
  ComplianceLog,
  NumberRouteItem,
  ComplianceStats,
} from "@/types/compliance";

export const INITIAL_CONSENTS: ConsentRecord[] = [
  {
    id: "con-1",
    contactId: "cont-1",
    phone_e164: "+919812345678",
    channel: "call",
    purpose: "service",
    status: "active",
    source: "99acres form",
    proof: {
      url: "https://99acres.com/project/skyline-heights/lead-form",
      ip: "103.212.144.12",
      text_version: "v3",
      timestamp: "2026-11-24T10:42:00Z",
    },
    createdAt: "2026-11-24T10:42:00Z",
  },
  {
    id: "con-2",
    contactId: "cont-1",
    phone_e164: "+919812345678",
    channel: "whatsapp",
    purpose: "service",
    status: "active",
    source: "99acres form",
    proof: {
      url: "https://99acres.com/project/skyline-heights/lead-form",
      ip: "103.212.144.12",
      text_version: "v3",
      timestamp: "2026-11-24T10:42:00Z",
    },
    createdAt: "2026-11-24T10:42:00Z",
  },
  {
    id: "con-3",
    contactId: "cont-2",
    phone_e164: "+919900122334",
    channel: "call",
    purpose: "service",
    status: "active",
    source: "Meta Lead Ad",
    proof: {
      url: "https://facebook.com/ads/form/661829102",
      ip: "49.36.128.45",
      text_version: "v3",
      timestamp: "2026-11-25T08:15:00Z",
    },
    createdAt: "2026-11-25T08:15:00Z",
  },
];

export const INITIAL_OPTOUTS: OptOutRecord[] = [
  {
    id: "opt-1",
    phone_e164: "+919923088990",
    channel: "all",
    scope: "tenant",
    reason: "Spoken on call: 'don't call me'",
    createdAt: "2026-11-19T10:41:00Z",
  },
  {
    id: "opt-2",
    phone_e164: "+919876543210",
    channel: "whatsapp",
    scope: "tenant",
    reason: "WhatsApp keyword STOP received",
    createdAt: "2026-11-20T14:10:00Z",
  },
];

export const INITIAL_COMPLIANCE_LOGS: ComplianceLog[] = [
  {
    id: "comp-1",
    subject: "call",
    contactId: "cont-1",
    contactName: "Rahul Sharma",
    contactPhone: "+919812345678",
    type: "AI call · service",
    checks: {
      consent: { passed: true, details: "Consent v3 from 99acres form" },
      optOut: { passed: true, details: "Not opted out" },
      dnd: { passed: true, details: "Service communication overrides DND" },
      timeWindow: { passed: true, details: "Within window 09:00–21:00 IST", istTime: "10:43:12 IST" },
      frequencyCap: { passed: true, details: "1st call today (cap: 2/day)", callsToday: 0, callsThisWeek: 0 },
      spamRisk: { passed: true, details: "Answer rate 71%, block rate 4.1%", answerRatePct: 71, blockRatePct: 4.1 },
    },
    decision: "Allowed",
    reason: "Consent v3 from 99acres form, within window",
    numberSeries: "1600 (service)",
    triggeredBy: "Automation: 60-second first touch",
    createdAt: "2026-11-25T05:13:12Z", // 10:43:12 IST
  },
  {
    id: "comp-2",
    subject: "message",
    contactId: "cont-opt-1",
    contactName: "Vikram Singh",
    contactPhone: "+919923088990",
    type: "WhatsApp · marketing",
    checks: {
      consent: { passed: false, details: "Consent revoked" },
      optOut: { passed: false, details: "Opted out on 19 Nov (spoken on call)" },
      dnd: { passed: true, details: "Promotional DND scrub passed" },
      timeWindow: { passed: true, details: "Within window 09:00–21:00 IST", istTime: "10:41:05 IST" },
      frequencyCap: { passed: true, details: "0 msgs sent today", callsToday: 0, callsThisWeek: 0 },
      spamRisk: { passed: true, details: "Normal health", answerRatePct: 71, blockRatePct: 4.1 },
    },
    decision: "Blocked",
    reason: "Opted out on 19 Nov (spoken on call)",
    numberSeries: "140 (promotional)",
    triggeredBy: "Campaign: Kharadi resale",
    createdAt: "2026-11-25T05:11:05Z", // 10:41:05 IST
  },
  {
    id: "comp-3",
    subject: "call",
    contactId: "cont-csv-unknown",
    contactName: "+91 98765 XXXXX",
    contactPhone: "+919876500000",
    type: "AI call · service",
    checks: {
      consent: { passed: false, details: "No active consent proof" },
      optOut: { passed: true, details: "Not in opt-out list" },
      dnd: { passed: true, details: "Service call" },
      timeWindow: { passed: true, details: "Within window", istTime: "10:38:47 IST" },
      frequencyCap: { passed: true, details: "0 calls today", callsToday: 0, callsThisWeek: 0 },
      spamRisk: { passed: true, details: "Normal health", answerRatePct: 71, blockRatePct: 4.1 },
    },
    decision: "Blocked",
    reason: "No consent record (CSV import)",
    numberSeries: "1600 (service)",
    triggeredBy: "Neha Shah",
    createdAt: "2026-11-25T05:08:47Z", // 10:38:47 IST
  },
  {
    id: "comp-4",
    subject: "call",
    contactId: "cont-deepa",
    contactName: "Deepa Iyer",
    contactPhone: "+919845066778",
    type: "AI call · service",
    checks: {
      consent: { passed: true, details: "Consent v3 from MagicBricks" },
      optOut: { passed: true, details: "Not in opt-out list" },
      dnd: { passed: true, details: "Service call" },
      timeWindow: { passed: true, details: "Within window", istTime: "10:30:02 IST" },
      frequencyCap: { passed: false, details: "2 attempts already placed today", callsToday: 2, callsThisWeek: 3 },
      spamRisk: { passed: true, details: "Normal health", answerRatePct: 71, blockRatePct: 4.1 },
    },
    decision: "Blocked",
    reason: "Frequency cap: 2 attempts today",
    numberSeries: "1600 (service)",
    triggeredBy: "Automation retry",
    createdAt: "2026-11-25T05:00:02Z", // 10:30:02 IST
  },
  {
    id: "comp-5",
    subject: "call",
    contactId: "cont-pooja",
    contactName: "Pooja Gupta",
    contactPhone: "+919822099887",
    type: "AI call · service",
    checks: {
      consent: { passed: true, details: "Consent v3 from Website" },
      optOut: { passed: true, details: "Not in opt-out list" },
      dnd: { passed: true, details: "Service call" },
      timeWindow: { passed: false, details: "Outside window 09:00–21:00 IST (current 21:04 IST)", istTime: "21:04:55 IST" },
      frequencyCap: { passed: true, details: "0 calls today", callsToday: 0, callsThisWeek: 0 },
      spamRisk: { passed: true, details: "Normal health", answerRatePct: 71, blockRatePct: 4.1 },
    },
    decision: "Deferred",
    reason: "Outside window; queued for 09:00",
    numberSeries: "1600 (service)",
    triggeredBy: "Automation: 60-second first touch",
    createdAt: "2026-11-24T15:34:55Z", // 21:04:55 IST
  },
];

export const INITIAL_NUMBER_ROUTES: NumberRouteItem[] = [
  {
    id: "route-1",
    number: "1600 XX XXXX",
    series: "1600 (service)",
    use: "AI qualification, reminders",
    status: "Pending partner",
    purpose: "service",
    displayNumber: "1600-267-9000",
    description: "AI qualification & reminders",
    dndRule: "Overrides DND with affirmative consent v3",
  },
  {
    id: "route-2",
    number: "+91 20 7XXX XX01",
    series: "Virtual (CPaaS)",
    use: "Click-to-call, inbound IVR",
    status: "Active",
    purpose: "virtual",
    displayNumber: "+91 20 7196 9001",
    description: "Click-to-call, masked inbound/outbound IVR",
    dndRule: "Direct customer interaction",
  },
  {
    id: "route-3",
    number: "140 XX XXXX",
    series: "140 (promotional)",
    use: "Promo campaigns (V2)",
    status: "Not set up",
    purpose: "promotional",
    displayNumber: "140-998-0001",
    description: "Promo campaigns & broadcasts",
    dndRule: "Must scrub clean against national DND",
  },
];

export const INITIAL_COMPLIANCE_STATS: ComplianceStats = {
  leadsWithCallConsentPct: 92,
  callsBlockedMtd: 312,
  optOutsMtd: 48,
  aiAnswerRatePct: 71,
  blockRatePct: 4.1,
  numberHealth: "Good",
  isSpamPaused: false,
};

