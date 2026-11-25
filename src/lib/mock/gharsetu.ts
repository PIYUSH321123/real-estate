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
