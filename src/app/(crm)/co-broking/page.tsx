"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  FileCheck,
  FileText,
  Handshake,
  Info,
  Percent,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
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
import { formatInrCompact } from "@/lib/utils/money-format"
import {
  AgreementHistoryEntry,
  COBROKING_AGREEMENT_STATUSES,
  COBROKING_KPI_TOOLTIPS,
  CoBrokingAgreementStatus,
  CoBrokingVisibility,
  validateCommissionSplitPair,
} from "@/lib/services/co-broking"

interface CoBrokingRow {
  id: string
  title: string
  locality: string
  type: string
  priceDisplay: string
  askingPriceRupees: number | null
  commissionSplit: string
  ownerSplitPct: number | null
  partnerSplitPct: number | null
  visibility: CoBrokingVisibility
  validUntil: string | null
  status: string
  agreementStatus: CoBrokingAgreementStatus
  agreementUpdatedAt: string | null
  agreementUpdatedById: string | null
  agreementHistory: AgreementHistoryEntry[]
  sharedByAgent: string
  partnerAgencyName: string
  partnerReraVerified: boolean
  isOwnerCompany: boolean
  ownerContactHidden: true
  createdAt: string
}

interface CoBrokingRequestRow {
  id: string
  listingId: string
  listingTitle: string
  listingLocality: string
  commissionSplit: string
  isOwner: boolean
  isRequester: boolean
  requesterAgencyName: string
  requesterReraVerified: boolean
  ownerAgencyName: string
  ownerReraVerified: boolean
  status: "Pending" | "Accepted" | "Declined" | "Withdrawn"
  message: string
  respondedByName: string | null
  respondedAt: string | null
  createdAt: string
}

interface InventoryPropOption {
  id: string
  title: string
  locality: string
  bhk: string
  priceRupees: number | null
  priceDisplay: string
}

interface CoBrokingPayload {
  listings: CoBrokingRow[]
  totalFiltered: number
  page: number
  limit: number
  totalPages: number
  availableLocalities: string[]
  kpis: {
    networkPool: number
    activeAgreements: number
    pendingSplits: number
    pipelineValueRupees: number
  }
  properties: InventoryPropOption[]
  requests: CoBrokingRequestRow[]
  callerAgency: {
    name: string
    reraSaved: boolean
    partnerReraVerified: boolean
  }
}

