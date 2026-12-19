"use client"

import * as React from "react"
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gift,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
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
import { Referral } from "@/types/real-estate"
import { toast } from "sonner"

interface IncentiveTier {
  label: string
  amountDisplay: string
}

interface ReferralProgramConfig {
  isConfigured: boolean
  minAmountInr: number | null
  maxAmountInr: number | null
  tiers: IncentiveTier[]
  guidelineText: string | null
  societyProgramText: string | null
}

interface DueReferrerItem {
  id: string
  referrerName: string
  rewardAmount: string
  upiMasked?: string | null
  panMasked?: string | null
}

interface ReferralsSummary {
  totalPartners: number
  totalReferredLeads: number
  totalClosedDeals: number
  dueCount: number
  totalRewardsDueInr: number
  dueReferrers: DueReferrerItem[]
}

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/
const UPI_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/
const UTR_REGEX = /^[A-Za-z0-9/_-]{4,64}$/
const PAGE_SIZE = 10

const EMPTY_SUMMARY: ReferralsSummary = {
  totalPartners: 0,
  totalReferredLeads: 0,
  totalClosedDeals: 0,
  dueCount: 0,
  totalRewardsDueInr: 0,
  dueReferrers: [],
}

const EMPTY_CONFIG: ReferralProgramConfig = {
  isConfigured: false,
  minAmountInr: null,
  maxAmountInr: null,
  tiers: [],
  guidelineText: null,
  societyProgramText: null,
}

