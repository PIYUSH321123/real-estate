"use client"

import * as React from "react"
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Info,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  Zap,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useCrmStore } from "@/hooks/use-crm-store"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { toast } from "sonner"
import { ConfirmActionDialog } from "@/components/ui/confirm-dialog"

interface PropertyOption {
  id: string
  slug: string
  title: string
  locality: string
  city: string
  bhk: string
  sqft: number
  priceDisplay: string
  price: number
  status: string
}

interface MatchBreakdownItem {
  factor: string
  pointsEarned: number
  maxPoints: number
  detail: string
}

interface SmartMatchRow {
  leadId: string
  name: string
  mobileDisplay: string
  bhk: string
  locality: string
  budgetDisplay: string
  assignedAgent: string
  matchScore: number
  heat: "Hot" | "Warm" | "Cold"
  reasons: string[]
  breakdown: MatchBreakdownItem[]
  whatsappEligible: boolean
  complianceNote: string
}

interface AutoAlertRule {
  id: string
  title: string
  status: "Active" | "Needs WhatsApp setup" | "Coming soon"
  description: string
}

interface SmartMatchesPayload {
  success: boolean
  properties: PropertyOption[]
  totalPropertiesCount: number
  totalLeadsCount: number
  selectedProperty: PropertyOption | null
  brochureUrl: string | null
  isLocalhostUrl: boolean
  whatsappConfig: {
    configured: boolean
    missingKeys: string[]
    templateId: string
    templateName: string
  }
  scoringMeta: {
    formulaTooltip: string
  }
  autoAlerts: {
    activeCount: number
    rules: AutoAlertRule[]
  }
  matches: SmartMatchRow[]
  allMatchedLeadIds?: string[]
  eligibleLeadCount?: number
  totalMatches: number
  page: number
  limit: number
  totalPages: number
}

interface BroadcastSummaryResult {
  sentCount: number
  skippedCount: number
  skipped: Array<{ leadId: string; leadName: string; reason: string }>
}

const PAGE_SIZE = 10

