import { CANONICAL_STAGES } from "@/lib/services/lead-stage-rules";
import { formatInrCompact } from "@/lib/utils/money-format";

export const DEMO_MARKER = "[DEMO]";

export interface DemoLeadSpec {
  name: string;
  mobile: string;
  phoneE164: string;
  city: string;
  bhk: string;
  locality: string;
  budgetPaise: bigint;
  budgetDisplay: string;
  score: number;
  source: string;
  status: string;
  assignedAgentName: string;
  lostReason?: string;
  notes: string;
}

export interface DemoSiteVisitSpec {
  leadMobile: string;
  propertyTitle: string;
  agentName: string;
  scheduledDate: string;
  scheduledTime: string;
  status: string;
  clientFeedback: string;
}

export interface DemoCallLogSpec {
  callSid: string;
  leadMobile: string;
  callerName: string;
  direction: string;
  duration: string;
  status: string;
  autoAction: string;
  summary: string;
  agentName: string;
}

const DEMO_NAMES = [
  "Aarav Kulkarni",
  "Sneha Deshpande",
  "Rohan Joshi",
  "Priya Nair",
  "Siddharth Verma",
  "Kavita Gokhale",
  "Nikhil Patil",
  "Meera Chavan",
  "Aditya Phadke",
  "Tanvi Bhosale",
  "Pranav Shinde",
  "Divya Menon",
  "Karan Salunkhe",
  "Ritu Kapoor",
  "SaurabhMore",
  "Anjali Gokarn",
  "Vivek Kamble",
  "Nandini Iyer",
  "Harshvardhan Kale",
  "Shruti Gadgil",
  "Omkar Patwardhan",
  "Pallavi Rao",
  "Yashwant Bapat",
  "Gauri Dixit",
  "Tejas Sathe",
  "Ishita Bedi",
  "Manish Apte",
  "Radhika Pawar",
  "Varun Shetty",
  "Komal Kulkarni",
];

const LOCALITIES = ["Baner", "Wakad", "Kharadi", "Hinjewadi", "Hadapsar", "Kothrud"];
const BHKS = ["2 BHK", "3 BHK", "4 BHK Villa", "2 BHK", "3 BHK", "1 BHK"];
const BUDGETS_LAKH = [48, 65, 82, 95, 115, 145, 175, 220, 320, 75];
const SOURCES = ["Website", "Walk-in", "Referral", "99acres", "MagicBricks", "WhatsApp", "Facebook Ad"];
const AGENTS = ["Sameer Khan", "Anita Rao", "Rajesh Varma", "Vikram Malhotra"];

export function buildDemoLeads(count = 30): DemoLeadSpec[] {
  const results: DemoLeadSpec[] = [];
  for (let i = 0; i < count; i++) {
    const mobile = `+9198230112${String(i + 1).padStart(2, "0")}`;
    const budgetLakh = BUDGETS_LAKH[i % BUDGETS_LAKH.length];
    const budgetPaise = BigInt(budgetLakh) * BigInt(100_000) * BigInt(100);
    const stage = CANONICAL_STAGES[i % CANONICAL_STAGES.length];
    const bhk = BHKS[i % BHKS.length];
    const locality = LOCALITIES[i % LOCALITIES.length];
    const source = SOURCES[i % SOURCES.length];
    const agent = AGENTS[i % AGENTS.length];

    results.push({
      name: `${DEMO_NAMES[i % DEMO_NAMES.length]}`,
      mobile,
      phoneE164: mobile,
      city: "Pune",
      bhk,
      locality,
      budgetPaise,
      budgetDisplay: formatInrCompact(budgetPaise, { isPaise: true }),
      score: stage === "Booked / Won" ? 100 : stage === "Lost" ? 15 : Math.min(92, 42 + ((i * 7) % 48)),
      source,
      status: stage,
      assignedAgentName: agent,
      ...(stage === "Lost" ? { lostReason: "Over Budget / Price Sensitive" } : {}),
      notes: `${DEMO_MARKER} Demo lead #${i + 1} (${stage}) — cleanable via npm run cleanup:demo`,
    });
  }
  return results;
}

export function buildDemoSiteVisits(leads: DemoLeadSpec[]): DemoSiteVisitSpec[] {
  const propertyTitles = [
    "Skyline Heights",
    "Green Acres",
    "Orchid Villas",
    "Lake View Plots",
    "Metro Square",
    "Riverside 1BHK",
  ];
  const slots = ["10:30 AM", "11:45 AM", "02:00 PM", "04:30 PM"];
  const today = new Date();
  const isoDate = (offsetDays: number) => {
    const d = new Date(today.getTime() + offsetDays * 86_400_000);
    return d.toISOString().split("T")[0];
  };

  return leads.slice(0, 8).map((lead, idx) => ({
    leadMobile: lead.mobile,
    propertyTitle: propertyTitles[idx % propertyTitles.length],
    agentName: lead.assignedAgentName,
    scheduledDate: isoDate(idx % 3),
    scheduledTime: slots[idx % slots.length],
    status: idx % 2 === 0 ? "Completed" : "Confirmed",
    clientFeedback: `${DEMO_MARKER} Sample site visit at ${propertyTitles[idx % propertyTitles.length]}`,
  }));
}

export function buildDemoCallLogs(leads: DemoLeadSpec[]): DemoCallLogSpec[] {
  const statuses = ["Answered", "Completed", "Missed", "Answered"];
  return leads.slice(0, 10).map((lead, idx) => {
    const status = statuses[idx % statuses.length];
    return {
      callSid: `CA_demo_${String(idx + 1).padStart(2, "0")}`,
      leadMobile: lead.mobile,
      callerName: lead.name,
      direction: idx % 3 === 0 ? "Inbound" : "Outbound",
      duration: status === "Missed" ? "0m 00s" : `${2 + (idx % 5)}m ${15 + idx * 3}s`,
      status,
      autoAction: status === "Missed" ? "Callback Scheduled" : "Qualification Logged",
      summary: `${DEMO_MARKER} ${status} call with ${lead.name} regarding ${lead.bhk} in ${lead.locality}.`,
      agentName: lead.assignedAgentName,
    };
  });
}
