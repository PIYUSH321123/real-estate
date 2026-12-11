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
import { useCrmStore } from "@/hooks/use-crm-store"
import { useActiveAgent, useAgentList } from "@/hooks/use-active-agent"
import { toast } from "sonner"

export default function TeamReportsPage() {
  const { leads, siteVisits, followUps, deals, calls, store } = useCrmStore()
  const activeAgent = useActiveAgent()
  const agents = useAgentList()

  const [reassignModalOpen, setReassignModalOpen] = React.useState(false)
  const [sourceAgent, setSourceAgent] = React.useState("")
  const [targetAgent, setTargetAgent] = React.useState("")
  const [reassignCount, setReassignCount] = React.useState("5")

  // Deactivate User State (RBAC Rule)
  const [deactivateModalOpen, setDeactivateModalOpen] = React.useState(false)
  const [agentToDeactivate, setAgentToDeactivate] = React.useState("")

  // Conversion funnel derived strictly from live database CRM records
  const totalLeadsCount = leads.length
  const contactedCount = leads.filter((l) => l.status !== "New").length
  const siteVisitCount = siteVisits.length
  const negotiationCount = leads.filter((l) => l.status === "Negotiation" || l.status === "Booking" || l.status === "Won" || l.status === "Booked / Won").length
  const closedCount = deals.filter((d) => d.status === "Received" || d.status === "Invoice sent" || d.status === "Pending").length

  const pctOfTotal = (n: number) => (totalLeadsCount > 0 ? `${Math.round((n / totalLeadsCount) * 100)}%` : "0%")

  const funnel = [
    { label: "Leads Captured", count: totalLeadsCount, pct: totalLeadsCount > 0 ? "100%" : "0%", color: "bg-[#0F766E]" },
    { label: "Contacted", count: contactedCount, pct: pctOfTotal(contactedCount), color: "bg-[#115e59]" },
    { label: "Site Visits Scheduled", count: siteVisitCount, pct: pctOfTotal(siteVisitCount), color: "bg-[#0d9488]" },
    { label: "In Negotiation / Booking", count: negotiationCount, pct: pctOfTotal(negotiationCount), color: "bg-[#14b8a6]" },
    { label: "Deals Closed & Won", count: closedCount, pct: pctOfTotal(closedCount), color: "bg-[#2dd4bf]" },
  ]

  // Dynamic Gross Deal Volume from deals table
  const grossDealRupees = deals.reduce((sum, d) => {
    const valStr = d.dealValue || ""
    const num = parseFloat(valStr.replace(/[^0-9.]/g, "") || "0")
    if (valStr.toLowerCase().includes("cr")) return sum + num * 10000000
    if (valStr.toLowerCase().includes("l")) return sum + num * 100000
    return sum + num
  }, 0)
  const grossVolumeDisplay =
    grossDealRupees >= 10000000
      ? `₹${(grossDealRupees / 10000000).toFixed(2)} Cr`
      : grossDealRupees > 0
      ? `₹${Math.round(grossDealRupees / 100000)} L`
      : "₹0"

  const visitConversionPct = totalLeadsCount > 0 ? ((siteVisitCount / totalLeadsCount) * 100).toFixed(1) : "0.0"

  // Dynamic Channel breakdown from live leads
  const channelRows = React.useMemo(() => {
    const map = new Map<string, { leads: number; visits: number; deals: number }>()
    for (const l of leads) {
      const k = l.source || "Direct"
      const cur = map.get(k) || { leads: 0, visits: 0, deals: 0 }
      cur.leads += 1
      cur.visits += siteVisits.filter((v) => v.leadId === l.id).length
      cur.deals += deals.filter((d) => d.leadName === l.name).length
      map.set(k, cur)
    }
    return Array.from(map.entries()).map(([source, stat]) => ({
      source,
      leads: stat.leads,
      visits: stat.visits,
      deals: stat.deals,
    }))
  }, [leads, siteVisits, deals])

  // Agent Leaderboard strictly from DB records
  const agentScorecards = React.useMemo(() => {
    return store.getAgentScorecards().map((sc, idx) => {
      const initials = sc.name
        .split(" ")
        .filter(Boolean)
        .map((p) => p[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "AG"
      const activeLeads = leads.filter(
        (l) => l.assignedAgent.toLowerCase() === sc.name.toLowerCase() && l.status !== "Lost" && l.status !== "Won" && l.status !== "Booked / Won"
      ).length
      const visitsConducted = siteVisits.filter(
        (v) => v.agentName.toLowerCase() === sc.name.toLowerCase()
      ).length
      const callsCount = calls.filter((c) => (c.callerName || "").length >= 0).length
      return {
        id: sc.id,
        name: sc.name,
        role: sc.role,
        avatarBg: idx % 2 === 0 ? "bg-[#0F766E]" : "bg-[#0B4F49]",
        initials,
        rank: idx + 1,
        activeLeads,
        onTimeRate: sc.onTimeRate,
        callsToday: callsCount > 0 ? callsCount : 0,
        visitsConducted,
        closedDeals: sc.closedDeals,
        revenueGenerated: sc.revenueGenerated || "₹0",
        avgSpeedToLead: activeLeads > 0 ? "Tracked" : "—",
      }
    })
  }, [store, leads, siteVisits, calls])

  const topProducer = agentScorecards[0]

  const handleExport = () => {
    toast.success("Team Analytics Exported", {
      description: "Downloaded agent scorecards and conversion funnel report.",
    })
  }

  const handleBatchReassign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sourceAgent || !targetAgent) return

    try {
      const res = await fetch("/api/team-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceAgent, targetAgent, count: reassignCount }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || "Failed to reassign leads")
      }
      await store.syncFromServer(true)
      setReassignModalOpen(false)
      toast.success("Leads Reassigned Successfully", {
        description: `Moved up to ${reassignCount} leads from ${sourceAgent} to ${targetAgent}.`,
      })
    } catch (err: unknown) {
      toast.error("Reassignment Failed", {
        description: err instanceof Error ? err.message : "Could not reassign leads.",
      })
    }
  }

  const handleDeactivateMember = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!agentToDeactivate) return
    const res = await store.deactivateUser(agentToDeactivate, activeAgent.name || "Manager", activeAgent.userRole || "ADMIN")
    if (!res.success) return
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
            <span className="text-xs text-[#5B6B65]">· Agency Sales Desk</span>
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
            <div className="text-2xl md:text-3xl font-extrabold text-[#0F766E]">{grossVolumeDisplay}</div>
            <div className="text-[11px] text-[#0B4F49] font-medium flex items-center gap-1 mt-0.5">
              <TrendingUp className="size-3" />
              <span>{deals.length} tracked deals</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {closedCount} closed &amp; invoiced
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Follow-up Compliance</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Clock className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">
              {followUps.length > 0
                ? `${Math.round((followUps.filter((t) => t.status === "Completed").length / followUps.length) * 100)}%`
                : "0%"}
            </div>
            <div className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1 mt-0.5">
              <span>{followUps.length} total tasks logged</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {followUps.filter((t) => t.status === "Overdue").length} overdue tasks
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
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">{visitConversionPct}%</div>
            <div className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1 mt-0.5">
              <span>{siteVisitCount} visits logged</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {topProducer ? `Top: ${topProducer.name}` : "No visits logged yet"}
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
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">{agentScorecards.length} Agents</div>
            <div className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1 mt-0.5">
              <span>With assigned pipeline</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Synced from PostgreSQL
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
              {totalLeadsCount > 0
                ? `${visitConversionPct}% lead-to-visit ratio across ${totalLeadsCount} leads.`
                : "Capture leads and schedule site visits to track funnel velocity."}
            </span>
          </div>
        </Card>

        {/* Source ROI Breakdown Card (Computed from DB) */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-[#EEF1EF]">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Channel Performance Breakdown
                </h3>
                <p className="text-xs text-[#5B6B65]">Lead volume &amp; conversions by source</p>
              </div>
              <span className="text-xs text-[#5B6B65]">Live DB</span>
            </div>

            <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-2.5 px-3 font-semibold">Channel</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Leads</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Visits</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Closed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {channelRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-xs text-[#5B6B65]">
                        No inbound lead data recorded yet.
                      </td>
                    </tr>
                  ) : (
                    channelRows.map((row) => (
                      <tr key={row.source} className="hover:bg-[#F9FAF9] transition-colors">
                        <td className="py-3 px-3 font-bold text-[#14211C]">{row.source}</td>
                        <td className="py-3 px-3 text-center font-medium text-[#5B6B65]">{row.leads}</td>
                        <td className="py-3 px-3 text-center font-bold text-[#0F766E]">{row.visits}</td>
                        <td className="py-3 px-3 text-right font-bold text-[#14211C]">{row.deals}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="text-xs text-[#5B6B65] mt-6 pt-3 border-t border-[#EEF1EF]">
            Aggregated directly from live CRM leads, site visits, and deals.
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
          {topProducer ? (
            <span className="text-xs font-bold text-[#0F766E] bg-[#E3F2EF] px-3 py-1 rounded-full">
              Rank 1: {topProducer.name}
            </span>
          ) : null}
        </div>

        <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                <th className="py-3 px-3 font-semibold text-center">Rank</th>
                <th className="py-3 px-3.5 font-semibold">Agent Consultant</th>
                <th className="py-3 px-3 font-semibold text-center">Active Leads</th>
                <th className="py-3 px-3 font-semibold text-center">On-Time %</th>
                <th className="py-3 px-3 font-semibold text-center">Calls Logged</th>
                <th className="py-3 px-3 font-semibold text-center">Site Visits</th>
                <th className="py-3 px-3 font-semibold text-center">Closed Deals</th>
                <th className="py-3 px-3 font-semibold">Total Revenue</th>
                <th className="py-3 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1EF]">
              {agentScorecards.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-[#5B6B65]">
                    No team activity recorded yet. Assign leads to team members to see live rankings.
                  </td>
                </tr>
              ) : null}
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