export default function ReferralsPage() {
  const { store } = useCrmStore()
  const activeAgent = useActiveAgent()
  const isAdmin = String(activeAgent.role || "").toUpperCase() === "ADMIN"

  // Server data + loading/error state
  const [referrals, setReferrals] = React.useState<Referral[]>([])
  const [totalCount, setTotalCount] = React.useState<number>(0)
  const [totalPages, setTotalPages] = React.useState<number>(1)
  const [summary, setSummary] = React.useState<ReferralsSummary>(EMPTY_SUMMARY)
  const [incentiveConfig, setIncentiveConfig] =
    React.useState<ReferralProgramConfig>(EMPTY_CONFIG)
  const [isLoading, setIsLoading] = React.useState<boolean>(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = React.useState<number>(0)

  // Filters + pagination
  const [searchInput, setSearchInput] = React.useState<string>("")
  const [appliedSearch, setAppliedSearch] = React.useState<string>("")
  const [statusFilter, setStatusFilter] = React.useState<string>("all")
  const [relationFilter, setRelationFilter] = React.useState<string>("all")
  const [page, setPage] = React.useState<number>(1)

  // Enroll Referrer modal state
  const [enrollOpen, setEnrollOpen] = React.useState<boolean>(false)
  const [referrerName, setReferrerName] = React.useState<string>("")
  const [relation, setRelation] = React.useState<string>("Past Buyer")
  const [mobile, setMobile] = React.useState<string>("")
  const [pan, setPan] = React.useState<string>("")
  const [upiId, setUpiId] = React.useState<string>("")
  const [selectedTierValue, setSelectedTierValue] = React.useState<string>("custom")
  const [customRewardAmount, setCustomRewardAmount] = React.useState<string>("")
  const [consentGranted, setConsentGranted] = React.useState<boolean>(false)
  const [enrollError, setEnrollError] = React.useState<string | null>(null)
  const [isEnrolling, setIsEnrolling] = React.useState<boolean>(false)

  // Single settle dialog state
  const [pendingPayReferrer, setPendingPayReferrer] =
    React.useState<Referral | null>(null)
  const [singleUtr, setSingleUtr] = React.useState<string>("")
  const [singlePayError, setSinglePayError] = React.useState<string | null>(null)

  // Settle All dialog state
  const [settleAllOpen, setSettleAllOpen] = React.useState<boolean>(false)
  const [batchUtr, setBatchUtr] = React.useState<string>("")
  const [utrByReferralId, setUtrByReferralId] = React.useState<Record<string, string>>({})
  const [settleAllError, setSettleAllError] = React.useState<string | null>(null)
  const [isSettling, setIsSettling] = React.useState<boolean>(false)

  // Configure Incentives modal state (Admin)
  const [configOpen, setConfigOpen] = React.useState<boolean>(false)
  const [cfgMinInr, setCfgMinInr] = React.useState<string>("")
  const [cfgMaxInr, setCfgMaxInr] = React.useState<string>("")
  const [cfgGuideline, setCfgGuideline] = React.useState<string>("")
  const [cfgSocietyNote, setCfgSocietyNote] = React.useState<string>("")
  const [cfgTiers, setCfgTiers] = React.useState<IncentiveTier[]>([
    { label: "Standard Buyer Referral", amountDisplay: "₹10,000" },
  ])
  const [cfgError, setCfgError] = React.useState<string | null>(null)
  const [isSavingConfig, setIsSavingConfig] = React.useState<boolean>(false)

  React.useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      status: statusFilter,
      relation: relationFilter,
    })
    if (appliedSearch) params.set("search", appliedSearch)

    fetch(`/api/referrals?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data?.error || `Failed to load referrals (${res.status})`)
        }
        return data
      })
      .then((data) => {
        setReferrals(Array.isArray(data.referrals) ? data.referrals : [])
        setTotalCount(typeof data.total === "number" ? data.total : 0)
        setTotalPages(typeof data.totalPages === "number" ? Math.max(1, data.totalPages) : 1)
        if (data.summary) setSummary(data.summary as ReferralsSummary)
        if (data.incentiveConfig) {
          setIncentiveConfig(data.incentiveConfig as ReferralProgramConfig)
        }
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setLoadError(err instanceof Error ? err.message : "Failed to load referrals")
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => controller.abort()
  }, [page, statusFilter, relationFilter, appliedSearch, reloadNonce])

  const triggerReload = () => {
    setIsLoading(true)
    setLoadError(null)
    setReloadNonce((n) => n + 1)
  }

  const handleApplySearch = (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setPage(1)
    setAppliedSearch(searchInput.trim())
  }

  const handleOpenConfigModal = () => {
    setCfgError(null)
    setCfgMinInr(
      incentiveConfig.minAmountInr !== null ? String(incentiveConfig.minAmountInr) : ""
    )
    setCfgMaxInr(
      incentiveConfig.maxAmountInr !== null ? String(incentiveConfig.maxAmountInr) : ""
    )
    setCfgGuideline(incentiveConfig.guidelineText || "")
    setCfgSocietyNote(incentiveConfig.societyProgramText || "")
    setCfgTiers(
      incentiveConfig.tiers.length > 0
        ? incentiveConfig.tiers.map((t) => ({ ...t }))
        : [{ label: "Standard Referral", amountDisplay: "₹10,000" }]
    )
    setConfigOpen(true)
  }

  const handleSaveIncentiveConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setCfgError(null)
    const validTiers = cfgTiers
      .map((t) => ({ label: t.label.trim(), amountDisplay: t.amountDisplay.trim() }))
      .filter((t) => t.label.length >= 2 && t.amountDisplay.length >= 1)

    if (validTiers.length === 0) {
      setCfgError("Add at least one reward tier with label and amount.")
      return
    }
    if (cfgGuideline.trim().length < 5) {
      setCfgError("Enter a program guideline description (min 5 characters).")
      return
    }

    const minNum = cfgMinInr.trim() ? Number.parseInt(cfgMinInr.trim(), 10) : null
    const maxNum = cfgMaxInr.trim() ? Number.parseInt(cfgMaxInr.trim(), 10) : null
    if (minNum !== null && maxNum !== null && minNum > maxNum) {
      setCfgError("Minimum amount cannot be greater than maximum amount.")
      return
    }

    setIsSavingConfig(true)
    try {
      const res = await fetch("/api/referrals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_config",
          minAmountInr: Number.isFinite(minNum as number) ? minNum : null,
          maxAmountInr: Number.isFinite(maxNum as number) ? maxNum : null,
          tiers: validTiers,
          guidelineText: cfgGuideline.trim(),
          societyProgramText: cfgSocietyNote.trim() || null,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCfgError(body?.error || "Failed to save referral settings.")
        return
      }
      if (body.incentiveConfig) {
        setIncentiveConfig(body.incentiveConfig as ReferralProgramConfig)
      }
      setConfigOpen(false)
      toast.success("Referral incentive rules saved for your organisation.")
    } catch {
      setCfgError("Network error while saving settings.")
    } finally {
      setIsSavingConfig(false)
    }
  }

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnrollError(null)

    const cleanName = referrerName.trim()
    const cleanMobile = mobile.trim()
    const cleanPan = pan.trim().toUpperCase()
    const cleanUpi = upiId.trim().toLowerCase()
    const finalReward =
      selectedTierValue === "custom"
        ? customRewardAmount.trim() || "₹0"
        : selectedTierValue

    if (cleanName.length < 2) {
      setEnrollError("Referrer full name must be at least 2 characters.")
      return
    }
    const digitsOnly = cleanMobile.replace(/\D/g, "")
    if (digitsOnly.length < 10) {
      setEnrollError("Enter a valid 10+ digit mobile number.")
      return
    }
    if (cleanPan && !PAN_REGEX.test(cleanPan)) {
      setEnrollError("PAN format invalid. Expected 10 characters like ABCDE1234F.")
      return
    }
    if (cleanUpi && !UPI_REGEX.test(cleanUpi)) {
      setEnrollError("UPI ID format invalid. Expected handle@bank (e.g., name@okaxis).")
      return
    }
    if (!consentGranted) {
      setEnrollError("Confirm referrer consent before enrolling details.")
      return
    }

    setIsEnrolling(true)
    try {
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referrerName: cleanName,
          relation,
          mobile: cleanMobile,
          pan: cleanPan,
          upiId: cleanUpi,
          consentGranted: true,
          rewardAmount: finalReward,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setEnrollError(body?.error || "Failed to enroll referral partner.")
        return
      }

      setEnrollOpen(false)
      setReferrerName("")
      setMobile("")
      setPan("")
      setUpiId("")
      setCustomRewardAmount("")
      setConsentGranted(false)
      setPage(1)
      await store.syncFromServer(true)
      triggerReload()
      toast.success("Referrer Enrolled", {
        description: `${body.referral?.referrerName || cleanName} saved with masked payout profile.`,
      })
    } catch {
      setEnrollError("Network error while enrolling referrer.")
    } finally {
      setIsEnrolling(false)
    }
  }

  const handleOpenSinglePay = (refItem: Referral) => {
    setSinglePayError(null)
    setSingleUtr("")
    setPendingPayReferrer(refItem)
  }

  const handleConfirmSinglePay = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pendingPayReferrer || isSettling) return
    const cleanUtr = singleUtr.trim()
    if (!UTR_REGEX.test(cleanUtr)) {
      setSinglePayError(
        "Enter a valid Payment Reference / UTR (4-64 alphanumeric, '/', '-', '_' characters)."
      )
      return
    }

    setIsSettling(true)
    setSinglePayError(null)
    try {
      const res = await fetch("/api/referrals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "settle_one",
          id: pendingPayReferrer.id,
          paymentReference: cleanUtr,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSinglePayError(body?.error || "Failed to settle payout.")
        return
      }
      setPendingPayReferrer(null)
      await store.syncFromServer(true)
      triggerReload()
      toast.success(
        body.alreadySettled ? "Already Settled" : "Payout Recorded as Paid",
        {
          description: `UTR ${cleanUtr} recorded for ${pendingPayReferrer.referrerName}.`,
        }
      )
    } catch {
      setSinglePayError("Network error while recording settlement.")
    } finally {
      setIsSettling(false)
    }
  }

  const handleOpenSettleAll = () => {
    setSettleAllError(null)
    setBatchUtr("")
    const initialMap: Record<string, string> = {}
    for (const r of summary.dueReferrers) {
      initialMap[r.id] = ""
    }
    setUtrByReferralId(initialMap)
    setSettleAllOpen(true)
  }

  const handleApplyBatchUtr = () => {
    const clean = batchUtr.trim()
    if (!clean) return
    const next: Record<string, string> = {}
    for (const r of summary.dueReferrers) {
      next[r.id] = clean
    }
    setUtrByReferralId(next)
    setSettleAllError(null)
  }

  const handleConfirmSettleAll = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSettling || summary.dueReferrers.length === 0) return

    const settlements: Array<{ id: string; paymentReference: string }> = []
    for (const item of summary.dueReferrers) {
      const refVal = (utrByReferralId[item.id] || "").trim()
      if (!UTR_REGEX.test(refVal)) {
        setSettleAllError(
          `Enter a valid Payment Reference / UTR (min 4 chars) for ${item.referrerName}.`
        )
        return
      }
      settlements.push({ id: item.id, paymentReference: refVal })
    }

    setIsSettling(true)
    setSettleAllError(null)
    try {
      const res = await fetch("/api/referrals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "settle_all",
          settlements,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSettleAllError(body?.error || "Failed to settle pending rewards.")
        return
      }
      setSettleAllOpen(false)
      await store.syncFromServer(true)
      triggerReload()
      toast.success(
        body.alreadySettled
          ? "Pending rewards were already settled"
          : "All Pending Rewards Settled",
        {
          description: `Recorded ${body.settledCount ?? settlements.length} manual settlement(s) in an atomic audit transaction.`,
        }
      )
    } catch {
      setSettleAllError("Network error while executing batch settlement.")
    } finally {
      setIsSettling(false)
    }
  }

  const conversionPct =
    summary.totalReferredLeads > 0
      ? Math.round((summary.totalClosedDeals / summary.totalReferredLeads) * 100)
      : null

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              Advocate Network
            </span>
            <span className="text-xs text-[#5B6B65]">
              ·{" "}
              {isLoading
                ? "Loading referral ledger..."
                : loadError
                  ? "Sync failed"
                  : conversionPct !== null
                    ? `${conversionPct}% Closure Rate`
                    : "— Closure Rate"}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Client &amp; Society Referrals
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Track enrolled referral partners, attributed leads &amp; deals, and manual settlement UTR records.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={triggerReload}
            disabled={isLoading}
            className="h-9 px-3 text-xs border-[#CCD4CE] bg-white text-[#14211C] hover:bg-[#EEF1EF] cursor-pointer"
          >
            <RefreshCw className={`size-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          <Dialog
            open={enrollOpen}
            onOpenChange={(open) => {
              setEnrollOpen(open)
              if (!open) setEnrollError(null)
            }}
          >
            <DialogTrigger asChild>
              <Button className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 py-2 flex items-center gap-2 shadow-sm cursor-pointer h-9 text-xs">
                <Plus className="size-4" />
                <span>Enroll Referrer</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px] bg-white border border-[#CCD4CE] text-[#14211C]">
              <form onSubmit={handleEnrollSubmit}>
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold text-[#14211C]">
                    Enroll Referral Partner
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#5B6B65]">
                    Register partner contact details with consent. Optional PAN and UPI ID are encrypted at rest and shown masked.
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-3.5 py-4 text-xs">
                  <div className="grid gap-1.5">
                    <Label htmlFor="rName" className="text-xs font-semibold text-[#14211C]">
                      Referrer Full Name *
                    </Label>
                    <Input
                      id="rName"
                      value={referrerName}
                      onChange={(e) => setReferrerName(e.target.value)}
                      placeholder="Full legal name"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor="rel" className="text-xs font-semibold text-[#14211C]">
                        Relationship / Group *
                      </Label>
                      <Select value={relation} onValueChange={setRelation}>
                        <SelectTrigger id="rel" className="text-xs bg-white border-[#CCD4CE]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="text-xs">
                          <SelectItem value="Past Buyer">Past Buyer</SelectItem>
                          <SelectItem value="Society Chairman">Society Chairman</SelectItem>
                          <SelectItem value="Chartered Accountant">
                            Chartered Accountant (CA)
                          </SelectItem>
                          <SelectItem value="Interior Designer Partner">
                            Interior Designer Partner
                          </SelectItem>
                          <SelectItem value="Corporate HR Lead">Corporate HR Lead</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="rMob" className="text-xs font-semibold text-[#14211C]">
                        Mobile Number *
                      </Label>
                      <Input
                        id="rMob"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="+91 9822012345"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor="rPan" className="text-xs font-semibold text-[#14211C]">
                        PAN (Optional)
                      </Label>
                      <Input
                        id="rPan"
                        value={pan}
                        onChange={(e) => setPan(e.target.value.toUpperCase())}
                        placeholder="ABCDE1234F"
                        maxLength={10}
                      />
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="rUpi" className="text-xs font-semibold text-[#14211C]">
                        UPI ID (Optional)
                      </Label>
                      <Input
                        id="rUpi"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="partner@okaxis"
                      />
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="rew" className="text-xs font-semibold text-[#14211C]">
                      Agreed Incentive Structure
                    </Label>
                    <Select value={selectedTierValue} onValueChange={setSelectedTierValue}>
                      <SelectTrigger id="rew" className="text-xs bg-white border-[#CCD4CE]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="text-xs">
                        {incentiveConfig.tiers.map((tier, i) => (
                          <SelectItem key={`${tier.label}-${i}`} value={tier.amountDisplay}>
                            {tier.label} ({tier.amountDisplay})
                          </SelectItem>
                        ))}
                        <SelectItem value="custom">Custom / Manual Amount</SelectItem>
                      </SelectContent>
                    </Select>

                    {selectedTierValue === "custom" && (
                      <Input
                        value={customRewardAmount}
                        onChange={(e) => setCustomRewardAmount(e.target.value)}
                        placeholder="e.g. ₹15,000 or As agreed (defaults to ₹0)"
                      />
                    )}
                  </div>

                  <label className="flex items-start gap-2 p-2.5 rounded-lg border border-[#E3E7E4] bg-[#F8FAF9] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentGranted}
                      onChange={(e) => setConsentGranted(e.target.checked)}
                      className="mt-0.5 accent-[#0F766E]"
                    />
                    <span className="text-[11px] text-[#334155] leading-snug">
                      I confirm the referral partner has provided explicit consent to store their contact and optional payout details (PAN/UPI) for referral tracking and settlement.
                    </span>
                  </label>

                  {enrollError && (
                    <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                      {enrollError}
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button
                    type="submit"
                    disabled={isEnrolling}
                    className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2 cursor-pointer"
                  >
                    {isEnrolling ? "Enrolling Partner..." : "Enroll Referrer"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Error State with Retry */}
      {loadError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#B91C1C]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={triggerReload}
            className="h-8 px-3 text-xs bg-white border-[#FECACA] text-[#B91C1C] cursor-pointer shrink-0"
          >
            Retry Loading
          </Button>
        </div>
      )}

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Referred Buyer Leads</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Users className="size-4" />
            </div>
          </div>
          {isLoading ? (
            <div className="h-9 w-20 bg-[#EEF1EF] animate-pulse rounded my-2" />
          ) : (
            <div className="text-3xl font-extrabold text-[#14211C] my-2">
              {summary.totalPartners === 0 && summary.totalReferredLeads === 0
                ? "—"
                : summary.totalReferredLeads}
            </div>
          )}
          <span className="text-xs text-[#5B6B65]">
            Computed from Leads linked to enrolled referrers
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Closed Bookings from Referrals</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <CheckCircle2 className="size-4" />
            </div>
          </div>
          {isLoading ? (
            <div className="h-9 w-20 bg-[#EEF1EF] animate-pulse rounded my-2" />
          ) : (
            <div className="text-3xl font-extrabold text-[#0F766E] my-2">
              {summary.totalPartners === 0 && summary.totalClosedDeals === 0
                ? "—"
                : summary.totalClosedDeals}
            </div>
          )}
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49] w-fit">
            {conversionPct !== null ? `${conversionPct}% closure rate` : "— closure rate"}
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Rewards Due for Settlement</span>
            <div className="size-8 rounded-lg bg-[#FDEBD0] text-[#8A4B00] flex items-center justify-center">
              <Gift className="size-4" />
            </div>
          </div>
          {isLoading ? (
            <div className="h-9 w-28 bg-[#EEF1EF] animate-pulse rounded my-2" />
          ) : (
            <div className="text-3xl font-extrabold text-[#8A4B00] my-2">
              {summary.totalRewardsDueInr > 0
                ? `₹${summary.totalRewardsDueInr.toLocaleString("en-IN")}`
                : "—"}
            </div>
          )}
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#FDEBD0] text-[#8A4B00] w-fit">
            {summary.dueCount} {summary.dueCount === 1 ? "payout" : "payouts"} pending
          </span>
        </Card>
      </div>

      {/* Main Grid: Referrers Ledger & Program Guidelines */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Referrers Table */}
        <Card className="lg:col-span-2 p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-base text-[#14211C]">
                  Registered Referral Partners
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  Leads, closed bookings, and manual payout records computed from PostgreSQL
                </p>
              </div>
              <span className="text-xs text-[#5B6B65]">
                {isLoading ? "—" : `${summary.totalPartners} enrolled`}
              </span>
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-2">
              <form onSubmit={handleApplySearch} className="flex flex-1 gap-2">
                <div className="relative flex-1">
                  <Search className="size-3.5 text-[#5B6B65] absolute left-2.5 top-2.5" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search name, mobile, or UTR..."
                    className="pl-8 h-8 text-xs"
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

              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setIsLoading(true)
                  setPage(1)
                  setStatusFilter(v)
                }}
              >
                <SelectTrigger className="h-8 w-full sm:w-40 text-xs bg-white border-[#CCD4CE]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="Due">Due</SelectItem>
                  <SelectItem value="Paid">Paid</SelectItem>
                  <SelectItem value="No reward yet">No reward yet</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={relationFilter}
                onValueChange={(v) => {
                  setIsLoading(true)
                  setPage(1)
                  setRelationFilter(v)
                }}
              >
                <SelectTrigger className="h-8 w-full sm:w-44 text-xs bg-white border-[#CCD4CE]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectItem value="all">All Groups</SelectItem>
                  <SelectItem value="Past Buyer">Past Buyer</SelectItem>
                  <SelectItem value="Society Chairman">Society Chairman</SelectItem>
                  <SelectItem value="Chartered Accountant">
                    Chartered Accountant
                  </SelectItem>
                  <SelectItem value="Interior Designer Partner">
                    Interior Designer Partner
                  </SelectItem>
                  <SelectItem value="Corporate HR Lead">Corporate HR Lead</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-2.5 px-3 font-semibold">Referrer Advocate</th>
                    <th className="py-2.5 px-3 font-semibold">Payout KYC (Masked)</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Leads Sent</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Closed Deals</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Reward Status</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {isLoading &&
                    Array.from({ length: 4 }).map((_, idx) => (
                      <tr key={`skeleton-${idx}`}>
                        <td colSpan={6} className="py-3.5 px-3">
                          <div className="h-5 bg-[#EEF1EF] animate-pulse rounded w-full" />
                        </td>
                      </tr>
                    ))}

                  {!isLoading && referrals.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-[#5B6B65]">
                        {totalCount === 0 && !appliedSearch && statusFilter === "all" && relationFilter === "all"
                          ? 'No referral partners enrolled yet. Click "Enroll Referrer" to add one.'
                          : "No referral partners match your current filters."}
                      </td>
                    </tr>
                  )}

                  {!isLoading &&
                    referrals.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F9FAF9] transition-colors">
                        <td className="py-3 px-3">
                          <div className="font-bold text-[#14211C]">{r.referrerName}</div>
                          <div className="text-[11px] text-[#5B6B65] mt-0.5">
                            {r.relation}
                            {r.mobileMasked ? ` · ${r.mobileMasked}` : ""}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-[11px] text-[#5B6B65]">
                          {r.upiMasked || r.panMasked ? (
                            <div className="space-y-0.5 font-mono">
                              {r.upiMasked && <div>UPI: {r.upiMasked}</div>}
                              {r.panMasked && <div>PAN: {r.panMasked}</div>}
                            </div>
                          ) : (
                            <span>Not provided</span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-center text-[#14211C] font-semibold text-sm">
                          {r.leadsSent}
                        </td>

                        <td className="py-3 px-3 text-center text-[#0F766E] font-extrabold text-sm">
                          {r.closedDeals}
                        </td>

                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              r.rewardStatus === "Paid"
                                ? "bg-[#E3F2EF] text-[#0B4F49]"
                                : r.rewardStatus === "Due"
                                  ? "bg-[#FDEBD0] text-[#8A4B00]"
                                  : "bg-[#F6F7F5] text-[#5B6B65]"
                            }`}
                          >
                            {r.rewardStatus === "Paid"
                              ? `Paid ${r.rewardAmount}`
                              : r.rewardStatus === "Due"
                                ? `Due ${r.rewardAmount}`
                                : "No reward yet"}
                          </span>
                          {r.paymentReference && (
                            <div className="text-[10px] font-mono text-[#5B6B65] mt-0.5">
                              UTR: {r.paymentReference}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right">
                          {r.rewardStatus === "Due" ? (
                            <Button
                              size="sm"
                              disabled={!isAdmin || isSettling}
                              onClick={() => handleOpenSinglePay(r)}
                              title={
                                isAdmin
                                  ? "Record manual payout & UTR"
                                  : "Admin role required"
                              }
                              className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-7 px-2.5 font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Banknote className="size-3 mr-1" />
                              <span>Record Payout</span>
                            </Button>
                          ) : (
                            <span className="text-[11px] text-[#5B6B65]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between text-xs text-[#5B6B65]">
              <span>
                Page {page} of {totalPages} ({totalCount} matching)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || isLoading}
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
                  disabled={page >= totalPages || isLoading}
                  onClick={() => {
                    setIsLoading(true)
                    setPage((p) => Math.min(totalPages, p + 1))
                  }}
                  className="h-7 px-2.5 text-xs border-[#CCD4CE] cursor-pointer"
                >
                  Next
                  <ChevronRight className="size-3.5 ml-1" />
                </Button>
              </div>
            </div>
          </div>

          <div className="text-xs text-[#5B6B65] pt-3 border-t border-[#EEF1EF] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              Payouts are recorded manually with UTR reference — no automated bank/UPI transfer or automated WhatsApp alerts are active.
            </span>
            <span className="font-semibold text-[#14211C] shrink-0">Manual Payout Ledger</span>
          </div>
        </Card>

        {/* Right 1 Col: Configurable Guidelines & Settle All */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3 mb-4">
              <h3 className="font-semibold text-base text-[#14211C]">
                Referral Program Guidelines
              </h3>
              {isAdmin && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleOpenConfigModal}
                  className="h-7 px-2 text-xs text-[#0F766E] hover:bg-[#E3F2EF] cursor-pointer"
                >
                  <Settings2 className="size-3.5 mr-1" />
                  Configure
                </Button>
              )}
            </div>

            {isLoading ? (
              <div className="space-y-3">
                <div className="h-20 bg-[#EEF1EF] animate-pulse rounded-lg" />
                <div className="h-16 bg-[#EEF1EF] animate-pulse rounded-lg" />
              </div>
            ) : incentiveConfig.isConfigured ? (
              <div className="flex flex-col gap-3 text-xs">
                <div className="p-3 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg space-y-1.5">
                  <div className="font-bold text-[#0F766E]">Configured Incentive Policy</div>
                  {incentiveConfig.minAmountInr !== null &&
                    incentiveConfig.maxAmountInr !== null && (
                      <div className="font-semibold text-[#14211C]">
                        Range: ₹{incentiveConfig.minAmountInr.toLocaleString("en-IN")} – ₹
                        {incentiveConfig.maxAmountInr.toLocaleString("en-IN")}
                      </div>
                    )}
                  {incentiveConfig.guidelineText && (
                    <p className="text-[#14211C] leading-relaxed">
                      {incentiveConfig.guidelineText}
                    </p>
                  )}
                  {incentiveConfig.tiers.length > 0 && (
                    <ul className="pt-1 space-y-1 text-[11px] text-[#334155]">
                      {incentiveConfig.tiers.map((t, i) => (
                        <li key={`${t.label}-${i}`} className="flex justify-between gap-2">
                          <span>{t.label}</span>
                          <span className="font-semibold">{t.amountDisplay}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {incentiveConfig.societyProgramText && (
                  <div className="p-3 bg-[#F6F7F5] border border-[#E3E7E4] rounded-lg">
                    <div className="font-bold text-[#14211C] mb-1">Society Program Notes</div>
                    <p className="text-[#5B6B65] leading-relaxed">
                      {incentiveConfig.societyProgramText}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 bg-[#F8FAF9] border border-dashed border-[#CCD4CE] rounded-lg text-xs text-[#5B6B65] space-y-2">
                <div className="font-semibold text-[#14211C]">
                  Incentive tiers not configured
                </div>
                <p className="leading-relaxed">
                  Configure your organisation&apos;s referral reward tiers and payout rules rather than using default placeholders.
                </p>
                {isAdmin && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOpenConfigModal}
                    className="h-7 px-3 text-xs border-[#0F766E] text-[#0F766E] bg-white cursor-pointer"
                  >
                    Configure Incentives
                  </Button>
                )}
              </div>
            )}

            <div className="mt-4 p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E] flex items-start gap-2">
              <ShieldAlert className="size-4 shrink-0 mt-0.5 text-[#D97706]" />
              <span>
                Tax Compliance Note: Confirm TDS and PAN thresholds on referral payouts with your Chartered Accountant before releasing funds.
              </span>
            </div>
          </div>

          <div className="mt-6 pt-3 border-t border-[#EEF1EF]">
            <Button
              type="button"
              disabled={!isAdmin || isSettling || isLoading || summary.dueCount === 0}
              onClick={handleOpenSettleAll}
              className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-semibold py-2 rounded-lg cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Banknote className="size-3.5 mr-1.5" />
              <span>
                {!isAdmin
                  ? "Admin Role Required to Settle"
                  : `Settle All Pending Rewards${summary.dueCount > 0 ? ` (${summary.dueCount})` : ""}`}
              </span>
            </Button>
          </div>
        </Card>
      </div>

      {/* Single Payout UTR Dialog */}
      <Dialog
        open={Boolean(pendingPayReferrer)}
        onOpenChange={(open) => {
          if (!open) setPendingPayReferrer(null)
        }}
      >
        <DialogContent className="sm:max-w-[440px] bg-white border border-[#CCD4CE] text-[#14211C]">
          <form onSubmit={handleConfirmSinglePay} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-[#14211C] flex items-center gap-2">
                <ShieldCheck className="size-4 text-[#0F766E]" />
                Record Manual Settlement
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                {pendingPayReferrer
                  ? `Confirm manual payout of ${pendingPayReferrer.rewardAmount} to ${pendingPayReferrer.referrerName}. An AuditLog entry will be written.`
                  : ""}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2 text-xs">
              <Label htmlFor="single-utr" className="font-semibold text-[#14211C]">
                Payment Reference / UTR Number *
              </Label>
              <Input
                id="single-utr"
                value={singleUtr}
                onChange={(e) => setSingleUtr(e.target.value)}
                placeholder="e.g. UTR334901283910"
                required
              />
              {singlePayError && (
                <div className="p-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                  {singlePayError}
                </div>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={isSettling}
                onClick={() => setPendingPayReferrer(null)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSettling}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-semibold cursor-pointer"
              >
                {isSettling ? "Recording..." : "Confirm & Mark Paid"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Settle All Confirmation & Per-Row UTR Dialog */}
      <Dialog open={settleAllOpen} onOpenChange={setSettleAllOpen}>
        <DialogContent className="sm:max-w-[560px] max-h-[88vh] overflow-y-auto bg-white border border-[#CCD4CE] text-[#14211C]">
          <form onSubmit={handleConfirmSettleAll} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-[#14211C]">
                Confirm Settle All Pending Rewards
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Settling{" "}
                <strong>{summary.dueReferrers.length} pending payout(s)</strong>{" "}
                totalling{" "}
                <strong>
                  ₹{summary.totalRewardsDueInr.toLocaleString("en-IN")}
                </strong>{" "}
                in a single all-or-nothing transaction with AuditLog recording.
              </DialogDescription>
            </DialogHeader>

            <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E3E7E4] space-y-2 text-xs">
              <div className="font-semibold text-[#14211C]">
                Optional: Apply Same Batch Transfer Reference to All
              </div>
              <div className="flex gap-2">
                <Input
                  value={batchUtr}
                  onChange={(e) => setBatchUtr(e.target.value)}
                  placeholder="Batch NEFT / UTR reference"
                  className="h-8 text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleApplyBatchUtr}
                  className="h-8 px-3 text-xs border-[#CCD4CE] cursor-pointer shrink-0"
                >
                  Apply to All
                </Button>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {summary.dueReferrers.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-[#E3E7E4] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#14211C]">
                      {item.referrerName} · {item.rewardAmount}
                    </div>
                    <div className="text-[11px] text-[#5B6B65] font-mono">
                      {item.upiMasked ? `UPI: ${item.upiMasked}` : "No UPI on file"}
                      {item.panMasked ? ` · PAN: ${item.panMasked}` : ""}
                    </div>
                  </div>
                  <Input
                    value={utrByReferralId[item.id] || ""}
                    onChange={(e) =>
                      setUtrByReferralId((prev) => ({
                        ...prev,
                        [item.id]: e.target.value,
                      }))
                    }
                    placeholder="UTR / Ref *"
                    className="h-8 sm:w-44 text-xs"
                    required
                  />
                </div>
              ))}
            </div>

            {settleAllError && (
              <div className="p-2.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {settleAllError}
              </div>
            )}

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={isSettling}
                onClick={() => setSettleAllOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSettling || summary.dueReferrers.length === 0}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-semibold cursor-pointer"
              >
                {isSettling
                  ? "Processing Transaction..."
                  : `Settle ${summary.dueReferrers.length} Reward(s)`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Configure Per-Tenant Referral Incentives Modal (Admin Only) */}
      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto bg-white border border-[#CCD4CE] text-[#14211C]">
          <form onSubmit={handleSaveIncentiveConfig} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-[#14211C]">
                Configure Organisation Referral Incentives
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Stored per organisation in PostgreSQL. No hardcoded defaults are shown unless configured here.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1">
                  <Label htmlFor="cfg-min" className="text-xs font-semibold">
                    Min Reward (₹, optional)
                  </Label>
                  <Input
                    id="cfg-min"
                    type="number"
                    min={0}
                    value={cfgMinInr}
                    onChange={(e) => setCfgMinInr(e.target.value)}
                    placeholder="e.g. 10000"
                  />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="cfg-max" className="text-xs font-semibold">
                    Max Reward (₹, optional)
                  </Label>
                  <Input
                    id="cfg-max"
                    type="number"
                    min={0}
                    value={cfgMaxInr}
                    onChange={(e) => setCfgMaxInr(e.target.value)}
                    placeholder="e.g. 25000"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Reward Tiers</Label>
                  {cfgTiers.length < 6 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setCfgTiers((prev) => [
                          ...prev,
                          { label: "", amountDisplay: "" },
                        ])
                      }
                      className="h-7 px-2 text-[11px] cursor-pointer"
                    >
                      + Add Tier
                    </Button>
                  )}
                </div>

                {cfgTiers.map((tier, idx) => (
                  <div key={`tier-${idx}`} className="flex items-center gap-2">
                    <Input
                      value={tier.label}
                      onChange={(e) =>
                        setCfgTiers((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Tier label (e.g. Past Buyer)"
                      className="flex-1 h-8 text-xs"
                    />
                    <Input
                      value={tier.amountDisplay}
                      onChange={(e) =>
                        setCfgTiers((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, amountDisplay: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Amount (e.g. ₹15,000)"
                      className="w-36 h-8 text-xs"
                    />
                    {cfgTiers.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setCfgTiers((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="h-8 px-2 text-[#B91C1C]"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid gap-1">
                <Label htmlFor="cfg-guide" className="text-xs font-semibold">
                  Guideline Note *
                </Label>
                <Input
                  id="cfg-guide"
                  value={cfgGuideline}
                  onChange={(e) => setCfgGuideline(e.target.value)}
                  placeholder="Describe booking milestone trigger and payout schedule"
                  required
                />
              </div>

              <div className="grid gap-1">
                <Label htmlFor="cfg-soc" className="text-xs font-semibold">
                  Society Program Note (Optional)
                </Label>
                <Input
                  id="cfg-soc"
                  value={cfgSocietyNote}
                  onChange={(e) => setCfgSocietyNote(e.target.value)}
                  placeholder="Optional housing society rules"
                />
              </div>

              {cfgError && (
                <div className="p-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                  {cfgError}
                </div>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={isSavingConfig}
                onClick={() => setConfigOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingConfig}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-semibold cursor-pointer"
              >
                {isSavingConfig ? "Saving..." : "Save Policy"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
