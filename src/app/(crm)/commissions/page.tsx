"use client"

import * as React from "react"
import {
  AlertTriangle,
  Banknote,
  Building,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  User,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { useCrmStore } from "@/hooks/use-crm-store"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { toast } from "sonner"
import { getIndianFinancialQuarterLabel } from "@/lib/utils/indian-fy"
import { formatInrExact } from "@/lib/utils/money-format"
import { computeCommissionServerSide } from "@/lib/services/commission-math"
import { ConfirmActionDialog } from "@/components/ui/confirm-dialog"
import { TenantTaxConfigState } from "@/lib/validation/tax-config"

interface CommissionDealRow {
  id: string
  leadId: string
  leadName: string
  propertyId: string | null
  propertyTitle: string
  locality: string
  builder: string
  dealValueInr: string
  dealValueFormatted: string
  commissionRate: number
  commissionInr: string
  commissionFormatted: string
  gstRatePct: number | null
  gstAmountInr: string | null
  gstFormatted: string
  tdsRatePct: number | null
  tdsAmountInr: string | null
  tdsFormatted: string
  netPayableInr: string | null
  netPayableFormatted: string
  agentSplitPct: number | null
  agentSplitAmountInr: string | null
  agentSplitFormatted: string
  legacyAgentSplitDisplay: string | null
  agentId: string | null
  agentName: string
  status: string
  rawStatus: string
  isOverdueBySla: boolean
  daysSinceInvoice: number | null
  invoicedAt: string | null
  receivedAt: string | null
  date: string
}

interface CommissionsPayload {
  success: boolean
  scope: "team" | "self"
  slaDays: number
  taxConfig: TenantTaxConfigState
  deals: CommissionDealRow[]
  counts: {
    all: number
    received: number
    invoiced: number
    pending: number
    overdue: number
  }
  metrics: {
    receivedFormatted: string
    receivedCount: number
    pendingFormatted: string
    pendingCount: number
    overdueFormatted: string
    overdueCount: number
    agentSplitsFormatted: string
    trackedSplitsCount: number
  }
  options: {
    agents: Array<{ id: string; name: string; role: string }>
    leads: Array<{
      id: string
      name: string
      bhk: string | null
      locality: string | null
      status: string
    }>
    properties: Array<{
      id: string
      title: string
      locality: string
      builder: string
      priceRupees: number
      priceDisplay: string
    }>
  }
}

export default function CommissionsPage() {
  const { store } = useCrmStore()
  const activeAgent = useActiveAgent()
  const isAdmin = String(activeAgent.role || "").toUpperCase() === "ADMIN"

  // Server data + filters
  const [data, setData] = React.useState<CommissionsPayload | null>(null)
  const [isLoading, setIsLoading] = React.useState<boolean>(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = React.useState<number>(0)
  const [filterStatus, setFilterStatus] = React.useState<string>("all")
  const [searchInput, setSearchInput] = React.useState<string>("")
  const [appliedSearch, setAppliedSearch] = React.useState<string>("")

  // Record Closed Deal form state
  const [dealModalOpen, setDealModalOpen] = React.useState<boolean>(false)
  const [selectedLeadId, setSelectedLeadId] = React.useState<string>("")
  const [selectedPropId, setSelectedPropId] = React.useState<string>("")
  const [propertyTitle, setPropertyTitle] = React.useState<string>("")
  const [locality, setLocality] = React.useState<string>("")
  const [builder, setBuilder] = React.useState<string>("")
  const [dealValueRupees, setDealValueRupees] = React.useState<string>("")
  const [commissionRate, setCommissionRate] = React.useState<string>("2.0")
  const [agentSplitPct, setAgentSplitPct] = React.useState<string>("50")
  const [agencySplitPct, setAgencySplitPct] = React.useState<string>("50")
  const [selectedAgentId, setSelectedAgentId] = React.useState<string>("")
  const [initialStatus, setInitialStatus] = React.useState<"Invoice sent" | "Pending">(
    "Invoice sent"
  )
  const [dealFormError, setDealFormError] = React.useState<string | null>(null)
  const [isCreatingDeal, setIsCreatingDeal] = React.useState<boolean>(false)

  // Tax Settings Modal (Admin Only)
  const [taxModalOpen, setTaxModalOpen] = React.useState<boolean>(false)
  const [cfgSacCode, setCfgSacCode] = React.useState<string>("")
  const [cfgGstRate, setCfgGstRate] = React.useState<string>("")
  const [cfgTdsApplicable, setCfgTdsApplicable] = React.useState<boolean>(false)
  const [cfgTdsRate, setCfgTdsRate] = React.useState<string>("0")
  const [cfgAgencyPan, setCfgAgencyPan] = React.useState<string>("")
  const [taxError, setTaxError] = React.useState<string | null>(null)
  const [isSavingTax, setIsSavingTax] = React.useState<boolean>(false)

  // Invoice modal, Status update, Export confirm
  const [invoiceModalDeal, setInvoiceModalDeal] =
    React.useState<CommissionDealRow | null>(null)
  const [pendingStatusChange, setPendingStatusChange] = React.useState<{
    deal: CommissionDealRow
    nextStatus: string
  } | null>(null)
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState<boolean>(false)
  const [exportConfirmOpen, setExportConfirmOpen] = React.useState<boolean>(false)
  const [isExporting, setIsExporting] = React.useState<boolean>(false)

  React.useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ status: filterStatus })
    if (appliedSearch) params.set("search", appliedSearch)

    fetch(`/api/commissions?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(body?.error || `Failed to load commissions (${res.status})`)
        }
        return body as CommissionsPayload
      })
      .then((payload) => {
        setData(payload)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setLoadError(
          err instanceof Error ? err.message : "Failed to load commissions ledger."
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => controller.abort()
  }, [filterStatus, appliedSearch, reloadNonce])

  const triggerReload = () => {
    setIsLoading(true)
    setLoadError(null)
    setReloadNonce((n) => n + 1)
  }

  const taxConfig = data?.taxConfig
  const deals = data?.deals || []
  const counts = data?.counts || { all: 0, received: 0, invoiced: 0, pending: 0, overdue: 0 }
  const metrics = data?.metrics
  const slaDays = data?.slaDays ?? 45
  const isSelfScope = data?.scope === "self"

  const handlePropertySelect = (propId: string) => {
    setSelectedPropId(propId)
    const prop = data?.options.properties.find((p) => p.id === propId)
    if (prop) {
      setPropertyTitle(prop.title)
      setLocality(prop.locality || "")
      setBuilder(prop.builder || "")
      if (prop.priceRupees > 0) {
        setDealValueRupees(String(prop.priceRupees))
      }
    }
  }

  const handleOpenTaxConfig = () => {
    setTaxError(null)
    setCfgSacCode(taxConfig?.sacCode || "")
    setCfgGstRate(
      taxConfig?.gstRatePct !== null && taxConfig?.gstRatePct !== undefined
        ? String(taxConfig.gstRatePct)
        : ""
    )
    setCfgTdsApplicable(Boolean(taxConfig?.tdsApplicable))
    setCfgTdsRate(
      taxConfig?.tdsRatePct !== null && taxConfig?.tdsRatePct !== undefined
        ? String(taxConfig.tdsRatePct)
        : "0"
    )
    setCfgAgencyPan(taxConfig?.agencyPan || "")
    setTaxModalOpen(true)
  }

  const handleSaveTaxConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setTaxError(null)
    const sac = cfgSacCode.trim()
    const gstNum = Number(cfgGstRate)
    const tdsNum = cfgTdsApplicable ? Number(cfgTdsRate) : 0
    const pan = cfgAgencyPan.trim().toUpperCase()

    if (!/^\d{6}$/.test(sac)) {
      setTaxError("SAC code must be exactly 6 digits (confirm with your CA).")
      return
    }
    if (!Number.isFinite(gstNum) || gstNum < 0 || gstNum > 28) {
      setTaxError("GST rate % must be between 0 and 28.")
      return
    }
    if (cfgTdsApplicable && (!Number.isFinite(tdsNum) || tdsNum <= 0 || tdsNum > 20)) {
      setTaxError("Enter a valid TDS rate % between 0.01 and 20.")
      return
    }
    if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
      setTaxError("Agency PAN must match ABCDE1234F format.")
      return
    }

    setIsSavingTax(true)
    try {
      const res = await fetch("/api/commissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_tax_config",
          taxConfig: {
            sacCode: sac,
            gstRatePct: gstNum,
            tdsApplicable: cfgTdsApplicable,
            tdsRatePct: tdsNum,
            agencyPan: pan || null,
          },
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setTaxError(body?.error || "Failed to save tax configuration.")
        return
      }
      setTaxModalOpen(false)
      triggerReload()
      toast.success("Organisation SAC & Tax Configuration Saved")
    } catch {
      setTaxError("Network error while saving tax configuration.")
    } finally {
      setIsSavingTax(false)
    }
  }

  // Live Decimal-safe preview for Record Closed Deal modal
  const livePreview = React.useMemo(() => {
    const val = Number(dealValueRupees)
    const rate = Number(commissionRate)
    const agSplit = Number(agentSplitPct)
    const coSplit = Number(agencySplitPct)
    if (
      !Number.isFinite(val) ||
      val <= 0 ||
      !Number.isFinite(rate) ||
      rate <= 0 ||
      !Number.isFinite(agSplit) ||
      !Number.isFinite(coSplit) ||
      Math.abs(agSplit + coSplit - 100) >= 0.001
    ) {
      return null
    }
    try {
      return computeCommissionServerSide({
        dealValueRupees: dealValueRupees.trim(),
        brokerageRatePct: commissionRate.trim(),
        agentSplitPct: agentSplitPct.trim(),
        gstRatePct: taxConfig?.isConfigured ? taxConfig.gstRatePct : null,
        tdsRatePct:
          taxConfig?.isConfigured && taxConfig.tdsApplicable
            ? taxConfig.tdsRatePct
            : null,
      })
    } catch {
      return null
    }
  }, [dealValueRupees, commissionRate, agentSplitPct, agencySplitPct, taxConfig])

  const handleCreateDealSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setDealFormError(null)

    const valNum = Number(dealValueRupees)
    const rateNum = Number(commissionRate)
    const agSplitNum = Number(agentSplitPct)
    const coSplitNum = Number(agencySplitPct)

    if (!selectedLeadId) {
      setDealFormError("Select a buyer lead from your CRM pipeline.")
      return
    }
    if (!propertyTitle.trim() || !builder.trim()) {
      setDealFormError("Property title and developer / builder name are required.")
      return
    }
    if (!Number.isFinite(valNum) || valNum <= 0) {
      setDealFormError("Sale consideration must be a positive INR amount.")
      return
    }
    if (!Number.isFinite(rateNum) || rateNum < 0.1 || rateNum > 25) {
      setDealFormError("Brokerage rate % must be between 0.1% and 25%.")
      return
    }
    if (
      !Number.isFinite(agSplitNum) ||
      !Number.isFinite(coSplitNum) ||
      agSplitNum < 0 ||
      coSplitNum < 0 ||
      Math.abs(agSplitNum + coSplitNum - 100) >= 0.001
    ) {
      setDealFormError("Agent split % and Agency split % must total exactly 100%.")
      return
    }

    setIsCreatingDeal(true)
    try {
      const res = await fetch("/api/commissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: selectedLeadId,
          ...(selectedPropId ? { propertyId: selectedPropId } : {}),
          propertyTitle: propertyTitle.trim(),
          locality: locality.trim(),
          builder: builder.trim(),
          dealValueRupees: dealValueRupees.trim(),
          commissionRate: rateNum,
          agentSplitPct: agSplitNum,
          agencySplitPct: coSplitNum,
          ...(selectedAgentId ? { agentId: selectedAgentId } : {}),
          initialStatus,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        setDealFormError(payload?.error || "Failed to record closed deal.")
        return
      }
      setDealModalOpen(false)
      setSelectedLeadId("")
      setSelectedPropId("")
      setPropertyTitle("")
      setLocality("")
      setBuilder("")
      setDealValueRupees("")
      await store.syncFromServer(true)
      triggerReload()
      toast.success("Closed Deal Recorded", {
        description: "Computed commission, tax, and split persisted in PostgreSQL.",
      })
    } catch {
      setDealFormError("Network error while recording deal.")
    } finally {
      setIsCreatingDeal(false)
    }
  }

  const handleConfirmStatusChange = async () => {
    if (!pendingStatusChange) return
    setIsUpdatingStatus(true)
    try {
      const res = await fetch("/api/commissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: pendingStatusChange.deal.id,
          status: pendingStatusChange.nextStatus,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.error || "Failed to update deal status.")
        return
      }
      setPendingStatusChange(null)
      await store.syncFromServer(true)
      triggerReload()
      toast.success("Payout Status Updated")
    } catch {
      toast.error("Network error while updating payout status.")
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  const handleExportGstLedger = async () => {
    if (!isAdmin) return
    setIsExporting(true)
    try {
      const res = await fetch("/api/commissions/export")
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        toast.error(err?.error || "Export failed or rate limited.")
        return
      }
      const disp = res.headers.get("Content-Disposition") || ""
      const match = /filename="?([^";]+)"?/i.exec(disp)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = match?.[1] || "gst-commissions-ledger.csv"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      setExportConfirmOpen(false)
      toast.success("GST Brokerage Ledger Exported", {
        description: "CSV downloaded and AuditLog entry recorded.",
      })
    } catch {
      toast.error("Network error while exporting CSV.")
    } finally {
      setIsExporting(false)
    }
  }

  const handleSendManualReminder = (deal: CommissionDealRow) => {
    const builderName = deal.builder || "Accounts Team"
    const msg = encodeURIComponent(
      `Hello ${builderName},\n\nFollowing up on brokerage invoice for *${deal.leadName} (${deal.propertyTitle})*:\n• Gross Commission (${deal.commissionRate}%): ${formatInrExact(deal.commissionInr)}\n• Net Payable: ${deal.netPayableInr ? formatInrExact(deal.netPayableInr) : formatInrExact(deal.commissionInr)}\n• Status: ${deal.status}\n\nKindly share payment reference when remitted.`
    )
    window.open(`https://wa.me/?text=${msg}`, "_blank", "noopener,noreferrer")
    toast.info("WhatsApp draft opened", {
      description: `Manual payment reminder prepared for ${builderName}.`,
    })
  }

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              {isSelfScope ? "My Splits & Deals" : "Finance & Revenue Desk"}
            </span>
            <span className="text-xs text-[#5B6B65]">
              · {getIndianFinancialQuarterLabel()}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Deals &amp; Commissions Ledger
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Developer brokerage tracking, Decimal-computed tax &amp; splits, and {slaDays}-day invoice SLA monitoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <Button
            type="button"
            variant="outline"
            onClick={triggerReload}
            disabled={isLoading}
            className="h-9 px-3 text-xs border-[#CCD4CE] bg-white cursor-pointer"
          >
            <RefreshCw className={`size-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              onClick={handleOpenTaxConfig}
              className="h-9 px-3 text-xs border-[#CCD4CE] bg-white cursor-pointer"
            >
              <Settings2 className="size-3.5 mr-1.5 text-[#0F766E]" />
              Tax Settings
            </Button>
          )}

          <Button
            type="button"
            disabled={!isAdmin || counts.all === 0 || isExporting || isLoading}
            title={
              !isAdmin
                ? "Admin role required to export GST ledger"
                : counts.all === 0
                  ? "No deals to export"
                  : "Export GST Commissions CSV"
            }
            onClick={() => setExportConfirmOpen(true)}
            className="border border-[#CCD4CE] bg-white text-[#14211C] hover:bg-[#EEF1EF] text-xs h-9 px-3 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="size-3.5 text-[#0F766E]" />
            <span>Export GST Ledger</span>
          </Button>

          <Dialog
            open={dealModalOpen}
            onOpenChange={(open) => {
              setDealModalOpen(open)
              if (!open) setDealFormError(null)
            }}
          >
            <DialogTrigger asChild>
              <Button
                disabled={isLoading || !taxConfig?.isConfigured}
                title={
                  !taxConfig?.isConfigured
                    ? "Configure organisation tax settings (SAC, GST, TDS) first"
                    : "Record Closed Deal"
                }
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 h-9 text-xs flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="size-4" />
                <span>Record Closed Deal</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[580px] max-h-[92vh] overflow-y-auto bg-white border border-[#CCD4CE] text-[#14211C]">
              <form onSubmit={handleCreateDealSubmit}>
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold text-[#14211C]">
                    Record Closed Deal &amp; Brokerage
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#5B6B65]">
                    All commission, GST, TDS, net payable, and split figures are calculated authoritatively on the server.
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-3.5 py-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Buyer / Lead *</Label>
                      <Select value={selectedLeadId} onValueChange={setSelectedLeadId}>
                        <SelectTrigger className="text-xs bg-white border-[#CCD4CE]">
                          <SelectValue placeholder="Select CRM lead..." />
                        </SelectTrigger>
                        <SelectContent>
                          {(data?.options.leads || []).map((l) => (
                            <SelectItem key={l.id} value={l.id} className="text-xs">
                              {l.name} {l.locality ? `· ${l.locality}` : ""} ({l.status})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Linked Property (Optional)</Label>
                      <Select value={selectedPropId} onValueChange={handlePropertySelect}>
                        <SelectTrigger className="text-xs bg-white border-[#CCD4CE]">
                          <SelectValue placeholder="Link inventory unit..." />
                        </SelectTrigger>
                        <SelectContent>
                          {(data?.options.properties || []).map((p) => (
                            <SelectItem key={p.id} value={p.id} className="text-xs">
                              {p.title} ({p.priceDisplay})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Property / Unit Title *</Label>
                      <Input
                        value={propertyTitle}
                        onChange={(e) => setPropertyTitle(e.target.value)}
                        placeholder="e.g. Skyline Tower B-1204"
                        required
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Developer / Builder *</Label>
                      <Input
                        value={builder}
                        onChange={(e) => setBuilder(e.target.value)}
                        placeholder="Developer legal name"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Locality</Label>
                      <Input
                        value={locality}
                        onChange={(e) => setLocality(e.target.value)}
                        placeholder="Micro-market"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Sale Consideration (₹) *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="1"
                        value={dealValueRupees}
                        onChange={(e) => setDealValueRupees(e.target.value)}
                        placeholder="e.g. 15000000"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Brokerage % *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.1"
                        max="25"
                        value={commissionRate}
                        onChange={(e) => setCommissionRate(e.target.value)}
                        required
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Agent Split % *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={agentSplitPct}
                        onChange={(e) => {
                          const v = e.target.value
                          setAgentSplitPct(v)
                          const n = Number(v)
                          if (Number.isFinite(n) && n >= 0 && n <= 100) {
                            setAgencySplitPct(String(Number((100 - n).toFixed(2))))
                          }
                        }}
                        required
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Agency Split % *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={agencySplitPct}
                        onChange={(e) => {
                          const v = e.target.value
                          setAgencySplitPct(v)
                          const n = Number(v)
                          if (Number.isFinite(n) && n >= 0 && n <= 100) {
                            setAgentSplitPct(String(Number((100 - n).toFixed(2))))
                          }
                        }}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Closing Agent</Label>
                      <Select value={selectedAgentId} onValueChange={setSelectedAgentId}>
                        <SelectTrigger className="text-xs bg-white border-[#CCD4CE]">
                          <SelectValue placeholder={`Default: ${activeAgent.name}`} />
                        </SelectTrigger>
                        <SelectContent>
                          {(data?.options.agents || []).map((ag) => (
                            <SelectItem key={ag.id} value={ag.id} className="text-xs">
                              {ag.name} ({ag.role})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold">Initial Invoice Status</Label>
                      <Select
                        value={initialStatus}
                        onValueChange={(v) => setInitialStatus(v as "Invoice sent" | "Pending")}
                      >
                        <SelectTrigger className="text-xs bg-white border-[#CCD4CE]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Invoice sent">Invoice sent (starts {slaDays}d SLA)</SelectItem>
                          <SelectItem value="Pending">Pending (not yet invoiced)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Decimal-Safe Preview */}
                  {livePreview && (
                    <div className="p-3 bg-[#E3F2EF] rounded-lg border border-[#A2D2C8] space-y-1 text-xs text-[#0B4F49]">
                      <div className="flex justify-between font-bold">
                        <span>Gross Commission ({commissionRate}%):</span>
                        <span>{formatInrExact(livePreview.brokerageDecimal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          GST{taxConfig?.isConfigured ? ` (${taxConfig.gstRatePct}%)` : ""}:
                        </span>
                        <span>
                          {livePreview.gstDecimal
                            ? formatInrExact(livePreview.gstDecimal)
                            : "— (Tax settings unconfigured)"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          TDS
                          {taxConfig?.isConfigured && taxConfig.tdsApplicable
                            ? ` (${taxConfig.tdsRatePct}%)`
                            : ""}
                          :
                        </span>
                        <span>
                          {livePreview.tdsDecimal
                            ? `- ${formatInrExact(livePreview.tdsDecimal)}`
                            : "—"}
                        </span>
                      </div>
                      <div className="flex justify-between font-bold border-t border-[#99C7BE] pt-1">
                        <span>Net Payable:</span>
                        <span>{formatInrExact(livePreview.netPayableDecimal)}</span>
                      </div>
                      <div className="flex justify-between text-[11px] pt-0.5">
                        <span>
                          Agent Split ({livePreview.agentSplitPctStr}%):{" "}
                          {formatInrExact(livePreview.agentSplitDecimal)}
                        </span>
                        <span>
                          Agency Share ({livePreview.agencySplitPctStr}%):{" "}
                          {formatInrExact(livePreview.agencyShareDecimal)}
                        </span>
                      </div>
                    </div>
                  )}

                  {dealFormError && (
                    <div className="p-2.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                      {dealFormError}
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button
                    type="submit"
                    disabled={isCreatingDeal}
                    className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2 cursor-pointer"
                  >
                    {isCreatingDeal ? "Recording..." : "Save Deal & Compute Breakdown"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Tax Config Notice if unconfigured */}
      {!isLoading && taxConfig && !taxConfig.isConfigured && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#92400E]">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="size-4 shrink-0 mt-0.5 text-[#D97706]" />
            <div>
              <strong>Tax setup required:</strong> No SAC code, GST rate, or TDS rule is configured for this organisation. Recording closed deals is blocked until an Admin saves Tax Settings. Confirm exact SAC and GST/TDS rules with your CA.
            </div>
          </div>
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenTaxConfig}
              className="h-8 px-3 text-xs bg-white border-[#F59E0B] text-[#92400E] cursor-pointer shrink-0"
            >
              Configure Tax Settings
            </Button>
          )}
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

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Received Commission</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <CheckCircle2 className="size-4" />
            </div>
          </div>
          <div className="my-2">
            {isLoading ? (
              <div className="h-8 w-24 bg-[#EEF1EF] animate-pulse rounded" />
            ) : (
              <div className="text-2xl md:text-3xl font-extrabold text-[#0F766E]">
                {metrics?.receivedFormatted || "—"}
              </div>
            )}
            <div className="text-[11px] text-[#0B4F49] font-medium mt-0.5">
              {counts.received} {counts.received === 1 ? "deal" : "deals"} marked received
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Manual status ledger only
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Pending &amp; Invoiced</span>
            <div className="size-8 rounded-lg bg-[#FDEBD0] text-[#8A4B00] flex items-center justify-center">
              <Clock className="size-4" />
            </div>
          </div>
          <div className="my-2">
            {isLoading ? (
              <div className="h-8 w-24 bg-[#EEF1EF] animate-pulse rounded" />
            ) : (
              <div className="text-2xl md:text-3xl font-extrabold text-[#8A4B00]">
                {metrics?.pendingFormatted || "—"}
              </div>
            )}
            <div className="text-[11px] text-[#8A4B00] font-medium mt-0.5">
              {metrics?.pendingCount ?? 0}{" "}
              {(metrics?.pendingCount ?? 0) === 1 ? "deal" : "deals"} awaiting payout
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {counts.invoiced} invoiced · {counts.pending} pending
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Overdue Brokerage</span>
            <div className="size-8 rounded-lg bg-[#FBE0DC] text-[#8F2A1D] flex items-center justify-center">
              <AlertTriangle className="size-4" />
            </div>
          </div>
          <div className="my-2">
            {isLoading ? (
              <div className="h-8 w-24 bg-[#EEF1EF] animate-pulse rounded" />
            ) : (
              <div className="text-2xl md:text-3xl font-extrabold text-[#8F2A1D]">
                {metrics?.overdueFormatted || "—"}
              </div>
            )}
            <div className="text-[11px] text-[#8F2A1D] font-medium mt-0.5">
              {counts.overdue} {counts.overdue === 1 ? "payment" : "payments"} overdue
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Based on {slaDays}-day invoice SLA
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Agent Splits Pool</span>
            <div className="size-8 rounded-lg bg-[#EEF1EF] text-[#14211C] flex items-center justify-center">
              <Banknote className="size-4" />
            </div>
          </div>
          <div className="my-2">
            {isLoading ? (
              <div className="h-8 w-24 bg-[#EEF1EF] animate-pulse rounded" />
            ) : (
              <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">
                {metrics?.agentSplitsFormatted || "—"}
              </div>
            )}
            <div className="text-[11px] text-[#5B6B65] font-medium mt-0.5">
              {metrics?.trackedSplitsCount ?? 0} tracked split{" "}
              {(metrics?.trackedSplitsCount ?? 0) === 1 ? "entry" : "entries"}
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {isSelfScope ? "Your agent splits only" : "Sum of Decimal agent splits"}
          </div>
        </Card>
      </div>

      {/* Main Deals Ledger Table */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col gap-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4] overflow-x-auto max-w-full">
            {[
              { id: "all", label: "All Deals", count: counts.all },
              { id: "received", label: "Received", count: counts.received },
              { id: "invoiced", label: "Invoice Sent", count: counts.invoiced },
              { id: "pending", label: "Pending", count: counts.pending },
              { id: "overdue", label: `Overdue (>${slaDays}d)`, count: counts.overdue },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setIsLoading(true)
                  setFilterStatus(tab.id)
                }}
                className={`text-xs px-3 py-1.5 rounded-md font-medium transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterStatus === tab.id
                    ? "bg-[#0F766E] text-white shadow-xs"
                    : "text-[#5B6B65] hover:text-[#14211C] hover:bg-[#EEF1EF]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    filterStatus === tab.id
                      ? "bg-white/20 text-white"
                      : "bg-[#E3E7E4] text-[#5B6B65]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              setIsLoading(true)
              setAppliedSearch(searchInput.trim())
            }}
            className="flex gap-2 w-full md:w-72"
          >
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-[#5B6B65]" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search buyer, builder, agent..."
                className="pl-8 h-8 text-xs bg-[#F6F7F5] border-[#CCD4CE]"
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              className="h-8 px-3 text-xs border-[#CCD4CE] cursor-pointer"
            >
              Filter
            </Button>
          </form>
        </div>

        {/* Table */}
        <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                <th className="py-3 px-3 font-semibold">Deal &amp; Buyer</th>
                <th className="py-3 px-3 font-semibold">Developer / Dates</th>
                <th className="py-3 px-3 font-semibold">Sale Consideration</th>
                <th className="py-3 px-3 font-semibold">Brokerage % &amp; Gross</th>
                <th className="py-3 px-3 font-semibold">GST / TDS / Net Payable</th>
                <th className="py-3 px-3 font-semibold">Agent Split</th>
                <th className="py-3 px-3 font-semibold text-center">Payout Status</th>
                <th className="py-3 px-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1EF]">
              {isLoading &&
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`cskel-${idx}`}>
                    <td colSpan={8} className="py-3.5 px-3">
                      <div className="h-6 bg-[#EEF1EF] animate-pulse rounded w-full" />
                    </td>
                  </tr>
                ))}

              {!isLoading && deals.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[#5B6B65]">
                    No deals recorded or matching the selected filter yet. Configure tax settings and click &quot;+ Record Closed Deal&quot; to log your first brokerage ledger entry.
                  </td>
                </tr>
              )}

              {!isLoading &&
                deals.map((d) => (
                  <tr key={d.id} className="hover:bg-[#F9FAF9] transition-colors">
                    <td className="py-3.5 px-3">
                      <div className="font-bold text-[#14211C]">{d.leadName}</div>
                      <div className="text-[11px] text-[#5B6B65] flex items-center gap-1 mt-0.5">
                        <Building className="size-3 text-[#0F766E] shrink-0" />
                        <span>{d.propertyTitle || "—"}</span>
                        {d.locality ? <span>· {d.locality}</span> : null}
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-[#14211C]">{d.builder || "—"}</div>
                      <div className="text-[10px] text-[#5B6B65]">Closed: {d.date}</div>
                      {d.invoicedAt && (
                        <div className="text-[10px] text-[#5B6B65]">
                          Invoiced: {d.invoicedAt}
                          {d.daysSinceInvoice !== null ? ` (${d.daysSinceInvoice}d)` : ""}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-3 font-bold text-[#14211C]">
                      {d.dealValueFormatted}
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-extrabold text-[#0F766E]">
                        {d.commissionFormatted}
                      </div>
                      <div className="text-[10px] text-[#5B6B65]">
                        Rate: {d.commissionRate}%
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-[11px] space-y-0.5">
                      <div>
                        <span className="text-[#5B6B65]">GST: </span>
                        <span className="font-semibold text-[#14211C]">{d.gstFormatted}</span>
                        {d.gstRatePct !== null && (
                          <span className="text-[#5B6B65]"> ({d.gstRatePct}%)</span>
                        )}
                      </div>
                      <div>
                        <span className="text-[#5B6B65]">TDS: </span>
                        <span className="font-semibold text-[#14211C]">{d.tdsFormatted}</span>
                        {d.tdsRatePct !== null && d.tdsRatePct > 0 && (
                          <span className="text-[#5B6B65]"> ({d.tdsRatePct}%)</span>
                        )}
                      </div>
                      <div className="font-bold text-[#0F766E]">
                        Net: {d.netPayableFormatted}
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-[#14211C]">
                        {d.agentSplitFormatted}
                        {d.agentSplitPct !== null && (
                          <span className="text-[10px] text-[#5B6B65]">
                            {" "}
                            ({d.agentSplitPct}%)
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#5B6B65] flex items-center gap-1 mt-0.5">
                        <User className="size-2.5" />
                        <span>{d.agentName}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-center">
                      {isAdmin ? (
                        <Select
                          value={d.rawStatus}
                          onValueChange={(val) => {
                            if (val !== d.rawStatus) {
                              setPendingStatusChange({ deal: d, nextStatus: val })
                            }
                          }}
                        >
                          <SelectTrigger
                            className={`h-7 px-2.5 py-0 text-[11px] font-bold rounded-full border-none shadow-none inline-flex items-center gap-1 ${
                              d.status === "Received"
                                ? "bg-[#E3F2EF] text-[#0B4F49]"
                                : d.status === "Overdue"
                                  ? "bg-[#FBE0DC] text-[#8F2A1D]"
                                  : d.status === "Invoice sent"
                                    ? "bg-[#FDEBD0] text-[#8A4B00]"
                                    : "bg-[#EEF1EF] text-[#5B6B65]"
                            }`}
                          >
                            <SelectValue>{d.status}</SelectValue>
                          </SelectTrigger>
                          <SelectContent className="text-xs">
                            <SelectItem value="Pending">Pending</SelectItem>
                            <SelectItem value="Invoice sent">Invoice sent</SelectItem>
                            <SelectItem value="Overdue">Overdue</SelectItem>
                            <SelectItem value="Received">Received</SelectItem>
                            <SelectItem value="Cancelled">Cancelled</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F1F5F9] text-[#334155]">
                          {d.status}
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setInvoiceModalDeal(d)}
                          className="text-[#0F766E] hover:bg-[#E3F2EF] text-xs h-7 px-2 cursor-pointer"
                        >
                          <Receipt className="size-3.5 mr-1" />
                          Invoice
                        </Button>
                        {d.status !== "Received" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSendManualReminder(d)}
                            className="text-[#8A4B00] hover:bg-[#FDEBD0] text-xs h-7 px-2 cursor-pointer"
                          >
                            <Send className="size-3 mr-1" />
                            Remind
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-3 border-t border-[#EEF1EF] text-xs text-[#5B6B65]">
          <span>
            Legacy deals created before tax snapshots show &quot;—&quot; for GST, TDS, and Net Payable. Confirm SAC, GST, and TDS rules with your CA.
          </span>
          <span className="font-semibold text-[#14211C] shrink-0">
            {taxConfig?.isConfigured
              ? `SAC Code: ${taxConfig.sacCode} · GST ${taxConfig.gstRatePct}%${taxConfig.tdsApplicable ? ` · TDS ${taxConfig.tdsRatePct}%` : ""}`
              : "SAC / Tax Config: Not configured"}
          </span>
        </div>
      </Card>

      {/* Tax Invoice Breakdown Modal */}
      {invoiceModalDeal && (
        <Dialog
          open={Boolean(invoiceModalDeal)}
          onOpenChange={(open) => !open && setInvoiceModalDeal(null)}
        >
          <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto bg-white border border-[#CCD4CE] text-[#14211C]">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <Receipt className="size-5 text-[#0F766E]" />
                <span>Brokerage Summary · {invoiceModalDeal.id.slice(0, 8)}</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Server-computed brokerage breakdown for {invoiceModalDeal.builder || "Developer"}.
              </DialogDescription>
            </DialogHeader>

            <div className="py-3 space-y-4 text-xs">
              <div className="border border-[#EEF1EF] rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#EEF1EF] text-[#14211C] font-semibold">
                    <tr>
                      <th className="py-2 px-3 text-left">Description</th>
                      <th className="py-2 px-3 text-center">SAC Code</th>
                      <th className="py-2 px-3 text-center">Rate</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1EF]">
                    <tr>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#14211C]">
                          {invoiceModalDeal.propertyTitle}
                        </div>
                        <div className="text-[11px] text-[#5B6B65]">
                          Buyer: {invoiceModalDeal.leadName} · Consideration:{" "}
                          {formatInrExact(invoiceModalDeal.dealValueInr)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono">
                        {taxConfig?.sacCode || "—"}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {invoiceModalDeal.commissionRate}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold">
                        {formatInrExact(invoiceModalDeal.commissionInr)}
                      </td>
                    </tr>
                    <tr className="bg-[#F9FAF9]">
                      <td colSpan={3} className="py-2 px-3 text-right text-[#5B6B65]">
                        GST
                        {invoiceModalDeal.gstRatePct !== null
                          ? ` (${invoiceModalDeal.gstRatePct}%)`
                          : ""}
                        :
                      </td>
                      <td className="py-2 px-3 text-right font-semibold">
                        {invoiceModalDeal.gstAmountInr !== null
                          ? formatInrExact(invoiceModalDeal.gstAmountInr)
                          : "—"}
                      </td>
                    </tr>
                    <tr className="bg-[#F9FAF9]">
                      <td colSpan={3} className="py-2 px-3 text-right text-[#5B6B65]">
                        Less TDS
                        {invoiceModalDeal.tdsRatePct !== null &&
                        invoiceModalDeal.tdsRatePct > 0
                          ? ` (${invoiceModalDeal.tdsRatePct}%)`
                          : ""}
                        :
                      </td>
                      <td className="py-2 px-3 text-right font-semibold">
                        {invoiceModalDeal.tdsAmountInr !== null
                          ? `- ${formatInrExact(invoiceModalDeal.tdsAmountInr)}`
                          : "—"}
                      </td>
                    </tr>
                    <tr className="bg-[#E3F2EF] font-bold text-[#0F766E]">
                      <td colSpan={3} className="py-2.5 px-3 text-right text-sm">
                        Net Payable:
                      </td>
                      <td className="py-2.5 px-3 text-right text-sm">
                        {invoiceModalDeal.netPayableInr !== null
                          ? formatInrExact(invoiceModalDeal.netPayableInr)
                          : "—"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setInvoiceModalDeal(null)}
                className="text-xs h-8"
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Configure SAC / GST / TDS Modal (Admin Only) */}
      <Dialog open={taxModalOpen} onOpenChange={setTaxModalOpen}>
        <DialogContent className="sm:max-w-[460px] bg-white border border-[#CCD4CE] text-[#14211C]">
          <form onSubmit={handleSaveTaxConfig} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold">
                Configure Organisation SAC, GST &amp; TDS
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Confirm the applicable 6-digit Service Accounting Code (SAC), GST rate %, and TDS deduction % with your Chartered Accountant.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 text-xs">
              <div className="grid gap-1">
                <Label className="text-xs font-semibold">6-Digit SAC Code *</Label>
                <Input
                  value={cfgSacCode}
                  onChange={(e) => setCfgSacCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="e.g. 997221 or 997222 (verify w/ CA)"
                  className="font-mono"
                  required
                />
              </div>

              <div className="grid gap-1">
                <Label className="text-xs font-semibold">GST Rate (%) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="28"
                  value={cfgGstRate}
                  onChange={(e) => setCfgGstRate(e.target.value)}
                  placeholder="e.g. 18"
                  required
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-lg border border-[#E3E7E4] bg-[#F8FAF9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgTdsApplicable}
                  onChange={(e) => {
                    setCfgTdsApplicable(e.target.checked)
                    if (!e.target.checked) setCfgTdsRate("0")
                  }}
                  className="accent-[#0F766E]"
                />
                <span>Builder deducts TDS on brokerage invoices</span>
              </label>

              {cfgTdsApplicable && (
                <div className="grid gap-1">
                  <Label className="text-xs font-semibold">TDS Rate (%) *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="20"
                    value={cfgTdsRate}
                    onChange={(e) => setCfgTdsRate(e.target.value)}
                    placeholder="e.g. 5 or 2"
                    required
                  />
                </div>
              )}

              <div className="grid gap-1">
                <Label className="text-xs font-semibold">Agency PAN (Optional)</Label>
                <Input
                  value={cfgAgencyPan}
                  onChange={(e) => setCfgAgencyPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
                  placeholder="ABCDE1234F"
                  className="font-mono uppercase"
                />
              </div>

              {taxError && (
                <div className="p-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                  {taxError}
                </div>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={isSavingTax}
                onClick={() => setTaxModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingTax}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-semibold cursor-pointer"
              >
                {isSavingTax ? "Saving..." : "Save Tax Config"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={exportConfirmOpen}
        onOpenChange={setExportConfirmOpen}
        title="Export GST Commissions Ledger?"
        description={`Admin export: downloads ${counts.all} deal record(s) with SAC, GST, TDS, Net Payable, and Agent Splits and logs an AuditLog entry.`}
        confirmLabel="Export CSV"
        busy={isExporting}
        onConfirm={handleExportGstLedger}
      />

      <ConfirmActionDialog
        open={Boolean(pendingStatusChange)}
        onOpenChange={(open) => {
          if (!open) setPendingStatusChange(null)
        }}
        title="Update Payout Status?"
        description={
          pendingStatusChange
            ? `Change status of "${pendingStatusChange.deal.leadName}" (${pendingStatusChange.deal.commissionFormatted}) from "${pendingStatusChange.deal.status}" to "${pendingStatusChange.nextStatus}"?`
            : ""
        }
        confirmLabel="Confirm Status"
        busy={isUpdatingStatus}
        onConfirm={handleConfirmStatusChange}
      />
    </div>
  )
}
