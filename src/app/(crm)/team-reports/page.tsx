"use client"

import * as React from "react"
import {
  AlertTriangle,
  CalendarCheck,
  Clock,
  Coins,
  Download,
  Info,
  RefreshCw,
  RotateCcw,
  TrendingUp,
  Trophy,
  UserCheck,
  UserMinus,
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
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useCrmStore } from "@/hooks/use-crm-store"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { toast } from "sonner"
import { SITE_CONFIG, getBrandExportSlug } from "@/config/site-config"
import { ConfirmActionDialog } from "@/components/ui/confirm-dialog"

type DateRangeKey = "today" | "7d" | "30d" | "quarter"

interface TeamReportSummary {
  grossVolumeDisplay: string
  trackedDealsCount: number
  closedDealsCount: number
  followUpCompliancePct: number | null
  onTimeTasksCount: number
  dueTasksCount: number
  overdueTasksCount: number
  siteVisitConversionPct: number | null
  siteVisitsCount: number
  totalLeadsCount: number
  activePipelineLeadsCount: number
  activeAgentsCount: number
  activeAgentsRule: string
}

interface FunnelStage {
  label: string
  count: number
  pct: number | null
}

interface ChannelRow {
  source: string
  spend: string
  leads: number
  cpl: string
  visits: number
  deals: number
  revenue: string
  roi: string
}

interface LeaderboardRow {
  id: string
  name: string
  role: string
  isActive: boolean
  activeLeads: number
  openLeadsTotal: number
  callsLogged: number
  siteVisits: number
  dealsClosed: number
  revenueGenerated: string
  slaAdherence: number | null
  dueTasksCount: number
  rank: number
}

interface InactiveMemberRow {
  id: string
  name: string
  role: string
  deactivatedAt: string | null
  openLeadsTotal: number
}

interface TeamReportPayload {
  success: boolean
  scope: "team" | "self"
  range: DateRangeKey
  rangeLabel: string
  summary: TeamReportSummary
  funnel: FunnelStage[]
  agentLeaderboard: LeaderboardRow[]
  inactiveMembers: InactiveMemberRow[]
  channelsROI: ChannelRow[]
}

const RANGE_OPTIONS: Array<{ key: DateRangeKey; label: string }> = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 Days" },
  { key: "30d", label: "30 Days" },
  { key: "quarter", label: "Quarter" },
]