export default function SmartMatchesPage() {
  const { store } = useCrmStore()
  const activeAgent = useActiveAgent()

  // Explicit selection (never defaults blindly to Trigger Listing · ())
  const [selectedPropertyId, setSelectedPropertyId] = React.useState<string>("")
  const [heatFilter, setHeatFilter] = React.useState<string>("all")
  const [sortBy, setSortBy] = React.useState<"score" | "heat" | "budget">("score")
  const [page, setPage] = React.useState<number>(1)

  const [data, setData] = React.useState<SmartMatchesPayload | null>(null)
  const [isLoading, setIsLoading] = React.useState<boolean>(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = React.useState<number>(0)

  // Popover state ("Why this score")
  const [openScoreLeadId, setOpenScoreLeadId] = React.useState<string | null>(null)

  // Broadcast & confirm states
  const [sentIdsMap, setSentIdsMap] = React.useState<Record<string, boolean>>({})
  const [pendingSingleLead, setPendingSingleLead] =
    React.useState<SmartMatchRow | null>(null)
  const [sendToAllConfirmOpen, setSendToAllConfirmOpen] = React.useState<boolean>(false)
  const [isSending, setIsSending] = React.useState<boolean>(false)
  const [lastBroadcastSummary, setLastBroadcastSummary] =
    React.useState<BroadcastSummaryResult | null>(null)

  // Schedule Visit Modal
  const [scheduleModalOpen, setScheduleModalOpen] = React.useState<boolean>(false)
  const [selectedLeadForVisit, setSelectedLeadForVisit] =
    React.useState<SmartMatchRow | null>(null)
  const [visitDate, setVisitDate] = React.useState<string>("")
  const [visitNotes, setVisitNotes] = React.useState<string>("")
  const [isScheduling, setIsScheduling] = React.useState<boolean>(false)

  React.useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({
      heat: heatFilter,
      sort: sortBy,
      page: String(page),
      limit: String(PAGE_SIZE),
    })
    if (selectedPropertyId) {
      params.set("propertyId", selectedPropertyId)
    }

    fetch(`/api/smart-matches?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(body?.error || `Failed to load smart matches (${res.status})`)
        }
        return body as SmartMatchesPayload
      })
      .then((payload) => {
        setData(payload)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setLoadError(
          err instanceof Error ? err.message : "Failed to load smart matches."
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => controller.abort()
  }, [selectedPropertyId, heatFilter, sortBy, page, reloadNonce])

  const triggerReload = () => {
    setIsLoading(true)
    setLoadError(null)
    setReloadNonce((n) => n + 1)
  }

  const handlePropertyChange = (nextId: string) => {
    setIsLoading(true)
    setPage(1)
    setOpenScoreLeadId(null)
    setLastBroadcastSummary(null)
    setSelectedPropertyId(nextId)
  }

  const handleHeatFilterChange = (nextHeat: string) => {
    setIsLoading(true)
    setPage(1)
    setOpenScoreLeadId(null)
    setHeatFilter(nextHeat)
  }

  const handleSortChange = (nextSort: "score" | "heat" | "budget") => {
    setIsLoading(true)
    setPage(1)
    setOpenScoreLeadId(null)
    setSortBy(nextSort)
  }

  const selectedProperty = data?.selectedProperty || null
  const properties = data?.properties || []
  const matches = data?.matches || []
  const whatsappConfigured = Boolean(data?.whatsappConfig?.configured)
  const whatsappMissing = data?.whatsappConfig?.missingKeys || []
  const templateName =
    data?.whatsappConfig?.templateName || "Property Brochure Dispatch"
  const templateId = data?.whatsappConfig?.templateId || "brochure_dispatch"
  const eligibleCount = data?.eligibleLeadCount ?? 0
  const allMatchedLeadIds = data?.allMatchedLeadIds || matches.map((m) => m.leadId)

  const handleCopyBrochure = () => {
    if (!selectedProperty || !data?.brochureUrl) return
    navigator.clipboard.writeText(data.brochureUrl)
    toast.success("Brochure URL Copied", {
      description: data.isLocalhostUrl
        ? `Localhost URL copied (set APP_BASE_URL for production): ${data.brochureUrl}`
        : data.brochureUrl,
    })
  }

  const executeDispatch = async (targetLeadIds: string[], isBulk: boolean) => {
    if (!selectedProperty || targetLeadIds.length === 0 || isSending) return

    setIsSending(true)
    setLastBroadcastSummary(null)
    try {
      const res = await fetch("/api/smart-matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: selectedProperty.id,
          leadIds: targetLeadIds,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(payload?.error || "Failed to dispatch WhatsApp messages.")
        return
      }

      const sentList: string[] = Array.isArray(payload.sentLeadIds)
        ? payload.sentLeadIds
        : []
      if (sentList.length > 0) {
        setSentIdsMap((prev) => {
          const next = { ...prev }
          for (const id of sentList) next[id] = true
          return next
        })
      }

      const summary: BroadcastSummaryResult = {
        sentCount: payload.sentCount ?? sentList.length,
        skippedCount: payload.skippedCount ?? 0,
        skipped: Array.isArray(payload.skipped) ? payload.skipped : [],
      }
      setLastBroadcastSummary(summary)
      setPendingSingleLead(null)
      setSendToAllConfirmOpen(false)

      if (summary.sentCount > 0) {
        toast.success(
          isBulk
            ? `Sent to ${summary.sentCount} buyer(s)${
                summary.skippedCount > 0 ? ` · Skipped ${summary.skippedCount}` : ""
              }`
            : `Template dispatched to buyer`,
          {
            description:
              summary.skippedCount > 0
                ? `${summary.skippedCount} skipped by compliance gate (consent/DND/opt-out). Logged to Audit & Compliance.`
                : `Template ${templateId} dispatched and audit-logged.`,
          }
        )
      } else {
        toast.warning("No messages sent (Blocked by Compliance Gate)", {
          description:
            summary.skipped[0]?.reason ||
            "No selected buyers had WhatsApp consent clear of DND/opt-out.",
        })
      }
    } catch {
      toast.error("Network error while sending WhatsApp messages.")
    } finally {
      setIsSending(false)
    }
  }

  const handleScheduleVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLeadForVisit || !visitDate || !selectedProperty) {
      toast.error("Select a property, date, and time for the site visit.")
      return
    }

    setIsScheduling(true)
    const created = await store.createSiteVisit({
      leadId: selectedLeadForVisit.leadId,
      leadName: selectedLeadForVisit.name,
      leadMobile: selectedLeadForVisit.mobileDisplay,
      propertyId: selectedProperty.id,
      propertyTitle: selectedProperty.title,
      locality: selectedProperty.locality || selectedLeadForVisit.locality,
      date: visitDate.split("T")[0] || visitDate,
      time: visitDate.split("T")[1] || "11:00 AM",
      status: "Confirmed",
      agentName: selectedLeadForVisit.assignedAgent || activeAgent.name,
      feedbackNotes:
        visitNotes || `Scheduled via Smart Match Hub for ${selectedProperty.title}`,
    })
    setIsScheduling(false)
    if (!created) return

    toast.success("Site Visit Confirmed", {
      description: `Scheduled walkthrough for ${selectedLeadForVisit.name} at ${selectedProperty.title}.`,
    })
    setScheduleModalOpen(false)
    setSelectedLeadForVisit(null)
    setVisitDate("")
    setVisitNotes("")
  }

  const sendToAllDisabledReason = !selectedProperty
    ? "Select a property first"
    : !whatsappConfigured
      ? `WhatsApp not configured (missing: ${whatsappMissing.join(", ")})`
      : allMatchedLeadIds.length === 0
        ? "No matched leads to message"
        : isSending
          ? "Sending in progress"
          : undefined

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              Smart Matches
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
              <Zap className="size-3 fill-current" />
              Rule-Based Matching
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Transparent compatibility scoring pairing property specs against buyer locality, BHK, budget tolerance, and lead heat.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={triggerReload}
            disabled={isLoading}
            className="h-9 px-3 text-xs border-[#CCD4CE] bg-white text-[#14211C] cursor-pointer"
          >
            <RefreshCw className={`size-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          <Button
            type="button"
            onClick={() => setSendToAllConfirmOpen(true)}
            disabled={Boolean(sendToAllDisabledReason)}
            title={sendToAllDisabledReason}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 h-9 text-xs flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="size-3.5" />
            <span>
              Send to all ({selectedProperty ? data?.totalMatches || 0 : 0})
            </span>
          </Button>
        </div>
      </div>

      {/* Notices (WhatsApp Unconfigured / Error / Last Dispatch Summary) */}
      {!isLoading && !whatsappConfigured && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-[#92400E]">
          <ShieldAlert className="size-4 shrink-0 mt-0.5 text-[#D97706]" />
          <div>
            <strong>WhatsApp Dispatch Disabled:</strong> Required Twilio WhatsApp credentials are not configured (
            <span className="font-mono">{whatsappMissing.join(", ")}</span>). You can still inspect match scores and schedule walkthroughs.
          </div>
        </div>
      )}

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
            className="h-7 px-3 text-xs bg-white border-[#FECACA] text-[#B91C1C]"
          >
            Retry
          </Button>
        </div>
      )}

      {lastBroadcastSummary && (
        <div className="bg-white border border-[#CFE3DE] rounded-xl p-4 text-xs space-y-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#14211C]">
              Dispatch Summary: {lastBroadcastSummary.sentCount} sent ·{" "}
              {lastBroadcastSummary.skippedCount} skipped by compliance gate
            </span>
            <button
              type="button"
              onClick={() => setLastBroadcastSummary(null)}
              className="text-[#5B6B65] hover:text-[#14211C] text-[11px] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          {lastBroadcastSummary.skipped.length > 0 && (
            <div className="max-h-28 overflow-y-auto border-t border-[#EEF1EF] pt-2 space-y-1 text-[11px]">
              {lastBroadcastSummary.skipped.map((s) => (
                <div key={`skip-${s.leadId}`} className="flex justify-between gap-2 text-[#5B6B65]">
                  <span className="font-semibold text-[#14211C]">{s.leadName}</span>
                  <span className="text-[#B45309]">{s.reason}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Property Selection & Trigger Banner */}
      <Card className="p-4 bg-gradient-to-r from-[#F0FDF4] via-[#F1F8F6] to-[#E6F4F1] border border-[#99C7BE]/50 rounded-2xl shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="size-11 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="size-6 text-[#5EEAD4]" />
            </div>
            <div>
              {selectedProperty ? (
                <>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[11px] font-black uppercase tracking-wider text-[#0F766E]">
                      Trigger Listing
                    </span>
                    <span className="text-[#5B6B65]">·</span>
                    <span className="font-bold text-[#14211C]">
                      {selectedProperty.title}
                    </span>
                    {selectedProperty.locality && (
                      <>
                        <span className="text-[#5B6B65]">·</span>
                        <span className="text-[#334155]">{selectedProperty.locality}</span>
                      </>
                    )}
                    {selectedProperty.bhk && (
                      <>
                        <span className="text-[#5B6B65]">·</span>
                        <span className="text-[#334155]">{selectedProperty.bhk}</span>
                      </>
                    )}
                    {selectedProperty.priceDisplay && (
                      <>
                        <span className="text-[#5B6B65]">·</span>
                        <span className="font-bold text-[#0F766E]">
                          {selectedProperty.priceDisplay}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-[#5B6B65] mt-0.5">
                    <strong className="text-[#0F766E] font-bold">
                      {data?.totalMatches ?? 0} compatible{" "}
                      {(data?.totalMatches ?? 0) === 1 ? "lead" : "leads"}
                    </strong>{" "}
                    matched ({eligibleCount} with verified WhatsApp consent).
                  </p>
                </>
              ) : (
                <>
                  <div className="text-xs font-bold text-[#14211C]">
                    Select a Property Listing to Match Buyers
                  </div>
                  <p className="text-xs text-[#5B6B65] mt-0.5">
                    Choose an active property from your inventory on the right to calculate compatibility scores.
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[#5B6B65] whitespace-nowrap hidden sm:inline">
              Select Property:
            </span>
            <div className="w-64">
              <Select
                disabled={isLoading || properties.length === 0}
                value={selectedPropertyId}
                onValueChange={handlePropertyChange}
              >
                <SelectTrigger className="w-full h-9 text-xs font-bold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs px-3 rounded-xl cursor-pointer">
                  <SelectValue
                    placeholder={
                      properties.length === 0
                        ? "No properties in inventory"
                        : "Choose a property..."
                    }
                  />
                </SelectTrigger>
                <SelectContent className="bg-white border border-[#E3E7E4] shadow-lg rounded-xl z-50">
                  {properties.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.title} · {p.bhk} ({p.priceDisplay})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </Card>

      {/* 3. Main Grid: Matched Buyers Table + Auto-Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Matched Buyers Table */}
        <Card className="lg:col-span-2 p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between gap-4">
          <div>
            {/* Table Header & Controls */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-[#EEF1EF] gap-3">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  {selectedProperty
                    ? `Buyers matching ${selectedProperty.title}`
                    : "Matched Buyers"}
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  Server-computed scores with full weight breakdown and compliance eligibility.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Select value={heatFilter} onValueChange={handleHeatFilterChange}>
                  <SelectTrigger className="w-28 h-8 text-[11px] font-semibold bg-[#F6F7F5] border border-[#E3E7E4] text-[#14211C] rounded-lg cursor-pointer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-lg z-50">
                    <SelectItem value="all">All Heat</SelectItem>
                    <SelectItem value="Hot">Hot Only</SelectItem>
                    <SelectItem value="Warm">Warm Only</SelectItem>
                    <SelectItem value="Cold">Cold Only</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={sortBy}
                  onValueChange={(val) =>
                    handleSortChange(val as "score" | "heat" | "budget")
                  }
                >
                  <SelectTrigger className="w-32 h-8 text-[11px] font-semibold bg-[#F6F7F5] border border-[#E3E7E4] text-[#14211C] rounded-lg cursor-pointer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-lg z-50">
                    <SelectItem value="score">By Match %</SelectItem>
                    <SelectItem value="heat">By Heat</SelectItem>
                    <SelectItem value="budget">By Budget</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-3 px-3 font-bold">Lead &amp; Contact</th>
                    <th className="py-3 px-3 font-bold">Requirement</th>
                    <th className="py-3 px-3 font-bold text-center">
                      <span className="inline-flex items-center gap-1">
                        Match Score
                        <span
                          title={
                            data?.scoringMeta?.formulaTooltip ||
                            "Weights: Locality 35 + BHK 30 + Budget Tolerance 25 + Heat 10 (max 100)."
                          }
                          className="cursor-help text-[#5B6B65] hover:text-[#14211C]"
                        >
                          <Info className="size-3.5" />
                        </span>
                      </span>
                    </th>
                    <th className="py-3 px-3 font-bold text-center">Heat</th>
                    <th className="py-3 px-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {isLoading &&
                    Array.from({ length: 4 }).map((_, idx) => (
                      <tr key={`smskel-${idx}`}>
                        <td colSpan={5} className="py-3.5 px-3">
                          <div className="h-6 bg-[#EEF1EF] animate-pulse rounded w-full" />
                        </td>
                      </tr>
                    ))}

                  {!isLoading && matches.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-12 px-4 text-center text-xs text-[#5B6B65]">
                        {(data?.totalPropertiesCount ?? 0) === 0
                          ? "No properties found in inventory. Add a property listing first to run Smart Matches."
                          : !selectedProperty
                            ? "Select a property from the dropdown above to see matching buyers."
                            : (data?.totalLeadsCount ?? 0) === 0
                              ? "No active buyer leads found in this workspace. Add leads under Leads & Pipeline first."
                              : "No leads match the selected heat filter for this property. Try switching to 'All Heat' or picking another property."}
                      </td>
                    </tr>
                  )}

                  {!isLoading &&
                    matches.map((item) => {
                      const isAlreadySent = Boolean(sentIdsMap[item.leadId])
                      const isBreakdownOpen = openScoreLeadId === item.leadId
                      const singleDisabledReason = !whatsappConfigured
                        ? `WhatsApp not configured (${whatsappMissing.join(", ")})`
                        : !item.whatsappEligible
                          ? item.complianceNote
                          : undefined

                      return (
                        <React.Fragment key={item.leadId}>
                          <tr className="hover:bg-[#F9FAF9] transition-colors">
                            <td className="py-3 px-3">
                              <div className="font-bold text-[#14211C]">{item.name}</div>
                              <div className="text-[11px] text-[#5B6B65] flex items-center gap-1.5 mt-0.5">
                                <span className="font-mono">{item.mobileDisplay}</span>
                                <span>·</span>
                                <span className="font-semibold text-[#0F766E]">
                                  {item.budgetDisplay}
                                </span>
                              </div>
                            </td>

                            <td className="py-3 px-3">
                              <div className="font-medium text-[#14211C]">
                                {[item.bhk, item.locality].filter(Boolean).join(" · ") ||
                                  "Open Requirement"}
                              </div>
                              <div className="text-[10px] mt-1">
                                <span
                                  className={`px-1.5 py-0.5 rounded font-semibold ${
                                    item.whatsappEligible
                                      ? "bg-[#E6F4F1] text-[#0F766E]"
                                      : "bg-[#FFFBEB] text-[#B45309]"
                                  }`}
                                >
                                  {item.complianceNote}
                                </span>
                              </div>
                            </td>

                            <td className="py-3 px-3 text-center">
                              <div className="inline-flex flex-col items-center gap-1">
                                <span className="font-extrabold text-sm text-[#0F766E]">
                                  {item.matchScore}%
                                </span>
                                <div className="w-16 bg-[#E3E7E4] h-1.5 rounded-full overflow-hidden">
                                  <div
                                    className="bg-[#0F766E] h-full rounded-full"
                                    style={{ width: `${item.matchScore}%` }}
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenScoreLeadId((prev) =>
                                      prev === item.leadId ? null : item.leadId
                                    )
                                  }
                                  className="text-[10px] font-semibold text-[#0F766E] hover:underline cursor-pointer"
                                >
                                  {isBreakdownOpen ? "Hide breakdown" : "Why this score"}
                                </button>
                              </div>
                            </td>

                            <td className="py-3 px-3 text-center">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  item.heat === "Hot"
                                    ? "bg-[#FBE0DC] text-[#8F2A1D]"
                                    : item.heat === "Warm"
                                      ? "bg-[#FDEBD0] text-[#8A4B00]"
                                      : "bg-[#E2E8F0] text-[#475569]"
                                }`}
                              >
                                <Flame className="size-3 fill-current" />
                                {item.heat}
                              </span>
                            </td>

                            <td className="py-3 px-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedLeadForVisit(item)
                                    setScheduleModalOpen(true)
                                  }}
                                  title="Schedule Walkthrough"
                                  className="p-1.5 rounded-lg border border-[#E3E7E4] hover:bg-[#EEF1EF] text-[#5B6B65] hover:text-[#14211C] cursor-pointer transition-colors"
                                >
                                  <Calendar className="size-3.5" />
                                </button>

                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={
                                    isSending || isAlreadySent || Boolean(singleDisabledReason)
                                  }
                                  title={singleDisabledReason}
                                  onClick={() => setPendingSingleLead(item)}
                                  className={`text-xs px-3 h-7 rounded-lg font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                    isAlreadySent
                                      ? "bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/30"
                                      : "bg-[#0F766E] hover:bg-[#0d655e] text-white"
                                  }`}
                                >
                                  {isAlreadySent ? (
                                    <>
                                      <Check className="size-3 mr-1" />
                                      Sent
                                    </>
                                  ) : (
                                    <>
                                      <MessageCircle className="size-3 mr-1" />
                                      Send
                                    </>
                                  )}
                                </Button>
                              </div>
                            </td>
                          </tr>

                          {/* Expandable Score Explanation Popover Row */}
                          {isBreakdownOpen && (
                            <tr className="bg-[#F8FAF9]">
                              <td colSpan={5} className="px-4 py-3 border-b border-[#E3E7E4]">
                                <div className="text-[11px] font-bold text-[#14211C] mb-2">
                                  Score Breakdown for {item.name} ({item.matchScore}/100)
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                  {item.breakdown.map((b) => (
                                    <div
                                      key={`${item.leadId}-${b.factor}`}
                                      className="p-2 rounded-lg bg-white border border-[#E3E7E4] text-[11px]"
                                    >
                                      <div className="flex justify-between font-bold text-[#14211C]">
                                        <span>{b.factor}</span>
                                        <span className="text-[#0F766E]">
                                          +{b.pointsEarned}/{b.maxPoints}
                                        </span>
                                      </div>
                                      <div className="text-[#5B6B65] mt-0.5">{b.detail}</div>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      )
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination + Honest Brochure Link Footer */}
          <div className="pt-3 border-t border-[#EEF1EF] space-y-3 text-xs">
            {selectedProperty && (data?.totalMatches ?? 0) > 0 && (
              <div className="flex items-center justify-between text-[#5B6B65]">
                <span>
                  Page {data?.page || 1} of {data?.totalPages || 1} (
                  {data?.totalMatches || 0} matching{" "}
                  {(data?.totalMatches || 0) === 1 ? "lead" : "leads"})
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={(data?.page || 1) <= 1 || isLoading}
                    onClick={() => {
                      setIsLoading(true)
                      setPage((p) => Math.max(1, p - 1))
                    }}
                    className="h-7 px-2.5 text-xs border-[#CCD4CE] cursor-pointer"
                  >
                    <ChevronLeft className="size-3.5 mr-1" />
                    Prev
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={(data?.page || 1) >= (data?.totalPages || 1) || isLoading}
                    onClick={() => {
                      setIsLoading(true)
                      setPage((p) => p + 1)
                    }}
                    className="h-7 px-2.5 text-xs border-[#CCD4CE] cursor-pointer"
                  >
                    Next
                    <ChevronRight className="size-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#5B6B65]">
              <span className="truncate">
                {selectedProperty && data?.brochureUrl ? (
                  <>
                    Brochure URL:{" "}
                    <span className="font-mono text-[#0F766E]">{data.brochureUrl}</span>
                    {data.isLocalhostUrl && (
                      <span className="ml-1.5 text-[#B45309] font-semibold">
                        (Set APP_BASE_URL for production)
                      </span>
                    )}
                  </>
                ) : selectedProperty ? (
                  "Brochure URL unavailable: configure APP_BASE_URL or NEXT_PUBLIC_APP_URL."
                ) : (
                  "Select a property listing to generate its shareable brochure link."
                )}
              </span>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!selectedProperty || !data?.brochureUrl}
                  title={
                    !selectedProperty
                      ? "Select a property first"
                      : !data?.brochureUrl
                        ? "Configure APP_BASE_URL to generate brochure URL"
                        : "Copy brochure URL"
                  }
                  onClick={handleCopyBrochure}
                  className="h-7 px-2.5 text-[11px] border-[#CCD4CE] cursor-pointer disabled:opacity-50"
                >
                  <Copy className="size-3 mr-1" />
                  Copy Link
                </Button>
                {selectedProperty && data?.brochureUrl && (
                  <a
                    href={data.brochureUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold rounded-md border border-[#CCD4CE] bg-white text-[#14211C] hover:bg-[#EEF1EF]"
                  >
                    Open
                    <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* Right 1 Col: Honest Auto-Alerts Status Card */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EF] mb-4">
              <div className="flex items-center gap-2">
                <Bell className="size-4 text-[#0F766E]" />
                <h3 className="font-bold text-base text-[#14211C]">Auto-alerts</h3>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {data?.autoAlerts?.activeCount ?? 0} Active
              </span>
            </div>

            <p className="text-xs text-[#5B6B65] mb-4">
              Automated milestone WhatsApp triggers require background job scheduling and verified WhatsApp credentials.
            </p>

            <div className="flex flex-col gap-3.5 text-xs">
              {(data?.autoAlerts?.rules || []).map((rule) => {
                const icon =
                  rule.id === "price_drop" ? (
                    <TrendingDown className="size-3.5 text-[#5B6B65]" />
                  ) : rule.id === "dormant_revival" ? (
                    <Clock className="size-3.5 text-[#5B6B65]" />
                  ) : (
                    <Bell className="size-3.5 text-[#5B6B65]" />
                  )

                const effectiveStatus = !whatsappConfigured
                  ? "Needs WhatsApp setup"
                  : rule.status

                return (
                  <div
                    key={rule.id}
                    className="p-3.5 bg-[#F8FAF9] rounded-xl border border-[#E3E7E4]"
                  >
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <div className="flex items-center gap-1.5 font-bold text-[#14211C]">
                        {icon}
                        <span>{rule.title}</span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          effectiveStatus === "Active"
                            ? "bg-[#E6F4F1] text-[#0F766E]"
                            : effectiveStatus === "Needs WhatsApp setup"
                              ? "bg-[#FFFBEB] text-[#B45309]"
                              : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {effectiveStatus}
                      </span>
                    </div>
                    <p className="text-[#5B6B65] leading-relaxed">{rule.description}</p>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#EEF1EF]">
            <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] text-[11px] text-[#5B6B65]">
              <div className="font-bold text-[#14211C] mb-1">Compliance Enforcement</div>
              <p>
                Every manual Send / Send to all dispatch verifies WhatsApp consent, opt-out, DND status, and rate limits before sending via template{" "}
                <span className="font-mono">{templateId}</span>.
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Schedule Site Visit Dialog */}
      <Dialog open={scheduleModalOpen} onOpenChange={setScheduleModalOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#14211C]">
              Schedule Walkthrough Visit
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Confirm client site visit details
              {selectedProperty ? ` for ${selectedProperty.title}` : ""}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleScheduleVisitSubmit} className="space-y-4 text-xs mt-2">
            <div>
              <Label className="text-xs font-semibold text-[#14211C]">Buyer Name</Label>
              <Input
                readOnly
                value={selectedLeadForVisit?.name || ""}
                className="mt-1 h-9 bg-[#F6F7F5] border-[#E3E7E4] text-xs font-bold"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-[#14211C]">Property</Label>
              <Input
                readOnly
                value={
                  selectedProperty
                    ? `${selectedProperty.title}${selectedProperty.bhk ? ` · ${selectedProperty.bhk}` : ""}${selectedProperty.priceDisplay ? ` (${selectedProperty.priceDisplay})` : ""}`
                    : ""
                }
                className="mt-1 h-9 bg-[#F6F7F5] border-[#E3E7E4] text-xs"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-[#14211C]">
                Visit Date &amp; Time *
              </Label>
              <Input
                type="datetime-local"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                required
                className="mt-1 h-9 bg-white border-[#D1D5DB] text-xs"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-[#14211C]">Walkthrough Notes</Label>
              <Input
                placeholder="Notes for assigned consultant"
                value={visitNotes}
                onChange={(e) => setVisitNotes(e.target.value)}
                className="mt-1 h-9 bg-white border-[#D1D5DB] text-xs"
              />
            </div>

            <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF] gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isScheduling}
                onClick={() => setScheduleModalOpen(false)}
                className="text-xs font-semibold rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isScheduling}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                {isScheduling ? "Scheduling..." : "Confirm Visit"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Single Send Confirmation */}
      <ConfirmActionDialog
        open={Boolean(pendingSingleLead)}
        onOpenChange={(open) => {
          if (!open) setPendingSingleLead(null)
        }}
        title="Confirm WhatsApp Brochure Send?"
        description={
          pendingSingleLead && selectedProperty
            ? `Send ${selectedProperty.title} brochure to ${pendingSingleLead.name} using template "${templateName}" (${templateId})? Consent, opt-out, and DND checks will be enforced and audit-logged.`
            : ""
        }
        confirmLabel="Send Brochure"
        busy={isSending}
        onConfirm={() => {
          if (pendingSingleLead) {
            return executeDispatch([pendingSingleLead.leadId], false)
          }
        }}
      />

      {/* Send To All Confirmation */}
      <ConfirmActionDialog
        open={sendToAllConfirmOpen}
        onOpenChange={setSendToAllConfirmOpen}
        title="Confirm Bulk WhatsApp Dispatch?"
        description={
          selectedProperty
            ? `Evaluate compliance & send "${selectedProperty.title}" brochure using template "${templateName}" (${templateId}) across ${allMatchedLeadIds.length} matched lead(s)? (${eligibleCount} appear WhatsApp-eligible; any missing consent or on DND/opt-out will be automatically skipped and logged.)`
            : ""
        }
        confirmLabel={`Dispatch (${allMatchedLeadIds.length})`}
        busy={isSending}
        onConfirm={() => executeDispatch(allMatchedLeadIds, true)}
      />
    </div>
  )
}
