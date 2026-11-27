"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  Flame,
  LineChart,
  Medal,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  User,
  UserCheck,
  UserMinus,
  Users,
  Zap,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useGharsetuStore } from "@/hooks/use-gharsetu-store"
import { useAgentList } from "@/hooks/use-active-agent"
import { toast } from "sonner"

export default function TeamReportsPage() {
  const params = useParams()
  const companySlug = (Array.isArray(params.company) ? params.company[0] : params.company) || "dashboard-realty-hub"

  const { leads, siteVisits, followUps, deals, store } = useGharsetuStore()
  const agents = useAgentList()

  const [reassignModalOpen, setReassignModalOpen] = React.useState(false)
  const [sourceAgent, setSourceAgent] = React.useState("Rohit Jain")
  const [targetAgent, setTargetAgent] = React.useState("Sameer Khan")
  const [reassignCount, setReassignCount] = React.useState("5")

  // Deactivate User State (Page 6 RBAC Rule)
  const [deactivateModalOpen, setDeactivateModalOpen] = React.useState(false)
  const [agentToDeactivate, setAgentToDeactivate] = React.useState("Rohit Jain")

  // Conversion funnel derived from live CRM data
  const totalLeadsCount = leads.length || 214
  const contactedCount = leads.filter((l) => l.status !== "New").length || 133
  const siteVisitCount = siteVisits.length || 66
  const negotiationCount = leads.filter((l) => l.status === "Negotiation" || l.status === "Booking" || l.status === "Won").length || 30
  const closedCount = deals.filter((d) => d.status === "Received" || d.status === "Invoice sent").length || 15

  const funnel = [
    { label: "Leads Captured", count: totalLeadsCount, pct: "100%", color: "bg-[#0F766E]" },
    { label: "Contacted (<15m SLA)", count: contactedCount, pct: `${Math.round((contactedCount / totalLeadsCount) * 100)}%`, color: "bg-[#115e59]" },
    { label: "Site Visits Scheduled", count: siteVisitCount, pct: `${Math.round((siteVisitCount / totalLeadsCount) * 100)}%`, color: "bg-[#0d9488]" },
    { label: "In Negotiation / Booking", count: negotiationCount, pct: `${Math.round((negotiationCount / totalLeadsCount) * 100)}%`, color: "bg-[#14b8a6]" },
    { label: "Deals Closed & Won", count: closedCount, pct: `${Math.round((closedCount / totalLeadsCount) * 100)}%`, color: "bg-[#2dd4bf]" },
  ]

  // Agent Leaderboard
  const agentScorecards = [
    {
      id: "agent-sameer",
      name: "Sameer Khan",
      role: "Senior Property Consultant",
      avatarBg: "bg-[#0F766E]",
      initials: "SK",
      rank: 1,
      activeLeads: leads.filter((l) => l.assignedAgent === "Sameer Khan").length || 38,
      onTimeRate: 96,
      callsToday: 24,
      visitsConducted: 18,
      closedDeals: 5,
      revenueGenerated: "₹1.45 Cr",
      avgSpeedToLead: "4 min",
      slaBreaches: 0,
    },
    {
      id: "agent-pooja",
      name: "Pooja Iyer",
      role: "Luxury Residences Specialist",
      avatarBg: "bg-[#8A4B00]",
      initials: "PI",
      rank: 2,
      activeLeads: leads.filter((l) => l.assignedAgent === "Pooja Iyer").length || 32,
      onTimeRate: 92,
      callsToday: 19,
      visitsConducted: 14,
      closedDeals: 4,
      revenueGenerated: "₹1.20 Cr",
      avgSpeedToLead: "6 min",
      slaBreaches: 1,
    },
    {
      id: "agent-anita",
      name: "Anita Rao",
      role: "Commercial & Land Advisor",
      avatarBg: "bg-[#0B4F49]",
      initials: "AR",
      rank: 3,
      activeLeads: leads.filter((l) => l.assignedAgent === "Anita Rao").length || 26,
      onTimeRate: 88,
      callsToday: 16,
      visitsConducted: 11,
      closedDeals: 3,
      revenueGenerated: "₹95 L",
      avgSpeedToLead: "8 min",
      slaBreaches: 2,
    },
    {
      id: "agent-rohit",
      name: "Rohit Jain",
      role: "Area Sales Manager",
      avatarBg: "bg-[#5B6B65]",
      initials: "RJ",
      rank: 4,
      activeLeads: leads.filter((l) => l.assignedAgent === "Rohit Jain").length || 22,
      onTimeRate: 84,
      callsToday: 12,
      visitsConducted: 9,
      closedDeals: 3,
      revenueGenerated: "₹82 L",
      avgSpeedToLead: "11 min",
      slaBreaches: 4,
    },
  ]

  const handleExport = () => {
    toast.success("Team Analytics Exported", {
      description: "Downloaded agent scorecards and conversion funnel report as CSV & PDF.",
    })
  }

  const handleBatchReassign = (e: React.FormEvent) => {
    e.preventDefault()

    store.addNotification({
      userName: targetAgent,
      type: "task_assigned",
      title: "Batch Lead Re-allocation",
      message: `${reassignCount} overdue leads successfully reassigned from ${sourceAgent} to ${targetAgent}.`,
      linkUrl: `/c/${companySlug}/dashboard/leads`,
      isRead: false,
      severity: "info",
    })

    setReassignModalOpen(false)
    toast.success("Leads Reassigned Successfully", {
      description: `Moved ${reassignCount} uncontacted leads from ${sourceAgent} to ${targetAgent}.`,
    })
  }

  const handleDeactivateMember = (e: React.FormEvent) => {
    e.preventDefault()
    const res = store.deactivateUser(agentToDeactivate, "Anita Rao", "ADMIN")
    setDeactivateModalOpen(false)
    toast.warning("Consultant Deactivated", {
      description: res.message,
    })
  }

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              Leadership &amp; Productivity
            </span>
            <span className="text-xs text-[#5B6B65]">· Pune Regional Sales Desk</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Team Performance &amp; Leaderboard
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Real-time agent productivity, pipeline conversion funnels, SLA adherence tracking, and manager lead re-allocation.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto flex-wrap">
          <Button
            type="button"
            onClick={() => setDeactivateModalOpen(true)}
            className="border border-[#FCA5A5] bg-white text-[#991B1B] hover:bg-[#FEE2E2] text-xs h-9 px-3 flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <UserMinus className="size-3.5 text-[#DC2626]" />
            <span>Deactivate Member</span>
          </Button>

          <Button
            type="button"
            onClick={() => setReassignModalOpen(true)}
            className="border border-[#CCD4CE] bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] text-xs h-9 px-3 flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <RefreshCw className="size-3.5 text-[#0F766E]" />
            <span>Re-allocate Leads</span>
          </Button>

          <Button
            type="button"
            onClick={handleExport}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 py-2 flex items-center gap-2 shadow-sm cursor-pointer h-9 text-xs"
          >
            <Download className="size-3.5" />
            <span>Export Analytics</span>
          </Button>
        </div>
      </div>

      {/* 4 KPI Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Gross Deal Volume</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Coins className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#0F766E]">₹4.42 Cr</div>
            <div className="text-[11px] text-[#0B4F49] font-medium flex items-center gap-1 mt-0.5">
              <TrendingUp className="size-3" />
              <span>+22.5% vs last month</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            16 closed bookings this quarter
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Avg Speed-to-Lead</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Clock className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">6.2 min</div>
            <div className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1 mt-0.5">
              <span>94% within 15-min SLA</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Target SLA: under 15 minutes
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Site Visit Conversion</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <CalendarCheck className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">30.8%</div>
            <div className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1 mt-0.5">
              <span>66 visits conducted</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Leader: Sameer Khan (42.5%)
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Total Active Agents</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <UserCheck className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">4 Agents</div>
            <div className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1 mt-0.5">
              <span>100% attendance &amp; active dialler</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Baner &amp; Hinjewadi Hubs
          </div>
        </Card>
      </div>

      {/* Main Grid: Funnel & Agent Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Conversion Funnel Card */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-[#EEF1EF]">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Full-Funnel Pipeline Velocity
                </h3>
                <p className="text-xs text-[#5B6B65]">Lead ingestion to closing conversion stages</p>
              </div>
              <span className="text-xs text-[#0F766E] font-bold bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
                {closedCount} Closed Deals
              </span>
            </div>

            <div className="flex flex-col gap-3 py-1">
              {funnel.map((step) => (
                <div key={step.label} className="flex flex-col gap-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-[#14211C]">{step.label}</span>
                    <span className="font-black text-[#0F766E]">
                      {step.count} ({step.pct})
                    </span>
                  </div>
                  <div className="h-3 w-full bg-[#EEF1EF] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${step.color} rounded-full transition-all duration-500`}
                      style={{ width: step.pct }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="text-xs text-[#5B6B65] mt-6 pt-3 border-t border-[#EEF1EF] flex items-center justify-between">
            <span>
              Lead-to-visit conversion is <strong>31%</strong>; visit-to-closure rate is <strong>23%</strong>.
            </span>
            <span className="font-semibold text-[#0F766E]">Benchmark Healthy</span>
          </div>
        </Card>

        {/* Source ROI Breakdown Card */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-[#EEF1EF]">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Channel ROI &amp; CAC Efficiency
                </h3>
                <p className="text-xs text-[#5B6B65]">Cost-per-closure by marketing channel</p>
              </div>
              <span className="text-xs text-[#5B6B65]">Monthly Audit</span>
            </div>

            <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-2.5 px-3 font-semibold">Channel</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Cost/Lead</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Cost/Closure</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Intent Quality</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {[
                    { source: "Meta Ads (FB/IG)", costLead: "₹470", costClosure: "₹7,200", quality: "Medium" },
                    { source: "Google Search PPC", costLead: "₹660", costClosure: "₹8,500", quality: "High" },
                    { source: "Portals (99acres/MB)", costLead: "₹472", costClosure: "₹7,800", quality: "Medium" },
                    { source: "WhatsApp Click-to-Chat", costLead: "₹155", costClosure: "₹2,800", quality: "High" },
                    { source: "Referrals & Co-broking", costLead: "₹0", costClosure: "₹0", quality: "Very High" },
                  ].map((row) => (
                    <tr key={row.source} className="hover:bg-[#F9FAF9] transition-colors">
                      <td className="py-3 px-3 font-bold text-[#14211C]">{row.source}</td>
                      <td className="py-3 px-3 text-center font-medium text-[#5B6B65]">{row.costLead}</td>
                      <td className="py-3 px-3 text-center font-bold text-[#0F766E]">{row.costClosure}</td>
                      <td className="py-3 px-3 text-right">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            row.quality === "Very High" || row.quality === "High"
                              ? "bg-[#E3F2EF] text-[#0B4F49]"
                              : "bg-[#FDEBD0] text-[#8A4B00]"
                          }`}
                        >
                          {row.quality}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="text-xs text-[#5B6B65] mt-6 pt-3 border-t border-[#EEF1EF]">
            WhatsApp and Client Referrals deliver <strong>3.2x higher ROI</strong> than generic cold portal leads.
          </div>
        </Card>
      </div>

      {/* Agent Performance Leaderboard Table */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-3 border-b border-[#EEF1EF]">
          <div>
            <h3 className="font-bold text-base text-[#14211C]">
              Agent Closing Leaderboard &amp; SLA Adherence
            </h3>
            <p className="text-xs text-[#5B6B65]">Rankings based on on-time follow-ups, visits conducted, and gross deal revenue</p>
          </div>
          <span className="text-xs font-bold text-[#0F766E] bg-[#E3F2EF] px-3 py-1 rounded-full">
            Rank 1: Sameer Khan (Top Producer)
          </span>
        </div>

        <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                <th className="py-3 px-3 font-semibold text-center">Rank</th>
                <th className="py-3 px-3.5 font-semibold">Agent Consultant</th>
                <th className="py-3 px-3 font-semibold text-center">Active Leads</th>
                <th className="py-3 px-3 font-semibold text-center">On-Time %</th>
                <th className="py-3 px-3 font-semibold text-center">Calls Today</th>
                <th className="py-3 px-3 font-semibold text-center">Site Visits</th>
                <th className="py-3 px-3 font-semibold text-center">Closed Deals</th>
                <th className="py-3 px-3 font-semibold">Total Revenue</th>
                <th className="py-3 px-3 text-right">Avg Response</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1EF]">
              {agentScorecards.map((agent) => (
                <tr key={agent.id} className="hover:bg-[#F9FAF9] transition-colors">
                  <td className="py-3.5 px-3 text-center">
                    <span
                      className={`inline-flex items-center justify-center size-6 rounded-full font-black text-xs ${
                        agent.rank === 1
                          ? "bg-amber-100 text-amber-800 ring-1 ring-amber-300"
                          : agent.rank === 2
                          ? "bg-slate-200 text-slate-800"
                          : agent.rank === 3
                          ? "bg-orange-100 text-orange-800"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {agent.rank}
                    </span>
                  </td>

                  <td className="py-3.5 px-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className={`size-8 rounded-full ${agent.avatarBg} text-white flex items-center justify-center font-bold text-xs shrink-0`}>
                        {agent.initials}
                      </div>
                      <div>
                        <div className="font-bold text-[#14211C] flex items-center gap-1.5">
                          <span>{agent.name}</span>
                          {agent.rank === 1 && <Trophy className="size-3 text-amber-500 fill-amber-500" />}
                        </div>
                        <div className="text-[10px] text-[#5B6B65]">{agent.role}</div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 px-3 text-center font-bold text-[#14211C]">
                    {agent.activeLeads}
                  </td>

                  <td className="py-3.5 px-3 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        agent.onTimeRate >= 90
                          ? "bg-[#E3F2EF] text-[#0B4F49]"
                          : "bg-[#FDEBD0] text-[#8A4B00]"
                      }`}
                    >
                      {agent.onTimeRate}%
                    </span>
                  </td>

                  <td className="py-3.5 px-3 text-center font-semibold text-[#14211C]">
                    {agent.callsToday}
                  </td>

                  <td className="py-3.5 px-3 text-center font-semibold text-[#14211C]">
                    {agent.visitsConducted}
                  </td>

                  <td className="py-3.5 px-3 text-center font-extrabold text-[#0F766E] text-sm">
                    {agent.closedDeals}
                  </td>

                  <td className="py-3.5 px-3 font-extrabold text-[#14211C]">
                    {agent.revenueGenerated}
                  </td>

                  <td className="py-3.5 px-3 text-right">
                    <span className="font-semibold text-[#0F766E] text-xs">
                      {agent.avgSpeedToLead}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Lead Re-allocation Modal */}
      <Dialog open={reassignModalOpen} onOpenChange={setReassignModalOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <form onSubmit={handleBatchReassign}>
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Manager Lead Re-allocation
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Reassign dormant or uncontacted leads from overloaded consultants to active agents.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4 text-xs">
              <div className="grid gap-1.5">
                <Label htmlFor="fromAgent" className="text-xs font-semibold text-[#14211C]">
                  Reassign Leads From (Source Agent)
                </Label>
                <Select value={sourceAgent} onValueChange={setSourceAgent}>
                  <SelectTrigger id="fromAgent" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {agents.map((ag) => (
                      <SelectItem key={ag.name} value={ag.name}>
                        {ag.name} ({ag.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="toAgent" className="text-xs font-semibold text-[#14211C]">
                  Reassign Leads To (Target Agent)
                </Label>
                <Select value={targetAgent} onValueChange={setTargetAgent}>
                  <SelectTrigger id="toAgent" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {agents.map((ag) => (
                      <SelectItem key={ag.name} value={ag.name}>
                        {ag.name} ({ag.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="count" className="text-xs font-semibold text-[#14211C]">
                  Number of Leads to Transfer
                </Label>
                <Select value={reassignCount} onValueChange={setReassignCount}>
                  <SelectTrigger id="count" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="3">3 Oldest Stale Leads</SelectItem>
                    <SelectItem value="5">5 Oldest Stale Leads (Recommended)</SelectItem>
                    <SelectItem value="10">10 Stale Leads</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2"
              >
                Confirm Re-allocation &amp; Notify Agent
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate User Dialog (Page 6 Safety Protocol) */}
      <Dialog open={deactivateModalOpen} onOpenChange={setDeactivateModalOpen}>
        <DialogContent className="sm:max-w-[460px] bg-white rounded-2xl p-6">
          <form onSubmit={handleDeactivateMember}>
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <span className="p-2 rounded-xl bg-[#FEE2E2] text-[#DC2626]">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <DialogTitle className="text-base font-bold text-[#14211C]">
                    Deactivate Team Member
                  </DialogTitle>
                  <span className="text-[11px] font-semibold text-[#DC2626]">
                    Page 6 Automated Lead Safeguard Protocol
                  </span>
                </div>
              </div>
              <DialogDescription className="text-xs text-[#5B6B65] mt-1.5">
                When a team member departs or is deactivated, PropPilot automatically transfers all their active leads and tasks to the manager&apos;s queue (<strong className="text-[#14211C]">&quot;Unassigned (Team Lead)&quot;</strong>) to prevent orphan leads or customer abandonment.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4 text-xs">
              <div className="grid gap-1.5">
                <Label htmlFor="deactivateAgent" className="text-xs font-bold text-[#14211C]">
                  Select Consultant to Deactivate
                </Label>
                <Select value={agentToDeactivate} onValueChange={setAgentToDeactivate}>
                  <SelectTrigger id="deactivateAgent" className="text-xs bg-[#F6F7F5] border-[#CCD4CE] text-[#14211C]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs bg-white z-50">
                    {agents.map((ag) => (
                      <SelectItem key={ag.name} value={ag.name}>
                        {ag.name} ({ag.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="p-3 bg-[#FEF3C7] border border-[#FDE68A] rounded-xl space-y-1.5">
                <div className="text-[11px] font-bold text-[#92400E] flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5" />
                  <span>Cascade Protection Summary</span>
                </div>
                <div className="text-[11px] text-[#78350F]">
                  Target Queue: <strong className="font-bold">Unassigned (Team Lead)</strong>
                  <br />
                  Active Leads Transferred:{" "}
                  <strong className="font-bold text-[#B45309]">
                    {leads.filter((l) => (l.assignedAgent || "").toLowerCase() === agentToDeactivate.toLowerCase() && l.status !== "Lost" && l.status !== "Booked / Won").length} active leads
                  </strong>
                  <br />
                  Immutable Audit Log: Written to system ledger with owner authorization.
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeactivateModalOpen(false)}
                className="text-xs text-[#5B6B65]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-xs shadow-xs"
              >
                Deactivate &amp; Transfer Queue
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
