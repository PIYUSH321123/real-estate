"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { handleSmartCall } from "@/lib/utils/contact-actions"
import {
  Activity as ActivityIcon,
  AlertCircle,
  CalendarCheck,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  Info,
  Lock,
  MessageSquare,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Shield,
  TrendingUp,
  User,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { Skeleton } from "@/components/ui/skeleton"
import {
  ACTIVITY_KPI_TOOLTIPS,
  LOGGABLE_ACTIVITY_TYPES,
  LoggableActivityType,
} from "@/lib/services/activity-audit"

interface TimelineActivityRow {
  id: string
  leadId: string
  type: string
  title: string
  description: string
  operator: string
  createdAt: string
  lead: {
    id: string
    name: string
    locality: string
    status: string
    budgetDisplay: string
    phoneDisplay: string
    canDialDirectly: boolean
  }
}

interface SystemAuditRow {
  id: string
  entityType: string
  entityId: string
  action: string
  actorName: string
  actorRole: string
  changes: Record<string, unknown> | null
  createdAt: string
}

interface LeadOption {
  id: string
  name: string
  bhk: string
  locality: string
  status: string
}

interface AgentOption {
  id: string
  name: string
  role: string
}

interface ActivityAuditPayload {
  tab: "stream" | "audit"
  stats: {
    callsCount: number
    whatsappCount: number
    visitsCount: number
    stageChangesCount: number
    totalStreamInScope: number
    totalActivitiesMatched: number
    totalAuditMatched: number
  }
  activities: TimelineActivityRow[]
  auditLogs: SystemAuditRow[]
  nextCursor: string | null
  leads: LeadOption[]
  agents: AgentOption[]
  viewer: {
    role: string
    isAdmin: boolean
    canViewAllLeads: boolean
    canViewFullPhone: boolean
    canExport: boolean
    canLogActivity: boolean
  }
}

function getLocalDatetimeMax(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`
}

function ActivityManagementInner() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const activeTab = searchParams.get("tab") === "audit" ? "audit" : "stream"
  const typeParam = searchParams.get("type") || "all"
  const agentParam = searchParams.get("agent") || "all"
  const leadIdParam = searchParams.get("leadId") || "all"
  const fromParam = searchParams.get("from") || ""
  const toParam = searchParams.get("to") || ""
  const qParam = searchParams.get("q") || ""

  const [searchInput, setSearchInput] = React.useState(qParam)
  const [payload, setPayload] = React.useState<ActivityAuditPayload | null>(null)
  const [streamItems, setStreamItems] = React.useState<TimelineActivityRow[]>([])
  const [auditItems, setAuditItems] = React.useState<SystemAuditRow[]>([])
  const [nextCursor, setNextCursor] = React.useState<string | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [isLoadingMore, setIsLoadingMore] = React.useState(false)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = React.useState(0)

  // Log Activity modal
  const [logModalOpen, setLogModalOpen] = React.useState(false)
  const [selectedLeadId, setSelectedLeadId] = React.useState("")
  const [newType, setNewType] = React.useState<LoggableActivityType>("call")
  const [newTitle, setNewTitle] = React.useState("")
  const [newDescription, setNewDescription] = React.useState("")
  const [occurredAtLocal, setOccurredAtLocal] = React.useState<string>("")
  const [isSavingActivity, setIsSavingActivity] = React.useState(false)

  // Export CSV modal (Admin only, masked phones default)
  const [exportModalOpen, setExportModalOpen] = React.useState(false)
  const [includeFullPhones, setIncludeFullPhones] = React.useState(false)
  const [confirmUnmasked, setConfirmUnmasked] = React.useState(false)
  const [isExporting, setIsExporting] = React.useState(false)

  const updateUrlParams = React.useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString())
      for (const [k, v] of Object.entries(updates)) {
        if (!v || v === "all" || (k === "tab" && v === "stream")) {
          next.delete(k)
        } else {
          next.set(k, v)
        }
      }
      const qs = next.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [pathname, router, searchParams]
  )

  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== qParam) {
        updateUrlParams({ q: searchInput.trim() || null })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [qParam, searchInput, updateUrlParams])

  const buildQueryString = React.useCallback(
    (cursor?: string | null) => {
      const qs = new URLSearchParams()
      qs.set("tab", activeTab)
      if (typeParam !== "all") qs.set("type", typeParam)
      if (agentParam !== "all") qs.set("agent", agentParam)
      if (leadIdParam !== "all") qs.set("leadId", leadIdParam)
      if (fromParam) qs.set("from", fromParam)
      if (toParam) qs.set("to", toParam)
      if (qParam) qs.set("q", qParam)
      if (cursor) qs.set("cursor", cursor)
      qs.set("limit", "25")
      return qs.toString()
    },
    [activeTab, agentParam, fromParam, leadIdParam, qParam, toParam, typeParam]
  )

  React.useEffect(() => {
    let active = true
    const qs = buildQueryString(null)
    fetch(`/api/activity-audit?${qs}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json()
        if (!res.ok) throw new Error(json?.error || "Failed to load activity feed")
        return json as ActivityAuditPayload
      })
      .then((json) => {
        if (!active) return
        setPayload(json)
        setStreamItems(json.activities)
        setAuditItems(json.auditLogs)
        setNextCursor(json.nextCursor)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(err instanceof Error ? err.message : "Failed to load activity feed")
      })
      .finally(() => {
        if (!active) return
        setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [buildQueryString, reloadNonce])

  const triggerReload = () => {
    setIsLoading(true)
    setReloadNonce((n) => n + 1)
  }

  const handleResetAllFilters = () => {
    setSearchInput("")
    const keepTab = activeTab === "audit" ? "?tab=audit" : ""
    router.replace(`${pathname}${keepTab}`, { scroll: false })
  }

  const handleLoadMore = async () => {
    if (!nextCursor || isLoadingMore) return
    setIsLoadingMore(true)
    try {
      const qs = buildQueryString(nextCursor)
      const res = await fetch(`/api/activity-audit?${qs}`, { cache: "no-store" })
      const json = (await res.json()) as ActivityAuditPayload & { error?: string }
      if (!res.ok) throw new Error(json.error || "Failed to load more records")
      if (activeTab === "stream") {
        setStreamItems((prev) => [...prev, ...json.activities])
      } else {
        setAuditItems((prev) => [...prev, ...json.auditLogs])
      }
      setNextCursor(json.nextCursor)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load more rows")
    } finally {
      setIsLoadingMore(false)
    }
  }

  const openLogActivityModal = () => {
    setSelectedLeadId(leadIdParam !== "all" ? leadIdParam : "")
    setNewType("call")
    setNewTitle("")
    setNewDescription("")
    setOccurredAtLocal(getLocalDatetimeMax())
    setLogModalOpen(true)
  }

  const handleLogActivitySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLeadId) {
      toast.error("Select a CRM lead.")
      return
    }
    if (newTitle.trim().length < 2) {
      toast.error("Title must be at least 2 characters.")
      return
    }
    if (newDescription.trim().length < 2 || newDescription.trim().length > 1000) {
      toast.error("Notes must be between 2 and 1000 characters.")
      return
    }
    if (occurredAtLocal) {
      const dt = new Date(occurredAtLocal)
      if (Number.isNaN(dt.getTime()) || dt.getTime() > Date.now() + 2 * 60 * 1000) {
        toast.error("Activity date/time cannot be in the future.")
        return
      }
    }

    setIsSavingActivity(true)
    try {
      const occurredIso = occurredAtLocal
        ? new Date(occurredAtLocal).toISOString()
        : undefined
      const res = await fetch("/api/activity-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: selectedLeadId,
          type: newType,
          title: newTitle.trim(),
          description: newDescription.trim(),
          occurredAt: occurredIso,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Failed to log activity")
      setLogModalOpen(false)
      toast.success("Activity logged & written to AuditLog")
      triggerReload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save activity")
    } finally {
      setIsSavingActivity(false)
    }
  }

  const handleExportCsvSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (includeFullPhones && !confirmUnmasked) {
      toast.error("Confirm that you authorize exporting unmasked phone numbers.")
      return
    }
    setIsExporting(true)
    try {
      const res = await fetch("/api/activity-audit/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromParam || undefined,
          to: toParam || undefined,
          agent: agentParam !== "all" ? agentParam : undefined,
          includeFullPhones,
          confirmUnmasked,
        }),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson?.error || "Export failed")
      }
      const csvText = await res.text()
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      const disp = res.headers.get("Content-Disposition") || ""
      const match = disp.match(/filename="([^"]+)"/)
      link.download = match ? match[1] : `audit-log-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      setExportModalOpen(false)
      toast.success("Audit CSV exported & logged to AuditLog")
      triggerReload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed")
    } finally {
      setIsExporting(false)
    }
  }

  const stats = payload?.stats ?? {
    callsCount: 0,
    whatsappCount: 0,
    visitsCount: 0,
    stageChangesCount: 0,
    totalStreamInScope: 0,
    totalActivitiesMatched: 0,
    totalAuditMatched: 0,
  }
  const leads = payload?.leads ?? []
  const agents = payload?.agents ?? []
  const viewer = payload?.viewer ?? {
    role: "",
    isAdmin: false,
    canViewAllLeads: false,
    canViewFullPhone: false,
    canExport: false,
    canLogActivity: false,
  }

  const hasZeroRangeData = stats.totalStreamInScope === 0

  const getActivityBadge = (type: string) => {
    switch (type) {
      case "call":
        return {
          icon: PhoneCall,
          bg: "bg-blue-50 text-blue-700 border-blue-200",
          iconBg: "bg-blue-600 text-white",
          label: "Phone Call",
        }
      case "whatsapp":
        return {
          icon: MessageSquare,
          bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
          iconBg: "bg-emerald-600 text-white",
          label: "WhatsApp",
        }
      case "site_visit":
        return {
          icon: CalendarCheck,
          bg: "bg-amber-50 text-amber-700 border-amber-200",
          iconBg: "bg-amber-600 text-white",
          label: "Site Visit",
        }
      case "stage_change":
        return {
          icon: TrendingUp,
          bg: "bg-teal-50 text-teal-800 border-teal-200",
          iconBg: "bg-[#0F766E] text-white",
          label: "Stage Transition",
        }
      case "brochure_view":
        return {
          icon: FileText,
          bg: "bg-indigo-50 text-indigo-700 border-indigo-200",
          iconBg: "bg-indigo-600 text-white",
          label: "Brochure Viewed",
        }
      case "note":
      case "task":
        return {
          icon: FileCheck2,
          bg: "bg-purple-50 text-purple-700 border-purple-200",
          iconBg: "bg-purple-600 text-white",
          label: "Note / Task",
        }
      default:
        return {
          icon: ActivityIcon,
          bg: "bg-gray-50 text-gray-700 border-gray-200",
          iconBg: "bg-gray-600 text-white",
          label: type,
        }
    }
  }

  return (
    <TooltipProvider>
      <div className="flex-1 p-4 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E3F2EF] text-[#0F766E] border border-[#CFE3DE]">
                <Lock className="size-3.5" />
                Append-only activity log
              </span>
              <span className="text-xs text-[#5B6B65]">· PostgreSQL Event Trail</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              Activity Stream &amp; Audit Trail
            </h1>
            <p className="text-sm text-[#5B6B65] mt-0.5">
              Server-filtered client interactions and append-only system event logs scoped by tenant &amp; role.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {viewer.canExport && (
              <Button
                type="button"
                variant="outline"
                disabled={isExporting || isLoading}
                onClick={() => {
                  setIncludeFullPhones(false)
                  setConfirmUnmasked(false)
                  setExportModalOpen(true)
                }}
                className="bg-white text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] font-semibold text-xs h-9 px-3 flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <Download className="size-3.5" />
                <span>Export Audit CSV</span>
              </Button>
            )}

            {viewer.canLogActivity && (
              <Button
                type="button"
                onClick={openLogActivityModal}
                className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-3.5 flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <Plus className="size-4" />
                <span>Log Activity</span>
              </Button>
            )}
          </div>
        </div>

        {loadError && (
          <Card className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-[#991B1B]">
              <AlertCircle className="size-4" />
              <span>{loadError}</span>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={triggerReload}
              className="bg-white text-[#991B1B] border border-[#FCA5A5] text-xs h-8"
            >
              <RefreshCw className="size-3.5 mr-1" />
              Retry
            </Button>
          </Card>
        )}

        {/* KPI Overview Strip with Date-Range Scoped Real Counts & Tooltips */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
            <div className="flex items-center justify-between text-[#5B6B65] text-xs font-medium">
              <div className="flex items-center gap-1">
                <span>Calls Logged</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="cursor-pointer">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs text-[11px]">
                    {ACTIVITY_KPI_TOOLTIPS.CALLS}
                  </TooltipContent>
                </Tooltip>
              </div>
              <PhoneCall className="size-4 text-blue-600" />
            </div>
            <div className="text-2xl font-bold text-[#14211C] mt-1.5">
              {isLoading ? "…" : hasZeroRangeData ? "—" : stats.callsCount}
            </div>
            <div className="text-[11px] text-[#5B6B65] mt-0.5">
              {hasZeroRangeData ? "No activity in selected range" : "Call records in scope"}
            </div>
          </Card>

          <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
            <div className="flex items-center justify-between text-[#5B6B65] text-xs font-medium">
              <div className="flex items-center gap-1">
                <span>WhatsApp Logged</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="cursor-pointer">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs text-[11px]">
                    {ACTIVITY_KPI_TOOLTIPS.WHATSAPP}
                  </TooltipContent>
                </Tooltip>
              </div>
              <MessageSquare className="size-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-[#14211C] mt-1.5">
              {isLoading ? "…" : hasZeroRangeData ? "—" : stats.whatsappCount}
            </div>
            <div className="text-[11px] text-[#5B6B65] mt-0.5">
              {hasZeroRangeData ? "No activity in selected range" : "WhatsApp items in scope"}
            </div>
          </Card>

          <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
            <div className="flex items-center justify-between text-[#5B6B65] text-xs font-medium">
              <div className="flex items-center gap-1">
                <span>Site Visits Logged</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="cursor-pointer">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs text-[11px]">
                    {ACTIVITY_KPI_TOOLTIPS.SITE_VISITS}
                  </TooltipContent>
                </Tooltip>
              </div>
              <CalendarCheck className="size-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold text-[#14211C] mt-1.5">
              {isLoading ? "…" : hasZeroRangeData ? "—" : stats.visitsCount}
            </div>
            <div className="text-[11px] text-[#5B6B65] mt-0.5">
              {hasZeroRangeData ? "No activity in selected range" : "Site visit entries in scope"}
            </div>
          </Card>

          <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
            <div className="flex items-center justify-between text-[#5B6B65] text-xs font-medium">
              <div className="flex items-center gap-1">
                <span>Stage Transitions</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="cursor-pointer">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs text-[11px]">
                    {ACTIVITY_KPI_TOOLTIPS.STAGE_CHANGES}
                  </TooltipContent>
                </Tooltip>
              </div>
              <TrendingUp className="size-4 text-[#0F766E]" />
            </div>
            <div className="text-2xl font-bold text-[#14211C] mt-1.5">
              {isLoading ? "…" : hasZeroRangeData ? "—" : stats.stageChangesCount}
            </div>
            <div className="text-[11px] text-[#5B6B65] mt-0.5">
              {hasZeroRangeData ? "No activity in selected range" : "Pipeline moves in scope"}
            </div>
          </Card>
        </div>

        {/* Tabs & Server-Side Filter Controls */}
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#EEF1EF] pb-3">
            <div className="flex items-center gap-1.5 bg-[#EEF1EF] p-1 rounded-lg flex-wrap">
              <button
                type="button"
                onClick={() => updateUrlParams({ tab: "stream" })}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                  activeTab === "stream"
                    ? "bg-white text-[#14211C] shadow-xs"
                    : "text-[#5B6B65] hover:text-[#14211C]"
                }`}
              >
                <ActivityIcon className="size-3.5 text-[#0F766E]" />
                <span>Live Activity Timeline</span>
                <span className="text-[10px] bg-[#E3F2EF] text-[#0F766E] px-1.5 py-0.2 rounded-full font-bold">
                  {stats.totalActivitiesMatched}
                </span>
              </button>

              <button
                type="button"
                onClick={() => updateUrlParams({ tab: "audit" })}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                  activeTab === "audit"
                    ? "bg-white text-[#14211C] shadow-xs"
                    : "text-[#5B6B65] hover:text-[#14211C]"
                }`}
              >
                <Shield className="size-3.5 text-[#0F766E]" />
                <span>System Event &amp; Audit Log</span>
                <span className="text-[10px] bg-[#E3F2EF] text-[#0F766E] px-1.5 py-0.2 rounded-full font-bold">
                  {stats.totalAuditMatched}
                </span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-80">
              <Search className="size-3.5 text-[#5B6B65] absolute left-3 top-2.5" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  activeTab === "stream"
                    ? "Search lead, phone, notes, actor..."
                    : "Search entity, action, actor..."
                }
                className="pl-8 text-xs h-8 bg-[#F6F7F5] border-[#CCD4CE]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  className="absolute right-2.5 top-2 text-[#5B6B65] hover:text-[#14211C] cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Filter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {activeTab === "stream" && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[#5B6B65] font-medium mr-1 flex items-center gap-1">
                    <Filter className="size-3" /> Type:
                  </span>
                  {[
                    { id: "all", label: "All" },
                    { id: "call", label: "Calls" },
                    { id: "whatsapp", label: "WhatsApp" },
                    { id: "site_visit", label: "Site Visits" },
                    { id: "stage_change", label: "Stage Changes" },
                    { id: "note", label: "Notes" },
                  ].map((pill) => (
                    <button
                      type="button"
                      key={pill.id}
                      onClick={() => updateUrlParams({ type: pill.id })}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        typeParam === pill.id
                          ? "bg-[#0F766E] text-white font-semibold"
                          : "bg-[#F1F3F2] text-[#475569] hover:bg-[#E3E7E4]"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              )}

              {activeTab === "audit" && (
                <div className="flex items-center gap-2 text-[#5B6B65]">
                  <span>
                    Shows workspace CRUD, verification, and export events. For TRAI consents, DND &amp; calling window logs:
                  </span>
                  <Link
                    href="/compliance"
                    className="inline-flex items-center gap-1 text-[#0F766E] font-bold hover:underline"
                  >
                    Compliance Center
                    <ExternalLink className="size-3" />
                  </Link>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Date Range */}
              <div className="flex items-center gap-1.5">
                <Input
                  type="date"
                  value={fromParam}
                  onChange={(e) => updateUrlParams({ from: e.target.value || null })}
                  className="h-8 text-xs w-36 bg-white border-[#CCD4CE]"
                  aria-label="From date"
                />
                <span className="text-[#5B6B65]">to</span>
                <Input
                  type="date"
                  value={toParam}
                  onChange={(e) => updateUrlParams({ to: e.target.value || null })}
                  className="h-8 text-xs w-36 bg-white border-[#CCD4CE]"
                  aria-label="To date"
                />
              </div>

              {/* Lead Filter */}
              <Select
                value={leadIdParam}
                onValueChange={(v) => updateUrlParams({ leadId: v })}
              >
                <SelectTrigger className="h-8 text-xs w-40 bg-white border-[#CCD4CE]">
                  <SelectValue placeholder="All Leads">
                    {leadIdParam === "all"
                      ? "All Leads"
                      : leads.find((l) => l.id === leadIdParam)?.name || "Lead"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  <SelectItem value="all">All Leads</SelectItem>
                  {leads.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Agent Filter (Admin/Manager only) */}
              {viewer.canViewAllLeads && (
                <Select
                  value={agentParam}
                  onValueChange={(v) => updateUrlParams({ agent: v })}
                >
                  <SelectTrigger className="h-8 text-xs w-40 bg-white border-[#CCD4CE]">
                    <SelectValue placeholder="All Agents">
                      {agentParam === "all" ? "All Agents" : agentParam}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Agents</SelectItem>
                    {agents.map((ag) => (
                      <SelectItem key={ag.id} value={ag.name}>
                        {ag.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {(typeParam !== "all" ||
                agentParam !== "all" ||
                leadIdParam !== "all" ||
                fromParam ||
                toParam ||
                qParam) && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleResetAllFilters}
                  className="h-8 text-xs text-[#0F766E] cursor-pointer"
                >
                  Reset
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Main Content Area */}
        {isLoading ? (
          <Card className="p-6 space-y-3 bg-white border border-[#E3E7E4] rounded-xl">
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
          </Card>
        ) : activeTab === "stream" ? (
          <div className="space-y-4">
            {streamItems.length === 0 ? (
              <Card className="p-12 text-center bg-white border border-[#E3E7E4] rounded-xl">
                <ActivityIcon className="size-10 text-[#A7D7CD] mx-auto mb-2" />
                <div className="text-base font-bold text-[#14211C]">
                  No activities match your filters
                </div>
                <p className="text-xs text-[#5B6B65] mt-1 max-w-sm mx-auto">
                  Reset your active filters or log a new interaction using &quot;Log Activity&quot;.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetAllFilters}
                  className="mt-4 bg-white text-[#14211C] border border-[#CCD4CE] text-xs h-8 cursor-pointer"
                >
                  Reset All Filters
                </Button>
              </Card>
            ) : (
              <>
                <div className="relative pl-6 sm:pl-8 space-y-4 before:absolute before:left-3 before:top-2 before:bottom-2 before:w-[2px] before:bg-[#E3E7E4]">
                  {streamItems.map((act) => {
                    const badge = getActivityBadge(act.type)
                    const IconComponent = badge.icon

                    return (
                      <div key={act.id} className="relative">
                        <div
                          className={`absolute -left-6 sm:-left-8 top-3.5 size-6 rounded-full flex items-center justify-center ring-4 ring-[#F6F7F5] shadow-xs ${badge.iconBg}`}
                        >
                          <IconComponent className="size-3 text-white" />
                        </div>

                        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                            <div className="flex items-center flex-wrap gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${badge.bg}`}
                              >
                                {badge.label}
                              </span>
                              <span className="font-bold text-sm text-[#14211C]">
                                {act.title}
                              </span>
                              <span className="text-xs text-[#0F766E] font-medium bg-[#E3F2EF] px-2 py-0.5 rounded">
                                {act.lead.name}
                                {act.lead.locality ? ` · ${act.lead.locality}` : ""}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-xs text-[#5B6B65]">
                              <span className="inline-flex items-center gap-1 font-medium text-[#14211C]">
                                <User className="size-3 text-[#0F766E]" />
                                {act.operator}
                              </span>
                              <span>·</span>
                              <span className="flex items-center gap-1">
                                <Clock className="size-3" />
                                {new Date(act.createdAt).toLocaleString("en-IN", {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                          </div>

                          <p className="text-xs text-[#475569] mt-2 leading-relaxed">
                            {act.description}
                          </p>

                          <div className="mt-3 pt-2.5 border-t border-[#F1F3F2] flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-3 text-[11px] text-[#5B6B65]">
                              <span>
                                Lead Stage: <strong>{act.lead.status}</strong>
                              </span>
                              {act.lead.phoneDisplay && (
                                <span>
                                  Contact: <strong>{act.lead.phoneDisplay}</strong>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {act.lead.canDialDirectly && act.lead.phoneDisplay && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSmartCall({
                                      phone: act.lead!.phoneDisplay,
                                      leadId: act.lead!.id,
                                      navigate: (path) => router.push(path),
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EFF6FF] text-[#1E40AF] hover:bg-[#DBEAFE] font-semibold text-[11px] cursor-pointer"
                                >
                                  <PhoneCall className="size-3 text-blue-600" />
                                  Call
                                </button>
                              )}
                              <Link
                                href={`/leads/${act.lead.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F6F7F5] text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] font-semibold text-[11px]"
                              >
                                <Eye className="size-3 text-[#0F766E]" />
                                View Lead
                              </Link>
                            </div>
                          </div>
                        </Card>
                      </div>
                    )
                  })}
                </div>

                {nextCursor && (
                  <div className="flex justify-center pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isLoadingMore}
                      onClick={() => void handleLoadMore()}
                      className="text-xs h-9 px-5 bg-white border-[#CCD4CE] cursor-pointer"
                    >
                      {isLoadingMore ? "Loading..." : "Load Older Activities"}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <Card className="bg-white border border-[#E3E7E4] rounded-xl shadow-xs overflow-hidden">
              <div className="p-4 border-b border-[#EEF1EF] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <h4 className="font-bold text-sm text-[#14211C]">
                    System Event &amp; Audit Log (Append-Only)
                  </h4>
                  <p className="text-xs text-[#5B6B65]">
                    PostgreSQL audit entries written on mutations, verifications, assignments, and exports (application code performs inserts only; no hash-chain column implemented).
                  </p>
                </div>
                <span className="text-xs text-[#5B6B65] font-medium shrink-0">
                  Loaded {auditItems.length} of {stats.totalAuditMatched}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAF9] text-[#5B6B65] border-b border-[#E3E7E4]">
                      <th className="py-3 px-4 font-semibold">Timestamp</th>
                      <th className="py-3 px-4 font-semibold">Entity</th>
                      <th className="py-3 px-4 font-semibold">Action</th>
                      <th className="py-3 px-4 font-semibold">Operator &amp; Role</th>
                      <th className="py-3 px-4 font-semibold">Changes</th>
                      <th className="py-3 px-4 font-semibold text-right">Event Ref</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1EF]">
                    {auditItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-xs text-[#5B6B65]">
                          No audit log events match your current filters.
                        </td>
                      </tr>
                    ) : (
                      auditItems.map((log) => (
                        <tr key={log.id} className="hover:bg-[#F9FAF9]">
                          <td className="py-3 px-4 font-medium text-[#14211C] whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString("en-IN", {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-[#14211C]">{log.entityType}</span>
                            <div className="text-[10px] text-[#5B6B65] font-mono">
                              {log.entityId.slice(0, 14)}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#E6F4F1] text-[#0F766E]">
                              {log.action}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#14211C]">{log.actorName}</div>
                            <div className="text-[10px] text-[#5B6B65]">{log.actorRole}</div>
                          </td>
                          <td className="py-3 px-4 max-w-xs text-[11px] text-[#475569] truncate">
                            {log.changes ? JSON.stringify(log.changes) : "—"}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] bg-[#EEF1EF] text-[#475569] px-2 py-0.5 rounded">
                              {log.id.slice(-10)}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {nextCursor && (
                <div className="p-3 border-t border-[#EEF1EF] flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLoadingMore}
                    onClick={() => void handleLoadMore()}
                    className="text-xs h-8 px-4 cursor-pointer"
                  >
                    {isLoadingMore ? "Loading..." : "Load More Audit Rows"}
                  </Button>
                </div>
              )}
            </Card>
          </div>
        )}

        {/* Log Activity Dialog */}
        <Dialog open={logModalOpen} onOpenChange={setLogModalOpen}>
          <DialogContent className="max-w-md bg-white border border-[#CCD4CE] p-6 rounded-xl">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                <ActivityIcon className="size-5 text-[#0F766E]" />
                Log Client Activity
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Persists to LeadActivity and writes an AuditLog entry. Future timestamps are rejected.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleLogActivitySubmit} className="space-y-4 py-2 text-xs">
              <div>
                <Label className="text-xs font-semibold mb-1 block">Target Lead</Label>
                <Select value={selectedLeadId} onValueChange={setSelectedLeadId}>
                  <SelectTrigger className="w-full h-9 text-xs bg-white border-[#CCD4CE]">
                    <SelectValue placeholder="Choose a lead...">
                      {leads.find((l) => l.id === selectedLeadId)?.name || "Choose a lead..."}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    {leads.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                        {l.locality ? ` · ${l.locality}` : ""} ({l.status})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold mb-1 block">Activity Type</Label>
                  <Select
                    value={newType}
                    onValueChange={(val) => setNewType(val as LoggableActivityType)}
                  >
                    <SelectTrigger className="w-full h-9 text-xs bg-white border-[#CCD4CE]">
                      <SelectValue>{newType}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {LOGGABLE_ACTIVITY_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t === "call"
                            ? "Phone Call"
                            : t === "whatsapp"
                            ? "WhatsApp"
                            : t === "site_visit"
                            ? "Site Visit"
                            : "Client Note"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-xs font-semibold mb-1 block">Date &amp; Time</Label>
                  <Input
                    type="datetime-local"
                    max={getLocalDatetimeMax()}
                    value={occurredAtLocal}
                    onChange={(e) => setOccurredAtLocal(e.target.value)}
                    className="h-9 text-xs bg-white border-[#CCD4CE]"
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold mb-1 block">Title</Label>
                <Input
                  required
                  maxLength={120}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Short activity summary"
                  className="h-9 text-xs bg-white border-[#CCD4CE]"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <Label className="text-xs font-semibold">Notes</Label>
                  <span className="text-[10px] text-[#5B6B65]">
                    {newDescription.length}/1000
                  </span>
                </div>
                <Textarea
                  required
                  maxLength={1000}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Interaction details & next steps..."
                  className="text-xs min-h-[75px] bg-white border-[#CCD4CE]"
                />
              </div>

              <DialogFooter className="gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLogModalOpen(false)}
                  className="text-xs h-9"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingActivity}
                  className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-4 cursor-pointer"
                >
                  {isSavingActivity ? "Saving..." : "Save Activity"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Admin-Only Audit Export Modal */}
        <Dialog open={exportModalOpen} onOpenChange={setExportModalOpen}>
          <DialogContent className="sm:max-w-md bg-white border border-[#CCD4CE] p-6 rounded-xl">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-[#14211C]">
                Export System Audit CSV (Admin Only)
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Phone numbers detected inside audit records are masked by default. Every export is logged in AuditLog.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleExportCsvSubmit} className="space-y-4 text-xs py-2">
              <div className="p-3 rounded-lg bg-[#F6F7F5] border border-[#E3E7E4]">
                Active date filters: {fromParam || "Earliest"} to {toParam || "Latest"}
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeFullPhones}
                  onChange={(e) => {
                    setIncludeFullPhones(e.target.checked)
                    if (!e.target.checked) setConfirmUnmasked(false)
                  }}
                  className="mt-0.5 accent-[#0F766E]"
                />
                <span>Include unmasked phone numbers in export (requires extra confirmation)</span>
              </label>

              {includeFullPhones && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmUnmasked}
                    onChange={(e) => setConfirmUnmasked(e.target.checked)}
                    className="mt-0.5 accent-[#DC2626]"
                  />
                  <span>
                    I confirm exporting unmasked customer phone numbers is authorized and will be recorded in AuditLog.
                  </span>
                </label>
              )}

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setExportModalOpen(false)}
                  className="text-xs h-8"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isExporting || (includeFullPhones && !confirmUnmasked)}
                  className="bg-[#0F766E] hover:bg-[#0D655E] text-white text-xs h-8 cursor-pointer"
                >
                  {isExporting ? "Exporting..." : "Download CSV"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  )
}

export default function ActivityManagementPage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-8 space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-32 w-full" />
        </div>
      }
    >
      <ActivityManagementInner />
    </React.Suspense>
  )
}
