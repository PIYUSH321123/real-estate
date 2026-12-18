import type * as React from "react";
import {
  BadgePercent,
  BarChart3,
  Bot,
  Building2,
  CalendarCheck,
  Coins,
  Database,
  FileText,
  Gift,
  Globe,
  Handshake,
  History,
  LayoutDashboard,
  ListTodo,
  MessageSquare,
  PhoneCall,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wrench,
  Zap,
} from "lucide-react";

export interface CrmNavItem {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

export interface CrmNavGroup {
  id: string;
  label: string;
  items: CrmNavItem[];
}

export const CRM_SIDEBAR_GROUPS: CrmNavGroup[] = [
  {
    id: "sales",
    label: "Sales",
    items: [
      { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
      { title: "Leads & Pipeline", url: "/leads", icon: Users },
      { title: "Follow-ups", url: "/follow-ups", icon: ListTodo },
      { title: "Site Visits", url: "/site-visits", icon: CalendarCheck },
      { title: "Calls", url: "/calls", icon: PhoneCall },
      { title: "AI Voice Agent", url: "/ai-voice", icon: Bot },
      { title: "WhatsApp", url: "/whatsapp", icon: MessageSquare },
    ],
  },
  {
    id: "inventory",
    label: "Inventory",
    items: [
      { title: "Properties", url: "/properties", icon: Building2 },
      { title: "Smart Matches", url: "/smart-matches", icon: Sparkles },
      { title: "Co-broking", url: "/co-broking", icon: Handshake },
      { title: "Website", url: "/website", icon: Globe },
    ],
  },
  {
    id: "finance",
    label: "Finance & Docs",
    items: [
      { title: "Loans & EMI", url: "/loan-emi", icon: BadgePercent },
      { title: "Commissions", url: "/commissions", icon: Coins },
      { title: "Documents", url: "/documents", icon: FileText },
      { title: "Referrals", url: "/referrals", icon: Gift },
    ],
  },
  {
    id: "insights",
    label: "Insights & Admin",
    items: [
      { title: "Lead Sources", url: "/lead-sources", icon: Zap },
      { title: "Team & Reports", url: "/team-reports", icon: BarChart3 },
      { title: "Activity Audit", url: "/activity-management", icon: History },
      { title: "Compliance", url: "/compliance", icon: ShieldCheck },
      { title: "Data & Backup", url: "/data-backup", icon: Database },
    ],
  },
];

export const CRM_UTILITY_NAV: CrmNavItem[] = [
  { title: "Settings", url: "/settings", icon: Settings },
  { title: "Setup Checklist", url: "/settings/setup", icon: Wrench },
  { title: "Agent Mobile App", url: "/mobile-agent", icon: Smartphone },
];

export function getAllCrmNavItems(): CrmNavItem[] {
  return [
    ...CRM_SIDEBAR_GROUPS.flatMap((g) => g.items),
    ...CRM_UTILITY_NAV,
  ];
}