function CoBrokingNetworkInner() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const qParam = searchParams.get("q") || ""
  const localityParam = searchParams.get("locality") || "all"
  const splitParam = searchParams.get("split") || "all"
  const statusParam = searchParams.get("status") || "all"
  const pageParam = Math.max(1, Number(searchParams.get("page") || "1") || 1)

  const [searchInput, setSearchInput] = React.useState(qParam)
  const [data, setData] = React.useState<CoBrokingPayload | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = React.useState(0)

  // Share Listing Modal
  const [shareModalOpen, setShareModalOpen] = React.useState(false)
  const [sharePropId, setSharePropId] = React.useState("")
  const [splitMode, setSplitMode] = React.useState<"50/50" | "60/40" | "70/30" | "custom">("50/50")
  const [ownerSplitPct, setOwnerSplitPct] = React.useState(50)
  const [partnerSplitPct, setPartnerSplitPct] = React.useState(50)
  const [shareVisibility, setShareVisibility] = React.useState<CoBrokingVisibility>("TENANT")
  const [shareValidUntil, setShareValidUntil] = React.useState("")
  const [isSharing, setIsSharing] = React.useState(false)

  // Agreement Terms Modal
  const [contractTarget, setContractTarget] = React.useState<CoBrokingRow | null>(null)
  const [nextAgreementStatus, setNextAgreementStatus] =
    React.useState<CoBrokingAgreementStatus>("Sent")
  const [agreementNote, setAgreementNote] = React.useState("")
  const [isSavingAgreement, setIsSavingAgreement] = React.useState(false)

  // Partner Co-Broke Request Modal
  const [requestTarget, setRequestTarget] = React.useState<CoBrokingRow | null>(null)
  const [requestMessage, setRequestMessage] = React.useState("")
  const [isSendingRequest, setIsSendingRequest] = React.useState(false)
  const [respondingId, setRespondingId] = React.useState<string | null>(null)

  const updateUrlParams = React.useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString())
      for (const [k, v] of Object.entries(updates)) {
        if (!v || v === "all" || (k === "page" && v === "1")) {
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

  // Debounce search query -> URL param
  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== qParam) {
        updateUrlParams({ q: searchInput.trim() || null, page: "1" })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [qParam, searchInput, updateUrlParams])

  // Fetch server-filtered + paginated data whenever URL params or reloadNonce change
  React.useEffect(() => {
    let active = true
    const qs = new URLSearchParams()
    if (qParam) qs.set("q", qParam)
    if (localityParam !== "all") qs.set("locality", localityParam)
    if (splitParam !== "all") qs.set("split", splitParam)
    if (statusParam !== "all") qs.set("status", statusParam)
    qs.set("page", String(pageParam))
    qs.set("limit", "12")

    fetch(`/api/co-broking?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json()
        if (!res.ok) throw new Error(json?.error || "Failed to load co-broking data")
        return json as CoBrokingPayload
      })
      .then((json) => {
        if (!active) return
        setData(json)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(err instanceof Error ? err.message : "Failed to load co-broking data")
      })
      .finally(() => {
        if (!active) return
        setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [qParam, localityParam, splitParam, statusParam, pageParam, reloadNonce])

  const triggerReload = () => {
    setIsLoading(true)
    setReloadNonce((n) => n + 1)
  }

  const listings = data?.listings ?? []
  const properties = data?.properties ?? []
  const requests = data?.requests ?? []
  const kpis = data?.kpis ?? {
    networkPool: 0,
    activeAgreements: 0,
    pendingSplits: 0,
    pipelineValueRupees: 0,
  }
  const availableLocalities = data?.availableLocalities ?? []
  const callerAgency = data?.callerAgency ?? {
    name: "Workspace",
    reraSaved: false,
    partnerReraVerified: false,
  }

  const selectedShareProp = properties.find((p) => p.id === sharePropId) || null
  const splitValidation = validateCommissionSplitPair(ownerSplitPct, partnerSplitPct)

  const openShareModal = () => {
    if (properties.length === 0) return
    setSharePropId(properties[0].id)
    setSplitMode("50/50")
    setOwnerSplitPct(50)
    setPartnerSplitPct(50)
    setShareVisibility("TENANT")
    setShareValidUntil("")
    setShareModalOpen(true)
  }

  const handleSplitPresetChange = (mode: "50/50" | "60/40" | "70/30" | "custom") => {
    setSplitMode(mode)
    if (mode === "50/50") {
      setOwnerSplitPct(50)
      setPartnerSplitPct(50)
    } else if (mode === "60/40") {
      setOwnerSplitPct(60)
      setPartnerSplitPct(40)
    } else if (mode === "70/30") {
      setOwnerSplitPct(70)
      setPartnerSplitPct(30)
    }
  }

  const handleShareSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sharePropId) {
      toast.error("Select a property from your inventory.")
      return
    }
    if (!splitValidation.valid) {
      toast.error(splitValidation.error || "Splits must sum to 100%")
      return
    }

    setIsSharing(true)
    try {
      const res = await fetch("/api/co-broking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_listing",
          propertyId: sharePropId,
          ownerSplitPct: splitValidation.ownerSplitPct,
          partnerSplitPct: splitValidation.partnerSplitPct,
          visibility: shareVisibility,
          validUntil: shareValidUntil || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Failed to share listing")
      setShareModalOpen(false)
      toast.success("Listing added to Co-broking pool")
      triggerReload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Share failed")
    } finally {
      setIsSharing(false)
    }
  }

  const openContractModal = (row: CoBrokingRow) => {
    setContractTarget(row)
    setNextAgreementStatus(row.agreementStatus)
    setAgreementNote("")
  }

  const handleUpdateAgreement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contractTarget) return
    setIsSavingAgreement(true)
    try {
      const res = await fetch("/api/co-broking", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_agreement",
          id: contractTarget.id,
          agreementStatus: nextAgreementStatus,
          note: agreementNote.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Failed to update agreement status")
      setContractTarget(null)
      toast.success(`Agreement terms recorded as "${nextAgreementStatus}"`)
      triggerReload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed")
    } finally {
      setIsSavingAgreement(false)
    }
  }

  const handleSendCoBrokeRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!requestTarget) return
    setIsSendingRequest(true)
    try {
      const res = await fetch("/api/co-broking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request_cobroke",
          listingId: requestTarget.id,
          message: requestMessage.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Could not submit co-broking request")
      setRequestTarget(null)
      setRequestMessage("")
      toast.success("Co-broking request sent to listing agency")
      triggerReload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed")
    } finally {
      setIsSendingRequest(false)
    }
  }

  const handleRespondRequest = async (
    requestId: string,
    status: "Accepted" | "Declined" | "Withdrawn"
  ) => {
    setRespondingId(requestId)
    try {
      const res = await fetch("/api/co-broking", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "respond_request",
          requestId,
          status,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Action failed")
      toast.success(`Co-broking request ${status.toLowerCase()}`)
      triggerReload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed")
    } finally {
      setRespondingId(null)
    }
  }

  const todayIso = new Date().toISOString().slice(0, 10)

  return (
    <TooltipProvider>
      <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
        {/* 1. Header Toolbar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
                Co-broking Network
              </h1>
              {callerAgency.partnerReraVerified ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
                  <ShieldCheck className="size-3" />
                  Verified Partner
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  <Handshake className="size-3" />
                  Partner Network · RERA Unverified
                </span>
              )}
            </div>
            <p className="text-sm text-[#5B6B65] mt-0.5">
              Share inventory internally or across partner agencies, record manual commission splits, and manage partner requests.
            </p>
          </div>

          <span
            title={
              properties.length === 0
                ? "Add at least one property in Inventory before sharing to Co-broking."
                : "Share an existing property listing"
            }
          >
            <Button
              type="button"
              disabled={properties.length === 0 || isLoading}
              onClick={openShareModal}
              className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="size-4" />
              <span>Share My Listing</span>
            </Button>
          </span>
        </div>

        {loadError && (
          <Card className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl flex items-center justify-between">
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

        {/* 2. KPI Scorecards with Explicit Formula Tooltips */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <div className="flex items-center justify-between text-[#5B6B65]">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold uppercase tracking-wider">Network Pool</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="cursor-pointer">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs text-[11px]">
                    {COBROKING_KPI_TOOLTIPS.NETWORK_POOL}
                  </TooltipContent>
                </Tooltip>
              </div>
              <Building2 className="size-4 text-[#0F766E]" />
            </div>
            <div className="text-2xl font-black text-[#14211C] mt-2">
              {isLoading ? "…" : kpis.networkPool}
            </div>
            <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
              Accessible shared listings
            </span>
          </Card>

          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <div className="flex items-center justify-between text-[#5B6B65]">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold uppercase tracking-wider">Active Agreements</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="cursor-pointer">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs text-[11px]">
                    {COBROKING_KPI_TOOLTIPS.ACTIVE_AGREEMENTS}
                  </TooltipContent>
                </Tooltip>
              </div>
              <FileCheck className="size-4 text-[#0F766E]" />
            </div>
            <div className="text-2xl font-black text-[#0F766E] mt-2">
              {isLoading ? "…" : kpis.activeAgreements}
            </div>
            <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
              Mutually signed terms recorded
            </span>
          </Card>

          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <div className="flex items-center justify-between text-[#5B6B65]">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold uppercase tracking-wider">Pending Splits</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="cursor-pointer">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs text-[11px]">
                    {COBROKING_KPI_TOOLTIPS.PENDING_SPLITS}
                  </TooltipContent>
                </Tooltip>
              </div>
              <Clock className="size-4 text-[#D97706]" />
            </div>
            <div className="text-2xl font-black text-[#D97706] mt-2">
              {isLoading ? "…" : kpis.pendingSplits}
            </div>
            <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
              Draft / Sent / Partner signed
            </span>
          </Card>

          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <div className="flex items-center justify-between text-[#5B6B65]">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold uppercase tracking-wider">Pipeline Value</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="cursor-pointer">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs text-[11px]">
                    {COBROKING_KPI_TOOLTIPS.PIPELINE_VALUE}
                  </TooltipContent>
                </Tooltip>
              </div>
              <Percent className="size-4 text-[#0F766E]" />
            </div>
            <div className="text-2xl font-black text-[#14211C] mt-2">
              {isLoading
                ? "…"
                : kpis.pipelineValueRupees > 0
                ? formatInrCompact(kpis.pipelineValueRupees, { isPaise: false })
                : "—"}
            </div>
            <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
              Asking value with active agreements
            </span>
          </Card>
        </div>

        {/* 3. Search & URL-Synced Filters */}
        <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative w-full md:flex-1 md:min-w-[280px]">
            <Search className="absolute left-3 top-2.5 size-4 text-[#5B6B65]" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title, locality, partner agency..."
              className="pl-9 h-9 text-xs bg-[#F6F7F5] border-[#E3E7E4] w-full"
            />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-40">
              <Select
                value={localityParam}
                onValueChange={(v) => updateUrlParams({ locality: v, page: "1" })}
              >
                <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl cursor-pointer">
                  <SelectValue>
                    {localityParam === "all" ? "All Localities" : localityParam}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Localities</SelectItem>
                  {availableLocalities.map((loc) => (
                    <SelectItem key={loc} value={loc}>
                      {loc}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-32">
              <Select
                value={splitParam}
                onValueChange={(v) => updateUrlParams({ split: v, page: "1" })}
              >
                <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl cursor-pointer">
                  <SelectValue>{splitParam === "all" ? "All Splits" : splitParam}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Splits</SelectItem>
                  <SelectItem value="50/50">50 / 50</SelectItem>
                  <SelectItem value="60/40">60 / 40</SelectItem>
                  <SelectItem value="70/30">70 / 30</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-40">
              <Select
                value={statusParam}
                onValueChange={(v) => updateUrlParams({ status: v, page: "1" })}
              >
                <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl cursor-pointer">
                  <SelectValue>{statusParam === "all" ? "All Status" : statusParam}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  {COBROKING_AGREEMENT_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <span className="text-xs font-semibold text-[#5B6B65] pl-1">
              {data?.totalFiltered ?? 0} {(data?.totalFiltered ?? 0) === 1 ? "listing" : "listings"}
            </span>
          </div>
        </Card>

        {/* 4. Co-broking Pool Table */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
            <div>
              <h3 className="font-bold text-base text-[#14211C]">Co-broking Network Pool</h3>
              <p className="text-xs text-[#5B6B65]">
                Whitelisted listing summaries only — agreement terms recorded manually with audit history (owner contacts stay hidden).
              </p>
            </div>
            <span className="text-xs font-bold text-[#0F766E] bg-[#E6F4F1] px-3 py-1 rounded-full shrink-0">
              Agreement Terms Recorded
            </span>
          </div>

          {isLoading ? (
            <div className="space-y-3 py-4">
              <Skeleton className="h-12 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-3 px-3 font-bold">Listing &amp; Visibility</th>
                    <th className="py-3 px-3 font-bold">Shared By Agency</th>
                    <th className="py-3 px-3 font-bold">Asking Price</th>
                    <th className="py-3 px-3 font-bold text-center">Split</th>
                    <th className="py-3 px-3 font-bold text-center">Agreement Terms</th>
                    <th className="py-3 px-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {listings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-[#5B6B65]">
                        <div>No co-broking listings match your current filters.</div>
                        {(qParam || localityParam !== "all" || splitParam !== "all" || statusParam !== "all") && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSearchInput("")
                              updateUrlParams({
                                q: null,
                                locality: null,
                                split: null,
                                status: null,
                                page: "1",
                              })
                            }}
                            className="mt-3 text-xs h-8 cursor-pointer"
                          >
                            Clear Filters
                          </Button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    listings.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F9FAF9] transition-colors">
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-[#14211C] text-sm">{item.title}</div>
                          <div className="text-[11px] text-[#5B6B65] flex items-center gap-2 mt-0.5 flex-wrap">
                            <span className="font-semibold text-[#0F766E]">{item.type}</span>
                            <span>·</span>
                            <span>{item.locality}</span>
                            <span>·</span>
                            <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-semibold">
                              {item.visibility === "NETWORK" ? "Network Visible" : "Tenant Only"}
                            </span>
                            {item.validUntil && (
                              <span>
                                · Valid until{" "}
                                {new Date(item.validUntil).toLocaleDateString("en-IN")}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-[#14211C] flex items-center gap-1.5">
                            <span>{item.partnerAgencyName}</span>
                            {item.partnerReraVerified && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#E6F4F1] text-[#0F766E] text-[10px] font-bold">
                                <ShieldCheck className="size-2.5" />
                                Verified
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[#5B6B65] block">
                            Advisor: {item.sharedByAgent}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 font-extrabold text-[#14211C] text-sm">
                          {item.priceDisplay}
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-extrabold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
                            {item.commissionSplit}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              item.agreementStatus === "Signed by both"
                                ? "bg-[#D1FAE5] text-[#065F46]"
                                : item.agreementStatus === "Signed by partner"
                                ? "bg-[#DBEAFE] text-[#1E40AF]"
                                : item.agreementStatus === "Sent"
                                ? "bg-[#FEF3C7] text-[#92400E]"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {item.agreementStatus}
                          </span>
                          {item.agreementUpdatedAt && (
                            <span className="text-[10px] text-[#5B6B65] block mt-0.5">
                              {new Date(item.agreementUpdatedAt).toLocaleDateString("en-IN")}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {!item.isOwnerCompany && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => setRequestTarget(item)}
                                className="text-xs h-8 px-3 rounded-xl font-bold bg-[#0F766E] hover:bg-[#0d655e] text-white cursor-pointer"
                              >
                                <Send className="size-3.5 mr-1" />
                                Request Co-broke
                              </Button>
                            )}

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openContractModal(item)}
                              className="text-xs h-8 px-3 rounded-xl border-[#D1D5DB] text-[#14211C] hover:bg-[#EEF1EF] cursor-pointer"
                            >
                              <FileText className="size-3.5 mr-1" />
                              Agreement Terms
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#EEF1EF] text-xs">
              <span className="text-[#5B6B65]">
                Page {data.page} of {data.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={data.page <= 1}
                  onClick={() => updateUrlParams({ page: String(data.page - 1) })}
                  className="h-8 px-2.5 text-xs cursor-pointer"
                >
                  <ChevronLeft className="size-3.5 mr-1" />
                  Prev
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={data.page >= data.totalPages}
                  onClick={() => updateUrlParams({ page: String(data.page + 1) })}
                  className="h-8 px-2.5 text-xs cursor-pointer"
                >
                  Next
                  <ChevronRight className="size-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* 5. Co-broking Requests Panel (Caller is Owner OR Requester only) */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-bold text-base text-[#14211C]">Co-broking Requests</h3>
              <p className="text-xs text-[#5B6B65]">
                Incoming requests from partner agencies and outgoing requests your workspace submitted.
              </p>
            </div>
            <span className="text-xs font-bold text-[#0F766E] bg-[#E6F4F1] px-2.5 py-1 rounded-full">
              {requests.length} {requests.length === 1 ? "Request" : "Requests"}
            </span>
          </div>

          {requests.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#5B6B65] border border-dashed border-[#D1D5DB] rounded-xl">
              No co-broking requests yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-2.5 px-3 font-bold">Listing</th>
                    <th className="py-2.5 px-3 font-bold">Partner Party</th>
                    <th className="py-2.5 px-3 font-bold">Message</th>
                    <th className="py-2.5 px-3 font-bold text-center">Status</th>
                    <th className="py-2.5 px-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {requests.map((reqItem) => (
                    <tr key={reqItem.id} className="hover:bg-[#F9FAF9]">
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#14211C]">{reqItem.listingTitle}</div>
                        <div className="text-[11px] text-[#5B6B65]">
                          {reqItem.listingLocality} · Split {reqItem.commissionSplit}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#14211C]">
                          {reqItem.isOwner
                            ? `From: ${reqItem.requesterAgencyName}`
                            : `To: ${reqItem.ownerAgencyName}`}
                        </div>
                        <div className="text-[10px] text-[#5B6B65]">
                          {new Date(reqItem.createdAt).toLocaleDateString("en-IN")}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#5B6B65] max-w-xs truncate">
                        {reqItem.message || "—"}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            reqItem.status === "Accepted"
                              ? "bg-[#D1FAE5] text-[#065F46]"
                              : reqItem.status === "Declined" || reqItem.status === "Withdrawn"
                              ? "bg-[#FEE2E2] text-[#991B1B]"
                              : "bg-[#FEF3C7] text-[#92400E]"
                          }`}
                        >
                          {reqItem.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {reqItem.status === "Pending" && reqItem.isOwner && (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              disabled={respondingId === reqItem.id}
                              onClick={() => void handleRespondRequest(reqItem.id, "Accepted")}
                              className="bg-[#0F766E] hover:bg-[#0d655e] text-white h-7 px-2.5 text-[11px] rounded-lg cursor-pointer"
                            >
                              <Check className="size-3 mr-1" />
                              Accept
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={respondingId === reqItem.id}
                              onClick={() => void handleRespondRequest(reqItem.id, "Declined")}
                              className="text-[#DC2626] border-[#FCA5A5] h-7 px-2.5 text-[11px] rounded-lg cursor-pointer"
                            >
                              <X className="size-3 mr-1" />
                              Decline
                            </Button>
                          </div>
                        )}

                        {reqItem.status === "Pending" && reqItem.isRequester && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={respondingId === reqItem.id}
                            onClick={() => void handleRespondRequest(reqItem.id, "Withdrawn")}
                            className="text-[#5B6B65] h-7 px-2.5 text-[11px] rounded-lg cursor-pointer"
                          >
                            Withdraw
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* 6. Share My Listing Modal with Split Sum Validation & Partner Preview */}
        <Dialog open={shareModalOpen} onOpenChange={setShareModalOpen}>
          <DialogContent className="sm:max-w-lg bg-white border border-[#E3E7E4] rounded-2xl p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Share Inventory to Co-broking Pool
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Only whitelisted property attributes are exposed. Owner contact details remain hidden.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleShareSubmit} className="space-y-4 text-xs mt-2">
              <div>
                <Label className="text-xs font-bold text-[#14211C]">Select Inventory Property</Label>
                <Select value={sharePropId} onValueChange={setSharePropId}>
                  <SelectTrigger className="mt-1 w-full h-9 text-xs font-semibold bg-[#F6F7F5] border border-[#D1D5DB] rounded-xl">
                    <SelectValue placeholder="Choose property">
                      {selectedShareProp
                        ? `${selectedShareProp.title} · ${selectedShareProp.locality}`
                        : "Choose property"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {properties.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.title} · {p.bhk} ({p.locality}) — {p.priceDisplay}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Commission Split</Label>
                  <Select
                    value={splitMode}
                    onValueChange={(v) =>
                      handleSplitPresetChange(v as "50/50" | "60/40" | "70/30" | "custom")
                    }
                  >
                    <SelectTrigger className="mt-1 w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl">
                      <SelectValue>{splitMode === "custom" ? "Custom Split" : splitMode}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="50/50">50 / 50</SelectItem>
                      <SelectItem value="60/40">60 / 40</SelectItem>
                      <SelectItem value="70/30">70 / 30</SelectItem>
                      <SelectItem value="custom">Custom %</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Visibility Scope</Label>
                  <Select
                    value={shareVisibility}
                    onValueChange={(v) => setShareVisibility(v as CoBrokingVisibility)}
                  >
                    <SelectTrigger className="mt-1 w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl">
                      <SelectValue>
                        {shareVisibility === "NETWORK"
                          ? "Partner Network"
                          : "Tenant Only"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TENANT">Tenant Only (Internal)</SelectItem>
                      <SelectItem value="NETWORK">Partner Network (Cross-Tenant)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {splitMode === "custom" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs font-bold">Owner Agency Split %</Label>
                    <Input
                      type="number"
                      min={1}
                      max={99}
                      step={0.5}
                      value={ownerSplitPct}
                      onChange={(e) => setOwnerSplitPct(Number(e.target.value))}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-xs font-bold">Partner Agency Split %</Label>
                    <Input
                      type="number"
                      min={1}
                      max={99}
                      step={0.5}
                      value={partnerSplitPct}
                      onChange={(e) => setPartnerSplitPct(Number(e.target.value))}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                </div>
              )}

              {!splitValidation.valid && (
                <p className="text-[11px] text-[#DC2626] font-semibold">
                  {splitValidation.error}
                </p>
              )}

              <div>
                <Label className="text-xs font-bold text-[#14211C]">
                  Validity Date (Optional)
                </Label>
                <Input
                  type="date"
                  min={todayIso}
                  value={shareValidUntil}
                  onChange={(e) => setShareValidUntil(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              {/* Partner-Visible Field Preview */}
              {selectedShareProp && (
                <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[11px] uppercase tracking-wider text-[#0F766E]">
                      Partner View Preview
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-[#5B6B65]">
                      <EyeOff className="size-3" />
                      Owner/Lead PII Hidden
                    </span>
                  </div>
                  <div className="font-bold text-xs text-[#14211C]">
                    {selectedShareProp.title} · {selectedShareProp.locality}
                  </div>
                  <div className="text-[11px] text-[#5B6B65]">
                    {selectedShareProp.bhk} · {selectedShareProp.priceDisplay} · Split:{" "}
                    {splitValidation.valid ? splitValidation.label : "Invalid"} ·{" "}
                    {shareVisibility === "NETWORK" ? "Visible to partner agencies" : "Tenant only"}
                  </div>
                </div>
              )}

              <DialogFooter className="gap-2 pt-2 border-t border-[#EEF1EF]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShareModalOpen(false)}
                  className="text-xs rounded-xl h-9"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSharing || !splitValidation.valid}
                  className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl h-9 cursor-pointer"
                >
                  {isSharing ? "Sharing..." : "Publish Listing"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* 7. Agreement Terms & Manual History Modal */}
        <Dialog
          open={Boolean(contractTarget)}
          onOpenChange={(open) => !open && setContractTarget(null)}
        >
          <DialogContent className="sm:max-w-lg bg-white border border-[#E3E7E4] rounded-2xl p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                <FileText className="size-5 text-[#0F766E]" />
                <span>Co-broking Agreement Terms Recorded</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Manual agreement tracking (no integrated e-signature). Every change records actor ID, timestamp, and AuditLog.
              </DialogDescription>
            </DialogHeader>

            {contractTarget && (
              <form onSubmit={handleUpdateAgreement} className="space-y-4 text-xs mt-2">
                <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#5B6B65]">Property:</span>
                    <span className="font-bold text-[#14211C]">{contractTarget.title}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5B6B65]">Listing Agency:</span>
                    <span className="font-semibold text-[#14211C]">
                      {contractTarget.partnerAgencyName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5B6B65]">Commission Split:</span>
                    <span className="font-extrabold text-[#0F766E]">
                      {contractTarget.commissionSplit}
                    </span>
                  </div>
                </div>

                {/* History Timeline */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Recorded Status History</Label>
                  <div className="max-h-36 overflow-y-auto border border-[#E3E7E4] rounded-xl p-2.5 space-y-2 bg-[#FAFAFA]">
                    {contractTarget.agreementHistory.length === 0 ? (
                      <div className="text-[11px] text-[#5B6B65]">No status history recorded yet.</div>
                    ) : (
                      contractTarget.agreementHistory.map((h, idx) => (
                        <div key={idx} className="text-[11px] flex justify-between gap-2">
                          <div>
                            <strong className="text-[#14211C]">{h.status}</strong> by {h.actorName}
                            {h.note ? ` — ${h.note}` : ""}
                          </div>
                          <span className="text-[#5B6B65] shrink-0">
                            {new Date(h.at).toLocaleString("en-IN")}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs font-bold">Update Agreement Status</Label>
                    <Select
                      value={nextAgreementStatus}
                      onValueChange={(v) =>
                        setNextAgreementStatus(v as CoBrokingAgreementStatus)
                      }
                    >
                      <SelectTrigger className="mt-1 h-9 text-xs font-semibold">
                        <SelectValue>{nextAgreementStatus}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {COBROKING_AGREEMENT_STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>
                            {st}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs font-bold">Note (Optional)</Label>
                    <Input
                      value={agreementNote}
                      onChange={(e) => setAgreementNote(e.target.value)}
                      placeholder="e.g. Signed PDF filed offline"
                      className="mt-1 h-9 text-xs"
                    />
                  </div>
                </div>

                <DialogFooter className="gap-2 pt-2 border-t border-[#EEF1EF]">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setContractTarget(null)}
                    className="text-xs h-9 rounded-xl"
                  >
                    Close
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSavingAgreement}
                    className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold h-9 rounded-xl cursor-pointer"
                  >
                    <CheckCircle2 className="size-3.5 mr-1.5" />
                    {isSavingAgreement ? "Recording..." : "Record Agreement Status"}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>

        {/* 8. Request Co-broke Modal */}
        <Dialog
          open={Boolean(requestTarget)}
          onOpenChange={(open) => !open && setRequestTarget(null)}
        >
          <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-[#14211C]">
                Request Co-broking Access
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Send a partnership request for &quot;{requestTarget?.title}&quot; ({requestTarget?.commissionSplit} split).
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSendCoBrokeRequest} className="space-y-3 text-xs mt-2">
              <Input
                value={requestMessage}
                onChange={(e) => setRequestMessage(e.target.value)}
                placeholder="Optional non-PII note (e.g. Have qualified 3BHK buyer ready for site visit)"
                className="text-xs h-9"
              />
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRequestTarget(null)}
                  className="text-xs h-8"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSendingRequest}
                  className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-8 cursor-pointer"
                >
                  {isSendingRequest ? "Sending..." : "Send Request"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  )
}

export default function CoBrokingPage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-8 space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-32 w-full" />
        </div>
      }
    >
      <CoBrokingNetworkInner />
    </React.Suspense>
  )
}