const EMPTY_SUMMARY: TeamReportSummary = {
  grossVolumeDisplay: "—",
  trackedDealsCount: 0,
  closedDealsCount: 0,
  followUpCompliancePct: null,
  onTimeTasksCount: 0,
  dueTasksCount: 0,
  overdueTasksCount: 0,
  siteVisitConversionPct: null,
  siteVisitsCount: 0,
  totalLeadsCount: 0,
  activePipelineLeadsCount: 0,
  activeAgentsCount: 0,
  activeAgentsRule:
    "Active users (isActive = true) in workspace with sales-facing roles (ADMIN, SALES_MANAGER, SALES_AGENT)",
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export default function TeamReportsPage() {
  const { store } = useCrmStore()
  const activeAgent = useActiveAgent()

  const normalizedRole = String(activeAgent.role || "").toUpperCase()
  const isAdmin = normalizedRole === "ADMIN"
  const canManageTeam = normalizedRole === "ADMIN" || normalizedRole === "SALES_MANAGER"

  // Server data + filters
  const [range, setRange] = React.useState<DateRangeKey>("30d")
  const [report, setReport] = React.useState<TeamReportPayload | null>(null)
  const [isLoading, setIsLoading] = React.useState<boolean>(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = React.useState<number>(0)

  // Selected leaderboard row (required for Deactivate & Re-allocate)
  const [selectedAgentId, setSelectedAgentId] = React.useState<string | null>(null)

  // Re-allocate leads modal state (also supports re-allocating from a deactivated user)
  const [reassignModalOpen, setReassignModalOpen] = React.useState<boolean>(false)
  const [reassignSourceId, setReassignSourceId] = React.useState<string>("")
  const [reassignTargetId, setReassignTargetId] = React.useState<string>("")
  const [reassignCount, setReassignCount] = React.useState<string>("5")
  const [reassignConfirmOpen, setReassignConfirmOpen] = React.useState<boolean>(false)
  const [isReassigning, setIsReassigning] = React.useState<boolean>(false)

  // Deactivate / Reactivate state
  const [deactivateConfirmOpen, setDeactivateConfirmOpen] = React.useState<boolean>(false)
  const [isDeactivating, setIsDeactivating] = React.useState<boolean>(false)
  const [pendingReactivate, setPendingReactivate] =
    React.useState<InactiveMemberRow | null>(null)
  const [isReactivating, setIsReactivating] = React.useState<boolean>(false)

  // Export Analytics Confirm State
  const [exportConfirmOpen, setExportConfirmOpen] = React.useState<boolean>(false)
  const [isExporting, setIsExporting] = React.useState<boolean>(false)

  React.useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/team-reports?range=${range}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(body?.error || `Failed to load team performance (${res.status})`)
        }
        return body as TeamReportPayload
      })
      .then((payload) => {
        setReport(payload)
        setLoadError(null)
        setSelectedAgentId((prev) =>
          prev && payload.agentLeaderboard.some((row) => row.id === prev) ? prev : null
        )
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setLoadError(
          err instanceof Error ? err.message : "Failed to load team performance."
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => controller.abort()
  }, [range, reloadNonce])

  const triggerReload = () => {
    setIsLoading(true)
    setLoadError(null)
    setReloadNonce((n) => n + 1)
  }

  const handleRangeChange = (nextRange: DateRangeKey) => {
    if (nextRange === range) return
    setIsLoading(true)
    setRange(nextRange)
  }

  const summary = report?.summary || EMPTY_SUMMARY
  const funnel = report?.funnel || []
  const leaderboard = React.useMemo(
    () => report?.agentLeaderboard || [],
    [report]
  )
  const inactiveMembers = React.useMemo(
    () => report?.inactiveMembers || [],
    [report]
  )
  const channelRows = report?.channelsROI || []
  const isSelfScope = report?.scope === "self"

  const selectedMember = React.useMemo(
    () => leaderboard.find((row) => row.id === selectedAgentId) || null,
    [leaderboard, selectedAgentId]
  )

  const allReassignSources = React.useMemo(
    () => [
      ...leaderboard.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        openLeadsTotal: m.openLeadsTotal,
        isActive: true,
      })),
      ...inactiveMembers.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        openLeadsTotal: m.openLeadsTotal,
        isActive: false,
      })),
    ],
    [leaderboard, inactiveMembers]
  )

  const activeTargetCandidates = React.useMemo(
    () => leaderboard.filter((m) => m.isActive && m.id !== reassignSourceId),
    [leaderboard, reassignSourceId]
  )

  const selectedSourceObj = allReassignSources.find((s) => s.id === reassignSourceId) || null
  const requestedCountNum =
    reassignCount === "all"
      ? Math.min(100, Math.max(1, selectedSourceObj?.openLeadsTotal || 1))
      : Number.parseInt(reassignCount, 10) || 5
  const previewMoveCount = selectedSourceObj
    ? Math.min(requestedCountNum, selectedSourceObj.openLeadsTotal)
    : 0

  const topProducer =
    leaderboard.find((a) => a.dealsClosed > 0 || a.activeLeads > 0) || null

  const openReallocateFromMember = (sourceId: string) => {
    setReassignSourceId(sourceId)
    const firstTarget = leaderboard.find((m) => m.isActive && m.id !== sourceId)
    setReassignTargetId(firstTarget?.id || "")
    setReassignCount("5")
    setReassignModalOpen(true)
  }

  const handleExport = async () => {
    if (!isAdmin || leaderboard.length === 0) return
    setIsExporting(true)
    try {
      const auditRes = await fetch("/api/audit/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exportType: "team_analytics_csv",
          recordCount: leaderboard.length,
          summary: `Exported ${leaderboard.length} agent scorecard(s) for ${report?.rangeLabel || range}`,
        }),
      })
      const auditBody = await auditRes.json().catch(() => ({}))
      if (!auditRes.ok) {
        toast.error(auditBody.error || "Export not permitted or rate-limited")
        return
      }
      const esc = (v: string | number | null | undefined) => {
        const s = String(v ?? "")
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      }
      const headers = [
        "Rank",
        "Agent Name",
        "Role",
        "Active Leads",
        "On-Time %",
        "Calls Logged",
        "Site Visits",
        "Closed Deals",
        "Revenue",
      ]
      const rows = leaderboard.map((a) =>
        [
          a.rank,
          a.name,
          a.role,
          a.activeLeads,
          a.slaAdherence === null ? "—" : `${a.slaAdherence}%`,
          a.callsLogged,
          a.siteVisits,
          a.dealsClosed,
          a.revenueGenerated,
        ]
          .map(esc)
          .join(",")
      )
      const csv = [headers.join(","), ...rows].join("\n")
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `${getBrandExportSlug()}-team-analytics-${range}-${new Date().toISOString().split("T")[0]}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      setExportConfirmOpen(false)
      toast.success("Team Analytics Exported", {
        description: `Downloaded ${pluralize(leaderboard.length, "scorecard", "scorecards")} (${report?.rangeLabel || range}) and recorded audit entry.`,
      })
    } catch {
      toast.error("Failed to export team analytics.")
    } finally {
      setIsExporting(false)
    }
  }

  const executeBatchReassign = async () => {
    if (!selectedSourceObj || !reassignTargetId) return
    const targetObj = leaderboard.find((m) => m.id === reassignTargetId)
    if (!targetObj) return

    setIsReassigning(true)
    try {
      const res = await fetch("/api/team-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceAgentId: selectedSourceObj.id,
          sourceAgent: selectedSourceObj.name,
          targetAgentId: targetObj.id,
          targetAgent: targetObj.name,
          count: Math.max(1, requestedCountNum),
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || "Failed to reassign leads")
      }
      await store.syncFromServer(true)
      setReassignConfirmOpen(false)
      setReassignModalOpen(false)
      triggerReload()
      toast.success("Leads Reassigned", {
        description:
          payload.message ||
          `Moved ${payload.reallocatedCount ?? 0} lead(s) to ${targetObj.name}.`,
      })
    } catch (err: unknown) {
      toast.error("Reassignment Failed", {
        description: err instanceof Error ? err.message : "Could not reassign leads.",
      })
    } finally {
      setIsReassigning(false)
    }
  }

  const executeDeactivateMember = async () => {
    if (!selectedMember) return
    setIsDeactivating(true)
    try {
      const res = await fetch(
        `/api/staff/${encodeURIComponent(selectedMember.id)}/deactivate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fallbackQueue: "Unassigned (Team Lead)" }),
        }
      )
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.error || "Failed to deactivate member.")
        return
      }
      setDeactivateConfirmOpen(false)
      setSelectedAgentId(null)
      await store.syncFromServer(true)
      triggerReload()
      toast.warning("Member Deactivated", {
        description: `Deactivated ${selectedMember.name} and moved ${body.reassignedCount ?? 0} open lead(s) to Unassigned (Team Lead).`,
      })
    } catch {
      toast.error("Network error while deactivating member.")
    } finally {
      setIsDeactivating(false)
    }
  }

  const executeReactivateMember = async () => {
    if (!pendingReactivate) return
    setIsReactivating(true)
    try {
      const res = await fetch(
        `/api/staff/${encodeURIComponent(pendingReactivate.id)}/reactivate`,
        {
          method: "POST",
        }
      )
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.error || "Failed to reactivate member.")
        return
      }
      const name = pendingReactivate.name
      setPendingReactivate(null)
      await store.syncFromServer(true)
      triggerReload()
      toast.success("Member Reactivated", {
        description: `${name} can sign in again and receive assigned leads.`,
      })
    } catch {
      toast.error("Network error while reactivating member.")
    } finally {
      setIsReactivating(false)
    }
  }

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              {isSelfScope ? "Personal Performance View" : "Leadership & Productivity"}
            </span>
            <span className="text-xs text-[#5B6B65]">
              · {report?.rangeLabel || "Last 30 Days"}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Team Performance &amp; Leaderboard
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Role-scoped pipeline velocity, SLA compliance, site visit conversion, and manager lead re-allocation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
          {/* Date Range Filter */}
          <div className="inline-flex rounded-lg border border-[#CCD4CE] bg-white p-0.5">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleRangeChange(opt.key)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  range === opt.key
                    ? "bg-[#0F766E] text-white"
                    : "text-[#5B6B65] hover:text-[#14211C]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            disabled={!isAdmin || !selectedMember || isDeactivating}
            onClick={() => setDeactivateConfirmOpen(true)}
            title={
              !isAdmin
                ? "Admin role required"
                : !selectedMember
                  ? "Select a row in the leaderboard first"
                  : `Deactivate ${selectedMember.name}`
            }
            className="border border-[#FCA5A5] bg-white text-[#991B1B] hover:bg-[#FEE2E2] text-xs h-9 px-3 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <UserMinus className="size-3.5 text-[#DC2626]" />
            <span>Deactivate Member</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={
              !canManageTeam ||
              !selectedMember ||
              leaderboard.filter((m) => m.isActive).length < 2
            }
            onClick={() => {
              if (selectedMember) openReallocateFromMember(selectedMember.id)
            }}
            title={
              !canManageTeam
                ? "Manager or Admin role required"
                : !selectedMember
                  ? "Select a row in the leaderboard first"
                  : "Re-allocate leads from selected consultant"
            }
            className="border border-[#CCD4CE] bg-white text-[#14211C] hover:bg-[#EEF1EF] text-xs h-9 px-3 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className="size-3.5 text-[#0F766E]" />
            <span>Re-allocate Leads</span>
          </Button>

          <Button
            type="button"
            disabled={!isAdmin || leaderboard.length === 0 || isExporting || isLoading}
            onClick={() => setExportConfirmOpen(true)}
            title={
              !isAdmin
                ? "Admin role required to export analytics"
                : leaderboard.length === 0
                  ? "No rows available to export"
                  : "Export scoped analytics as CSV"
            }
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-3.5 h-9 text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="size-3.5" />
            <span>Export Analytics</span>
          </Button>
        </div>
      </div>

      {/* Error State with Retry */}
      {loadError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-[#B91C1C]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={triggerReload}
            className="h-7 px-3 text-xs bg-white border-[#FECACA] text-[#B91C1C] cursor-pointer"
          >
            Retry
          </Button>
        </div>
      )}

      {/* 4 KPI Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Gross Deal Volume */}
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Gross Deal Volume</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Coins className="size-4" />
            </div>
          </div>
          <div className="my-2">
            {isLoading ? (
              <div className="h-8 w-24 bg-[#EEF1EF] animate-pulse rounded" />
            ) : (
              <div className="text-2xl md:text-3xl font-extrabold text-[#0F766E]">
                {summary.grossVolumeDisplay}
              </div>
            )}
            <div className="text-[11px] text-[#0B4F49] font-medium flex items-center gap-1 mt-0.5">
              <TrendingUp className="size-3" />
              <span>{pluralize(summary.trackedDealsCount, "tracked deal", "tracked deals")}</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {summary.closedDealsCount} closed &amp; invoiced
          </div>
        </Card>

        {/* Card 2: Follow-up Compliance with Formula Tooltip */}
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <span className="text-xs font-medium text-[#5B6B65]">
                Follow-up Compliance
              </span>
              <span
                title="Formula: (On-time completed tasks / Total due tasks in selected range) × 100. Displays — when 0 due tasks exist."
                className="text-[#5B6B65] hover:text-[#14211C] cursor-help"
              >
                <Info className="size-3.5" />
              </span>
            </div>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Clock className="size-4" />
            </div>
          </div>
          <div className="my-2">
            {isLoading ? (
              <div className="h-8 w-16 bg-[#EEF1EF] animate-pulse rounded" />
            ) : (
              <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">
                {summary.followUpCompliancePct !== null
                  ? `${summary.followUpCompliancePct}%`
                  : "—"}
              </div>
            )}
            <div className="text-[11px] text-[#0F766E] font-medium mt-0.5">
              {summary.dueTasksCount > 0
                ? `${summary.onTimeTasksCount} on-time of ${pluralize(summary.dueTasksCount, "due task", "due tasks")}`
                : "No due tasks in range"}
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {pluralize(summary.overdueTasksCount, "overdue task", "overdue tasks")}
          </div>
        </Card>

        {/* Card 3: Site Visit Conversion with Formula Tooltip */}
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <span className="text-xs font-medium text-[#5B6B65]">
                Site Visit Conversion
              </span>
              <span
                title="Formula: (Site visits logged in range / Leads captured in range) × 100. Displays — when 0 leads exist."
                className="text-[#5B6B65] hover:text-[#14211C] cursor-help"
              >
                <Info className="size-3.5" />
              </span>
            </div>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <CalendarCheck className="size-4" />
            </div>
          </div>
          <div className="my-2">
            {isLoading ? (
              <div className="h-8 w-16 bg-[#EEF1EF] animate-pulse rounded" />
            ) : (
              <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">
                {summary.siteVisitConversionPct !== null
                  ? `${summary.siteVisitConversionPct}%`
                  : "—"}
              </div>
            )}
            <div className="text-[11px] text-[#0F766E] font-medium mt-0.5">
              {pluralize(summary.siteVisitsCount, "visit logged", "visits logged")}
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {topProducer ? `Top: ${topProducer.name}` : "No conversion activity yet"}
          </div>
        </Card>

        {/* Card 4: Total Active Agents with Exact Rule Tooltip */}
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <span className="text-xs font-medium text-[#5B6B65]">
                Total Active Agents
              </span>
              <span
                title={`Formula: ${summary.activeAgentsRule}`}
                className="text-[#5B6B65] hover:text-[#14211C] cursor-help"
              >
                <Info className="size-3.5" />
              </span>
            </div>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <UserCheck className="size-4" />
            </div>
          </div>
          <div className="my-2">
            {isLoading ? (
              <div className="h-8 w-24 bg-[#EEF1EF] animate-pulse rounded" />
            ) : (
              <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">
                {pluralize(summary.activeAgentsCount, "agent", "agents")}
              </div>
            )}
            <div className="text-[11px] text-[#0F766E] font-medium mt-0.5">
              Active sales-facing seats (includes Admin)
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {pluralize(summary.activePipelineLeadsCount, "open lead", "open leads")} in pipeline
          </div>
        </Card>
      </div>

      {/* Main Grid: Funnel & Channel Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Conversion Funnel Card */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-[#EEF1EF]">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Full-Funnel Pipeline Velocity
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  Lead ingestion to closing stages ({report?.rangeLabel || "30 Days"})
                </p>
              </div>
              <span className="text-xs text-[#0F766E] font-bold bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
                {pluralize(summary.closedDealsCount, "Closed Deal", "Closed Deals")}
              </span>
            </div>

            {isLoading ? (
              <div className="space-y-3 py-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={`fskel-${i}`} className="h-6 bg-[#EEF1EF] animate-pulse rounded" />
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-3 py-1">
                {funnel.map((step, i) => {
                  const barColors = [
                    "bg-[#0F766E]",
                    "bg-[#115e59]",
                    "bg-[#0d9488]",
                    "bg-[#14b8a6]",
                    "bg-[#2dd4bf]",
                  ]
                  return (
                    <div key={step.label} className="flex flex-col gap-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-[#14211C]">{step.label}</span>
                        <span className="font-black text-[#0F766E]">
                          {step.pct === null
                            ? "—"
                            : `${step.count} (${step.pct}%)`}
                        </span>
                      </div>
                      <div className="h-3 w-full bg-[#EEF1EF] rounded-full overflow-hidden">
                        {step.pct !== null && step.pct > 0 ? (
                          <div
                            className={`h-full ${barColors[i] || "bg-[#0F766E]"} rounded-full transition-all duration-500`}
                            style={{ width: `${Math.min(100, step.pct)}%` }}
                          />
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="text-xs text-[#5B6B65] mt-6 pt-3 border-t border-[#EEF1EF]">
            {summary.totalLeadsCount > 0 && summary.siteVisitConversionPct !== null
              ? `${summary.siteVisitConversionPct}% lead-to-visit ratio across ${pluralize(summary.totalLeadsCount, "lead", "leads")}.`
              : "No lead activity recorded in this date range yet."}
          </div>
        </Card>

        {/* Channel Performance Breakdown */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-[#EEF1EF]">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Channel Performance Breakdown
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  {isSelfScope
                    ? "Your attributed leads & conversions by source"
                    : "Lead volume & conversions by source"}
                </p>
              </div>
              <span className="text-xs text-[#5B6B65]">By Source</span>
            </div>

            <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-2.5 px-3 font-semibold">Channel</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Leads</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Visits</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Deals</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {isLoading ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-3">
                        <div className="h-5 bg-[#EEF1EF] animate-pulse rounded w-full" />
                      </td>
                    </tr>
                  ) : channelRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[#5B6B65]">
                        No inbound lead data recorded for this period.
                      </td>
                    </tr>
                  ) : (
                    channelRows.map((row) => (
                      <tr key={row.source} className="hover:bg-[#F9FAF9] transition-colors">
                        <td className="py-3 px-3 font-bold text-[#14211C]">{row.source}</td>
                        <td className="py-3 px-3 text-center font-medium text-[#5B6B65]">
                          {row.leads}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-[#0F766E]">
                          {row.visits}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-[#14211C]">
                          {row.deals}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-[#14211C]">
                          {row.revenue}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="text-xs text-[#5B6B65] mt-6 pt-3 border-t border-[#EEF1EF]">
            Aggregated across selected date range ({report?.rangeLabel || "Last 30 Days"}).
          </div>
        </Card>
      </div>

      {/* Agent Performance Leaderboard Table (Selectable rows) */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-3 border-b border-[#EEF1EF]">
          <div>
            <h3 className="font-bold text-base text-[#14211C]">
              {isSelfScope
                ? "Your Performance Scorecard"
                : "Agent Closing Leaderboard & SLA Adherence"}
            </h3>
            <p className="text-xs text-[#5B6B65]">
              {isSelfScope
                ? "Showing your own activity and deal totals only"
                : "Select an active row to enable Deactivate Member or Re-allocate Leads."}
            </p>
          </div>
          {!isSelfScope && topProducer ? (
            <span className="text-xs font-bold text-[#0F766E] bg-[#E3F2EF] px-3 py-1 rounded-full">
              Rank 1: {topProducer.name}
            </span>
          ) : null}
        </div>

        <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                <th className="py-3 px-3 w-10 text-center font-semibold">Select</th>
                <th className="py-3 px-3 font-semibold text-center">Rank</th>
                <th className="py-3 px-3.5 font-semibold">Agent Consultant</th>
                <th className="py-3 px-3 font-semibold text-center">Active Leads</th>
                <th className="py-3 px-3 font-semibold text-center">On-Time %</th>
                <th className="py-3 px-3 font-semibold text-center">Calls Logged</th>
                <th className="py-3 px-3 font-semibold text-center">Site Visits</th>
                <th className="py-3 px-3 font-semibold text-center">Closed Deals</th>
                <th className="py-3 px-3 font-semibold text-right">Total Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1EF]">
              {isLoading &&
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={`lbskel-${idx}`}>
                    <td colSpan={9} className="py-3.5 px-3">
                      <div className="h-5 bg-[#EEF1EF] animate-pulse rounded w-full" />
                    </td>
                  </tr>
                ))}

              {!isLoading && leaderboard.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-[#5B6B65]">
                    No active team members found for this view.
                  </td>
                </tr>
              )}

              {!isLoading &&
                leaderboard.map((agent, idx) => {
                  const isSelected = selectedAgentId === agent.id
                  const initials =
                    agent.name
                      .split(" ")
                      .filter(Boolean)
                      .map((p) => p[0])
                      .join("")
                      .toUpperCase()
                      .slice(0, 2) || "AG"

                  return (
                    <tr
                      key={agent.id}
                      onClick={() =>
                        setSelectedAgentId((prev) =>
                          prev === agent.id ? null : agent.id
                        )
                      }
                      className={`cursor-pointer transition-colors ${
                        isSelected ? "bg-[#E3F2EF]/60" : "hover:bg-[#F9FAF9]"
                      }`}
                    >
                      <td
                        className="py-3.5 px-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          aria-label={`Select ${agent.name}`}
                          onChange={(e) =>
                            setSelectedAgentId(e.target.checked ? agent.id : null)
                          }
                          className="accent-[#0F766E] cursor-pointer"
                        />
                      </td>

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
                          <div
                            className={`size-8 rounded-full ${
                              idx % 2 === 0 ? "bg-[#0F766E]" : "bg-[#0B4F49]"
                            } text-white flex items-center justify-center font-bold text-xs shrink-0`}
                          >
                            {initials}
                          </div>
                          <div>
                            <div className="font-bold text-[#14211C] flex items-center gap-1.5">
                              <span>{agent.name}</span>
                              {!isSelfScope && agent.rank === 1 && agent.dealsClosed > 0 && (
                                <Trophy className="size-3 text-amber-500 fill-amber-500" />
                              )}
                            </div>
                            <div className="text-[10px] text-[#5B6B65]">
                              {agent.role} · {pluralize(agent.openLeadsTotal, "open lead", "open leads")}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-center font-bold text-[#14211C]">
                        {agent.activeLeads}
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            agent.slaAdherence === null
                              ? "bg-slate-100 text-slate-600"
                              : agent.slaAdherence >= 90
                                ? "bg-[#E3F2EF] text-[#0B4F49]"
                                : "bg-[#FDEBD0] text-[#8A4B00]"
                          }`}
                        >
                          {agent.slaAdherence === null ? "—" : `${agent.slaAdherence}%`}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-center font-semibold text-[#14211C]">
                        {agent.callsLogged}
                      </td>

                      <td className="py-3.5 px-3 text-center font-semibold text-[#14211C]">
                        {agent.siteVisits}
                      </td>

                      <td className="py-3.5 px-3 text-center font-extrabold text-[#0F766E] text-sm">
                        {agent.dealsClosed}
                      </td>

                      <td className="py-3.5 px-3 text-right font-extrabold text-[#14211C]">
                        {agent.revenueGenerated}
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Deactivated Team Members Section (Admin/Manager: Reactivate & Re-allocate remaining leads) */}
      {canManageTeam && inactiveMembers.length > 0 && (
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-[#14211C]">
                Deactivated Team Members ({inactiveMembers.length})
              </h3>
              <p className="text-xs text-[#5B6B65]">
                Deactivated users cannot sign in or receive new leads. Re-allocate any remaining leads or reactivate access below.
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#EEF1EF] border border-[#EEF1EF] rounded-lg">
            {inactiveMembers.map((member) => (
              <div
                key={member.id}
                className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-[#14211C]">{member.name}</div>
                  <div className="text-[11px] text-[#5B6B65]">
                    {member.role} · {pluralize(member.openLeadsTotal, "remaining open lead", "remaining open leads")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {member.openLeadsTotal > 0 && leaderboard.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openReallocateFromMember(member.id)}
                      className="h-7 px-2.5 text-xs border-[#CCD4CE] cursor-pointer"
                    >
                      <RefreshCw className="size-3 mr-1" />
                      Re-allocate Leads
                    </Button>
                  )}
                  {isAdmin && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setPendingReactivate(member)}
                      className="h-7 px-2.5 text-xs bg-[#0F766E] hover:bg-[#0d655e] text-white cursor-pointer"
                    >
                      <RotateCcw className="size-3 mr-1" />
                      Reactivate
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Lead Re-allocation Modal */}
      <Dialog open={reassignModalOpen} onOpenChange={setReassignModalOpen}>
        <DialogContent className="sm:max-w-[480px] bg-white border border-[#CCD4CE] text-[#14211C]">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (selectedSourceObj && reassignTargetId && previewMoveCount > 0) {
                setReassignConfirmOpen(true)
              }
            }}
          >
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Re-allocate Leads
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Move open leads from a selected active or deactivated consultant to an active team member inside an audited transaction.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4 text-xs">
              <div className="grid gap-1.5">
                <Label htmlFor="fromAgent" className="text-xs font-semibold text-[#14211C]">
                  Source Consultant
                </Label>
                <Select value={reassignSourceId} onValueChange={setReassignSourceId}>
                  <SelectTrigger id="fromAgent" className="text-xs bg-white border-[#CCD4CE]">
                    <SelectValue placeholder="Select source consultant" />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {allReassignSources.map((ag) => (
                      <SelectItem key={ag.id} value={ag.id}>
                        {ag.name} ({ag.isActive ? ag.role : `${ag.role} · Deactivated`}) —{" "}
                        {pluralize(ag.openLeadsTotal, "open lead", "open leads")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="toAgent" className="text-xs font-semibold text-[#14211C]">
                  Target Active Consultant
                </Label>
                <Select value={reassignTargetId} onValueChange={setReassignTargetId}>
                  <SelectTrigger id="toAgent" className="text-xs bg-white border-[#CCD4CE]">
                    <SelectValue placeholder="Select active target agent" />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {activeTargetCandidates.map((ag) => (
                      <SelectItem key={ag.id} value={ag.id}>
                        {ag.name} ({ag.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="count" className="text-xs font-semibold text-[#14211C]">
                  Max Leads to Move
                </Label>
                <Select value={reassignCount} onValueChange={setReassignCount}>
                  <SelectTrigger id="count" className="text-xs bg-white border-[#CCD4CE]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="3">Up to 3 oldest open leads</SelectItem>
                    <SelectItem value="5">Up to 5 oldest open leads</SelectItem>
                    <SelectItem value="10">Up to 10 oldest open leads</SelectItem>
                    <SelectItem value="25">Up to 25 oldest open leads</SelectItem>
                    <SelectItem value="all">All open leads (up to 100)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="p-3 rounded-lg bg-[#F1F8F6] border border-[#CFE3DE] text-xs text-[#14211C]">
                <strong>Preview:</strong>{" "}
                {selectedSourceObj ? (
                  <span>
                    Will move{" "}
                    <strong>{pluralize(previewMoveCount, "open lead", "open leads")}</strong>{" "}
                    (of {selectedSourceObj.openLeadsTotal} open) from{" "}
                    <strong>{selectedSourceObj.name}</strong>.
                  </span>
                ) : (
                  <span>Select a source consultant to preview lead count.</span>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                disabled={
                  !selectedSourceObj ||
                  !reassignTargetId ||
                  previewMoveCount === 0 ||
                  isReassigning
                }
                className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Review &amp; Confirm Transfer ({previewMoveCount})
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={exportConfirmOpen}
        onOpenChange={setExportConfirmOpen}
        title="Export Team Analytics CSV?"
        description={`This will log an admin audit entry and download ${pluralize(leaderboard.length, "team scorecard row", "team scorecard rows")} for ${report?.rangeLabel || range}.`}
        confirmLabel="Export CSV"
        busy={isExporting}
        onConfirm={handleExport}
      />

      <ConfirmActionDialog
        open={reassignConfirmOpen}
        onOpenChange={setReassignConfirmOpen}
        title="Confirm Lead Re-allocation?"
        description={`Transfer ${pluralize(previewMoveCount, "open lead", "open leads")} from "${selectedSourceObj?.name || ""}" to "${leaderboard.find((m) => m.id === reassignTargetId)?.name || ""}" inside an atomic transaction?`}
        confirmLabel={`Move ${previewMoveCount} Lead(s)`}
        busy={isReassigning}
        onConfirm={executeBatchReassign}
      />

      <ConfirmActionDialog
        open={deactivateConfirmOpen}
        onOpenChange={setDeactivateConfirmOpen}
        title="Deactivate Team Member?"
        description={
          selectedMember
            ? `Deactivate "${selectedMember.name}" (${SITE_CONFIG.brandName})? They will immediately lose session access, their ${pluralize(selectedMember.openLeadsTotal, "open lead", "open leads")} will move to "Unassigned (Team Lead)", and an AuditLog entry will be recorded.`
            : ""
        }
        confirmLabel="Deactivate Member"
        destructive
        busy={isDeactivating}
        onConfirm={executeDeactivateMember}
      />

      <ConfirmActionDialog
        open={Boolean(pendingReactivate)}
        onOpenChange={(open) => {
          if (!open) setPendingReactivate(null)
        }}
        title="Reactivate Team Member?"
        description={
          pendingReactivate
            ? `Restore active access for "${pendingReactivate.name}" (${pendingReactivate.role}) and write an AuditLog entry?`
            : ""
        }
        confirmLabel="Reactivate Member"
        busy={isReactivating}
        onConfirm={executeReactivateMember}
      />
    </div>
  )
}
