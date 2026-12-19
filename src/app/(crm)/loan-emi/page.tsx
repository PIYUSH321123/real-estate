"use client"

import * as React from "react"
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Calculator,
  Edit2,
  Info,
  Landmark,
  Percent,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react"
import { toast } from "sonner"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ConfirmActionDialog } from "@/components/ui/confirm-dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { formatInrCompact } from "@/lib/utils/money-format"
import {
  ALLOWED_LOAN_STAGES,
  calculateFoirEligibility,
  calculateLoanBreakdown,
  calculateMonthlyEmi,
  EMI_DISCLAIMER,
  FOIR_FORMULA_TOOLTIP,
  LOAN_LIMITS,
  LoanApplicationStage,
  validateLoanInputs,
} from "@/lib/utils/loan-math"

interface LoanApplicationRow {
  id: string
  leadId?: string
  clientName: string
  leadMobile?: string
  propertyTitle?: string
  bankName: string
  loanAmount: string
  interestRate: number
  tenureYears: number
  emiDisplay?: string
  stage: string
  agentName?: string
  notes?: string
  createdAt: string
}

interface PartnerBankRateRow {
  id: string
  lenderName: string
  interestRatePct: number
  processingFeePct: number | null
  effectiveFrom: string
  isActive: boolean
  updatedAt: string
}

interface HubLeadOption {
  id: string
  name: string
  locality: string
  bhk: string
  budgetDisplay: string
  status: string
  phoneDisplay: string
  hasValidPhone: boolean
  whatsappOptIn: boolean
}

interface HubPropertyOption {
  id: string
  title: string
  locality: string
  bhk: string
  priceInr: number
  priceDisplay: string
}

interface HubPayload {
  loans: LoanApplicationRow[]
  bankRates: PartnerBankRateRow[]
  ratesUpdatedAt: string | null
  ratesMigrationPending: boolean
  leads: HubLeadOption[]
  properties: HubPropertyOption[]
  whatsappConfig: {
    configured: boolean
    missingKeys: string[]
  }
  viewer: {
    role: string
    isAdmin: boolean
    canEditRates: boolean
    canUpdateStage: boolean
    canSendQuote: boolean
    canCreateApplication: boolean
  }
}

function getTodayIsoDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function clampValue(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min
  return Math.min(max, Math.max(min, val))
}

export default function LoanEmiPage() {
  const [hubData, setHubData] = React.useState<HubPayload | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)

  // Calculator inputs (Rupees, synced slider + numeric values)
  const [propertyPrice, setPropertyPrice] = React.useState<number>(0)
  const [propertyPriceInput, setPropertyPriceInput] = React.useState<string>("0")
  const [downPaymentPercent, setDownPaymentPercent] = React.useState<number>(20)
  const [tenureYears, setTenureYears] = React.useState<number>(20)
  const [interestRate, setInterestRate] = React.useState<number>(8.5)
  const [appliedLenderLabel, setAppliedLenderLabel] = React.useState<string | null>(null)

  // FOIR & Lead selector states (income/EMI never persisted or logged)
  const [buyerMode, setBuyerMode] = React.useState<"lead" | "walkin">("lead")
  const [leadSearchQuery, setLeadSearchQuery] = React.useState("")
  const [selectedLeadId, setSelectedLeadId] = React.useState<string>("")
  const [walkInBuyerName, setWalkInBuyerName] = React.useState<string>("")
  const [foirPercent, setFoirPercent] = React.useState<number>(LOAN_LIMITS.FOIR_PCT.default)
  const [monthlyIncome, setMonthlyIncome] = React.useState<number>(0)
  const [existingEmi, setExistingEmi] = React.useState<number>(0)

  // Quote Share state & outcome banner
  const [pendingShareAction, setPendingShareAction] = React.useState<{
    lenderName?: string
    interestRatePct: number
  } | null>(null)
  const [isDispatchingQuote, setIsDispatchingQuote] = React.useState(false)
  const [quoteStatusBanner, setQuoteStatusBanner] = React.useState<{
    sentCount: number
    skippedCount: number
    reasons: string[]
  } | null>(null)

  // Log Application modal states
  const [newLoanModalOpen, setNewLoanModalOpen] = React.useState(false)
  const [newAppBuyerMode, setNewAppBuyerMode] = React.useState<"lead" | "walkin">("lead")
  const [newAppLeadId, setNewAppLeadId] = React.useState("")
  const [newAppWalkInName, setNewAppWalkInName] = React.useState("")
  const [newAppPropertyTitle, setNewAppPropertyTitle] = React.useState("")
  const [newAppBank, setNewAppBank] = React.useState("")
  const [newAppCustomBank, setNewAppCustomBank] = React.useState("")
  const [newAppAmountInr, setNewAppAmountInr] = React.useState<string>("")
  const [newAppStage, setNewAppStage] = React.useState<LoanApplicationStage>("Docs Collected")
  const [newAppAppliedDate, setNewAppAppliedDate] = React.useState<string>(getTodayIsoDate)
  const [isSubmittingApp, setIsSubmittingApp] = React.useState(false)
  const [updatingLoanId, setUpdatingLoanId] = React.useState<string | null>(null)

  // Admin Partner Bank Rate modal states
  const [rateModalOpen, setRateModalOpen] = React.useState(false)
  const [editingRateId, setEditingRateId] = React.useState<string | null>(null)
  const [rateFormLender, setRateFormLender] = React.useState("")
  const [rateFormPct, setRateFormPct] = React.useState("8.50")
  const [rateFormFeePct, setRateFormFeePct] = React.useState("0.25")
  const [rateFormEffective, setRateFormEffective] = React.useState<string>(getTodayIsoDate)
  const [rateFormActive, setRateFormActive] = React.useState(true)
  const [isSavingRate, setIsSavingRate] = React.useState(false)
  const [pendingDeleteRate, setPendingDeleteRate] = React.useState<PartnerBankRateRow | null>(null)

  const refreshHub = React.useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const res = await fetch("/api/loans", { cache: "no-store" })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to load loan hub data")
      }
      setHubData(json)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load loan hub data")
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    let active = true
    fetch("/api/loans", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json()
        if (!res.ok) {
          throw new Error(json?.error || "Failed to load loan hub data")
        }
        return json as HubPayload
      })
      .then((json) => {
        if (!active) return
        setHubData(json)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(err instanceof Error ? err.message : "Failed to load loan hub data")
      })
      .finally(() => {
        if (!active) return
        setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const loans = React.useMemo(() => hubData?.loans ?? [], [hubData])
  const bankRates = React.useMemo(() => hubData?.bankRates ?? [], [hubData])
  const activeBankRates = React.useMemo(
    () => bankRates.filter((r) => r.isActive),
    [bankRates]
  )
  const leads = React.useMemo(() => hubData?.leads ?? [], [hubData])
  const properties = React.useMemo(() => hubData?.properties ?? [], [hubData])
  const viewer = hubData?.viewer ?? {
    role: "",
    isAdmin: false,
    canEditRates: false,
    canUpdateStage: false,
    canSendQuote: false,
    canCreateApplication: false,
  }
  const whatsappConfigured = Boolean(hubData?.whatsappConfig?.configured)

  const filteredLeads = React.useMemo(() => {
    const q = leadSearchQuery.trim().toLowerCase()
    if (!q) return leads
    return leads.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.locality.toLowerCase().includes(q) ||
        l.bhk.toLowerCase().includes(q)
    )
  }, [leads, leadSearchQuery])

  const selectedLead = React.useMemo(() => {
    if (buyerMode !== "lead" || !selectedLeadId) return null
    return leads.find((l) => l.id === selectedLeadId) || null
  }, [buyerMode, leads, selectedLeadId])

  const bestBankRate = React.useMemo(() => {
    if (activeBankRates.length === 0) return null
    return [...activeBankRates].sort((a, b) => a.interestRatePct - b.interestRatePct)[0]
  }, [activeBankRates])

  const validationErrors = React.useMemo(
    () =>
      validateLoanInputs({
        propertyPrice,
        downPaymentPercent,
        tenureYears,
        interestRate,
        foirPercent,
        monthlyIncome,
        existingEmi,
      }),
    [propertyPrice, downPaymentPercent, tenureYears, interestRate, foirPercent, monthlyIncome, existingEmi]
  )
  const hasCalcValidationErrors =
    Boolean(validationErrors.propertyPrice) ||
    Boolean(validationErrors.downPaymentPercent) ||
    Boolean(validationErrors.tenureYears) ||
    Boolean(validationErrors.interestRate)

  const breakdown = React.useMemo(
    () =>
      calculateLoanBreakdown(
        propertyPrice,
        clampValue(downPaymentPercent, LOAN_LIMITS.DOWN_PAYMENT_PCT.min, LOAN_LIMITS.DOWN_PAYMENT_PCT.max),
        clampValue(tenureYears, LOAN_LIMITS.TENURE_YEARS.min, LOAN_LIMITS.TENURE_YEARS.max),
        clampValue(interestRate, LOAN_LIMITS.INTEREST_RATE_PCT.min, LOAN_LIMITS.INTEREST_RATE_PCT.max)
      ),
    [propertyPrice, downPaymentPercent, tenureYears, interestRate]
  )

  const foirResult = React.useMemo(
    () =>
      calculateFoirEligibility({
        monthlyGrossIncome: monthlyIncome,
        existingMonthlyEmis: existingEmi,
        foirPercent,
        annualRatePct: clampValue(
          interestRate,
          LOAN_LIMITS.INTEREST_RATE_PCT.min,
          LOAN_LIMITS.INTEREST_RATE_PCT.max
        ),
        tenureYears: clampValue(
          tenureYears,
          LOAN_LIMITS.TENURE_YEARS.min,
          LOAN_LIMITS.TENURE_YEARS.max
        ),
        downPaymentPercent: clampValue(
          downPaymentPercent,
          LOAN_LIMITS.DOWN_PAYMENT_PCT.min,
          LOAN_LIMITS.DOWN_PAYMENT_PCT.max
        ),
      }),
    [monthlyIncome, existingEmi, foirPercent, interestRate, tenureYears, downPaymentPercent]
  )

  // Determine exact blocker reason for WhatsApp Quote button
  const quoteDisabledReason = React.useMemo(() => {
    if (!viewer.canSendQuote) return "Your role does not have permission to send client quotes."
    if (buyerMode === "walkin" || !selectedLead) {
      return "Select a registered CRM lead (walk-in buyers cannot receive WhatsApp quotes)."
    }
    if (!selectedLead.hasValidPhone) {
      return "Selected lead does not have a valid phone number on file."
    }
    if (!whatsappConfigured) {
      return "WhatsApp provider is not configured on the server."
    }
    if (propertyPrice <= 0 || hasCalcValidationErrors) {
      return "Enter a valid property price and calculator ranges before sending a quote."
    }
    return null
  }, [viewer.canSendQuote, buyerMode, selectedLead, whatsappConfigured, propertyPrice, hasCalcValidationErrors])

  const handlePropertyPriceTextChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, "")
    setPropertyPriceInput(cleaned ? Number(cleaned).toLocaleString("en-IN") : "")
    setPropertyPrice(cleaned ? Number(cleaned) : 0)
  }

  const handleDispatchQuoteConfirmed = async () => {
    if (!pendingShareAction || !selectedLead) return
    setIsDispatchingQuote(true)
    setQuoteStatusBanner(null)

    try {
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_quote",
          leadId: selectedLead.id,
          lenderName: pendingShareAction.lenderName,
          propertyPriceInr: propertyPrice,
          downPaymentPercent: clampValue(
            downPaymentPercent,
            LOAN_LIMITS.DOWN_PAYMENT_PCT.min,
            LOAN_LIMITS.DOWN_PAYMENT_PCT.max
          ),
          tenureYears: Math.round(
            clampValue(tenureYears, LOAN_LIMITS.TENURE_YEARS.min, LOAN_LIMITS.TENURE_YEARS.max)
          ),
          interestRatePct: clampValue(
            pendingShareAction.interestRatePct,
            LOAN_LIMITS.INTEREST_RATE_PCT.min,
            LOAN_LIMITS.INTEREST_RATE_PCT.max
          ),
        }),
      })
      const json = await res.json()

      if (!res.ok || !json.success) {
        const skipReasons: string[] = Array.isArray(json?.skipReasons)
          ? json.skipReasons
          : [json?.error || "Quote could not be dispatched."]
        setQuoteStatusBanner({
          sentCount: Number(json?.sentCount ?? 0),
          skippedCount: Number(json?.skippedCount ?? 1),
          reasons: skipReasons,
        })
        toast.error("Quote Skipped / Blocked", {
          description: skipReasons[0],
        })
        return
      }

      setQuoteStatusBanner({
        sentCount: Number(json.sentCount ?? 1),
        skippedCount: Number(json.skippedCount ?? 0),
        reasons: [],
      })
      toast.success(`Loan quote dispatched to ${selectedLead.name}`, {
        description: "Logged on lead timeline & audit trail (pipeline stage unchanged).",
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to dispatch WhatsApp quote."
      toast.error(msg)
    } finally {
      setIsDispatchingQuote(false)
      setPendingShareAction(null)
    }
  }

  const openNewLoanModal = () => {
    setNewAppBuyerMode(buyerMode === "lead" && selectedLead ? "lead" : "lead")
    setNewAppLeadId(selectedLead?.id || "")
    setNewAppWalkInName(buyerMode === "walkin" ? walkInBuyerName : "")
    setNewAppBank(bestBankRate?.lenderName || activeBankRates[0]?.lenderName || "other")
    setNewAppCustomBank("")
    setNewAppAmountInr(breakdown.loanPrincipal > 0 ? String(breakdown.loanPrincipal) : "")
    setNewAppStage("Docs Collected")
    setNewAppAppliedDate(getTodayIsoDate())
    setNewLoanModalOpen(true)
  }

  const handleAddLoanApplicationSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const parsedAmount = Number(newAppAmountInr.replace(/,/g, "").trim())
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1000) {
      toast.error("Enter a valid loan amount of at least ₹1,000.")
      return
    }
    if (parsedAmount > LOAN_LIMITS.LOAN_AMOUNT_MAX_INR) {
      toast.error("Loan amount exceeds ₹10,000 Cr limit.")
      return
    }

    const bankPartner =
      newAppBank === "other" ? newAppCustomBank.trim() : newAppBank.trim()
    if (bankPartner.length < 2) {
      toast.error("Select or enter a valid bank partner name.")
      return
    }

    if (newAppBuyerMode === "lead" && !newAppLeadId) {
      toast.error("Select a CRM lead or switch to Walk-in Buyer.")
      return
    }
    if (newAppBuyerMode === "walkin" && newAppWalkInName.trim().length < 2) {
      toast.error("Enter a walk-in buyer name (at least 2 characters).")
      return
    }
    if (!newAppAppliedDate || newAppAppliedDate > getTodayIsoDate()) {
      toast.error("Applied date must be today or an earlier valid date.")
      return
    }

    setIsSubmittingApp(true)
    try {
      const emiVal = calculateMonthlyEmi(parsedAmount, interestRate, tenureYears)
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_application",
          leadId: newAppBuyerMode === "lead" ? newAppLeadId : undefined,
          clientName: newAppBuyerMode === "walkin" ? newAppWalkInName.trim() : undefined,
          propertyTitle: newAppPropertyTitle.trim() || undefined,
          loanAmountInr: parsedAmount,
          bankPartner,
          interestRate: clampValue(
            interestRate,
            LOAN_LIMITS.INTEREST_RATE_PCT.min,
            LOAN_LIMITS.INTEREST_RATE_PCT.max
          ),
          tenureYears: Math.round(
            clampValue(tenureYears, LOAN_LIMITS.TENURE_YEARS.min, LOAN_LIMITS.TENURE_YEARS.max)
          ),
          emiDisplay: emiVal > 0 ? `₹${emiVal.toLocaleString("en-IN")}/mo` : undefined,
          stage: newAppStage,
          appliedDate: newAppAppliedDate,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to log loan application")
      }

      setNewLoanModalOpen(false)
      toast.success("Home loan application logged")
      await refreshHub()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to log loan application")
    } finally {
      setIsSubmittingApp(false)
    }
  }

  const handleLoanStageChange = async (loanId: string, nextStage: LoanApplicationStage) => {
    const previousLoans = loans
    setUpdatingLoanId(loanId)
    setHubData((prev) =>
      prev
        ? {
            ...prev,
            loans: prev.loans.map((item) =>
              item.id === loanId ? { ...item, stage: nextStage } : item
            ),
          }
        : prev
    )

    try {
      const res = await fetch("/api/loans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: loanId, stage: nextStage }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to update stage")
      }
      toast.success(`Application moved to ${nextStage}`)
    } catch (err) {
      // Rollback on failure
      setHubData((prev) => (prev ? { ...prev, loans: previousLoans } : prev))
      toast.error(err instanceof Error ? err.message : "Could not update loan stage")
    } finally {
      setUpdatingLoanId(null)
    }
  }

  const openAddRateModal = () => {
    setEditingRateId(null)
    setRateFormLender("")
    setRateFormPct("8.50")
    setRateFormFeePct("0.25")
    setRateFormEffective(getTodayIsoDate())
    setRateFormActive(true)
    setRateModalOpen(true)
  }

  const openEditRateModal = (row: PartnerBankRateRow) => {
    setEditingRateId(row.id)
    setRateFormLender(row.lenderName)
    setRateFormPct(row.interestRatePct.toFixed(2))
    setRateFormFeePct(row.processingFeePct !== null ? row.processingFeePct.toFixed(2) : "")
    setRateFormEffective(row.effectiveFrom.slice(0, 10))
    setRateFormActive(row.isActive)
    setRateModalOpen(true)
  }

  const handleSaveRateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const rateVal = Number(rateFormPct)
    const feeVal = rateFormFeePct.trim() === "" ? null : Number(rateFormFeePct)

    if (rateFormLender.trim().length < 2) {
      toast.error("Lender name must be at least 2 characters.")
      return
    }
    if (!Number.isFinite(rateVal) || rateVal < 1 || rateVal > 20) {
      toast.error("Interest rate must be between 1% and 20%.")
      return
    }
    if (feeVal !== null && (!Number.isFinite(feeVal) || feeVal < 0 || feeVal > 10)) {
      toast.error("Processing fee % must be between 0% and 10%.")
      return
    }

    setIsSavingRate(true)
    try {
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_rate",
          id: editingRateId || undefined,
          lenderName: rateFormLender.trim(),
          interestRatePct: rateVal,
          processingFeePct: feeVal,
          effectiveFrom: rateFormEffective,
          isActive: rateFormActive,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to save bank rate")
      }
      setRateModalOpen(false)
      toast.success(editingRateId ? "Partner bank rate updated" : "Partner bank rate added")
      await refreshHub()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save partner bank rate")
    } finally {
      setIsSavingRate(false)
    }
  }

  const handleDeleteRateConfirmed = async () => {
    if (!pendingDeleteRate) return
    try {
      const res = await fetch(
        `/api/loans?rateId=${encodeURIComponent(pendingDeleteRate.id)}`,
        { method: "DELETE" }
      )
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to remove bank rate")
      }
      toast.success(`Removed ${pendingDeleteRate.lenderName}`)
      setPendingDeleteRate(null)
      await refreshHub()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete bank rate")
    }
  }

  const formattedRatesDate = hubData?.ratesUpdatedAt
    ? new Date(hubData.ratesUpdatedAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null

  const activeBuyerDisplayName =
    buyerMode === "walkin"
      ? walkInBuyerName.trim() || "Walk-in Buyer"
      : selectedLead?.name || "No buyer selected"

  return (
    <TooltipProvider>
      <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-5 overflow-x-hidden">
        {/* 1. Header Toolbar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
                Loan &amp; EMI Calculator Hub
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
                <Landmark className="size-3" />
                Banking Desk
              </span>
            </div>
            <p className="text-sm text-[#5B6B65] mt-0.5">
              Mortgage amortization, buyer borrowing capacity analysis (FOIR), and tenant-configured bank rate comparisons.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              disabled={!viewer.canCreateApplication || isLoading}
              onClick={openNewLoanModal}
              className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] font-bold text-xs h-9 px-3.5 rounded-xl cursor-pointer shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="size-3.5 text-[#0F766E]" />
              <span className="text-[#14211C] font-bold">Log Application</span>
            </Button>

            <span title={quoteDisabledReason || "Send EMI quote via WhatsApp"}>
              <Button
                type="button"
                disabled={Boolean(quoteDisabledReason) || isDispatchingQuote}
                onClick={() =>
                  setPendingShareAction({
                    interestRatePct: interestRate,
                  })
                }
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="size-4" />
                <span>Send Quote to Client</span>
              </Button>
            </span>
          </div>
        </div>

        {/* Indicative Disclaimer Banner */}
        <div className="flex items-center gap-2 px-3.5 py-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl text-xs text-[#92400E]">
          <AlertTriangle className="size-4 shrink-0 text-[#D97706]" />
          <span className="font-medium">{EMI_DISCLAIMER}</span>
        </div>

        {/* Quote Share Skipped / Result Banner */}
        {quoteStatusBanner && (
          <div
            className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
              quoteStatusBanner.sentCount > 0
                ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
                : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  Quote Dispatch Summary: {quoteStatusBanner.sentCount} sent,{" "}
                  {quoteStatusBanner.skippedCount} skipped
                </div>
                {quoteStatusBanner.reasons.length > 0 && (
                  <div className="mt-0.5">
                    Reason: {quoteStatusBanner.reasons.join("; ")}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQuoteStatusBanner(null)}
              className="text-[11px] font-bold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Load Error State */}
        {loadError && (
          <Card className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="size-4 shrink-0" />
              <span className="font-semibold">{loadError}</span>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => void refreshHub()}
              className="bg-white text-[#991B1B] border border-[#FCA5A5] hover:bg-[#FEE2E2] text-xs h-8 px-3 rounded-lg"
            >
              <RefreshCw className="size-3.5 mr-1.5" />
              Retry
            </Button>
          </Card>
        )}

        {/* 2. Top Summary Scorecards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <div className="flex items-center justify-between text-[#5B6B65]">
              <span className="text-xs font-bold uppercase tracking-wider">Estimated EMI</span>
              <Calculator className="size-4 text-[#0F766E]" />
            </div>
            <div className="text-2xl font-black text-[#0F766E] mt-2">
              {propertyPrice > 0 && !hasCalcValidationErrors
                ? `₹${breakdown.monthlyEmi.toLocaleString("en-IN")}/mo`
                : "—"}
            </div>
            <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
              @{interestRate}% p.a. for {tenureYears} yrs
            </span>
          </Card>

          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <div className="flex items-center justify-between text-[#5B6B65]">
              <span className="text-xs font-bold uppercase tracking-wider">Loan Principal</span>
              <Banknote className="size-4 text-[#0F766E]" />
            </div>
            <div className="text-2xl font-black text-[#14211C] mt-2">
              {propertyPrice > 0 && !hasCalcValidationErrors
                ? formatInrCompact(breakdown.loanPrincipal, { isPaise: false })
                : "—"}
            </div>
            <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
              {100 - downPaymentPercent}% of property value
            </span>
          </Card>

          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <div className="flex items-center justify-between text-[#5B6B65]">
              <span className="text-xs font-bold uppercase tracking-wider">Eligible Capacity</span>
              <ShieldCheck className="size-4 text-[#D97706]" />
            </div>
            <div className="text-2xl font-black text-[#D97706] mt-2">
              {monthlyIncome > 0 && !validationErrors.foirPercent
                ? formatInrCompact(foirResult.eligibleLoanPrincipal, { isPaise: false })
                : "—"}
            </div>
            <span className="text-[11px] text-[#5B6B65] mt-0.5 block truncate">
              {foirResult.foirPercent}% FOIR · {activeBuyerDisplayName}
            </span>
          </Card>

          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <div className="flex items-center justify-between text-[#5B6B65]">
              <span className="text-xs font-bold uppercase tracking-wider">Best Bank Rate</span>
              <Percent className="size-4 text-[#0F766E]" />
            </div>
            <div className="text-2xl font-black text-[#14211C] mt-2">
              {isLoading ? "…" : bestBankRate ? `${bestBankRate.interestRatePct.toFixed(2)}% p.a.` : "—"}
            </div>
            <span className="text-[11px] text-[#5B6B65] mt-0.5 block truncate">
              {isLoading ? "Loading rates..." : bestBankRate ? bestBankRate.lenderName : "Rates not set"}
            </span>
          </Card>
        </div>

        {/* 3. 3-Panel Finance Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* PANEL 1: Interactive Loan Calculator */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EF] mb-4">
                <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
                  <Calculator className="size-4 text-[#0F766E]" />
                  <span>EMI Calculator</span>
                </h3>
                {appliedLenderLabel ? (
                  <span className="text-[10px] font-bold text-[#0F766E] bg-[#E6F4F1] px-2 py-0.5 rounded-full">
                    {appliedLenderLabel}
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-[#5B6B65] bg-[#F3F5F4] px-2 py-0.5 rounded-full">
                    Custom Inputs
                  </span>
                )}
              </div>

              <div className="space-y-4 text-xs">
                {/* Property Price (Rupees with Lakh/Cr Preview) */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <Label className="text-xs font-bold text-[#14211C]">
                      Property Price (₹ Rupees)
                    </Label>
                    <span className="font-black text-[#0F766E]">
                      {propertyPrice > 0
                        ? formatInrCompact(propertyPrice, { isPaise: false })
                        : "₹0"}
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6B65] font-bold">
                      ₹
                    </span>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={propertyPriceInput}
                      onChange={(e) => handlePropertyPriceTextChange(e.target.value)}
                      placeholder="e.g. 1,25,00,000"
                      className="pl-7 h-9 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                    />
                  </div>
                  {validationErrors.propertyPrice && (
                    <p className="text-[11px] text-[#DC2626] mt-1">{validationErrors.propertyPrice}</p>
                  )}
                </div>

                {/* Down Payment % Slider + Synced Number Input (0-90%) */}
                <div>
                  <div className="flex justify-between items-center mb-1 gap-2">
                    <Label className="text-xs font-bold text-[#14211C]">
                      Down Payment (0–90%)
                    </Label>
                    <div className="flex items-center gap-2">
                      <span className="text-[#5B6B65]">
                        {formatInrCompact(breakdown.downPaymentAmount, {
                          isPaise: false,
                          showZero: true,
                        })}
                      </span>
                      <Input
                        type="number"
                        min={LOAN_LIMITS.DOWN_PAYMENT_PCT.min}
                        max={LOAN_LIMITS.DOWN_PAYMENT_PCT.max}
                        step={1}
                        value={downPaymentPercent}
                        onChange={(e) => setDownPaymentPercent(Number(e.target.value))}
                        onBlur={() =>
                          setDownPaymentPercent((v) =>
                            clampValue(
                              v,
                              LOAN_LIMITS.DOWN_PAYMENT_PCT.min,
                              LOAN_LIMITS.DOWN_PAYMENT_PCT.max
                            )
                          )
                        }
                        className="w-16 h-7 text-right text-xs font-bold px-2 border-[#D1D5DB]"
                      />
                      <span className="font-bold text-[#5B6B65]">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={LOAN_LIMITS.DOWN_PAYMENT_PCT.min}
                    max={LOAN_LIMITS.DOWN_PAYMENT_PCT.max}
                    step="1"
                    value={clampValue(
                      downPaymentPercent,
                      LOAN_LIMITS.DOWN_PAYMENT_PCT.min,
                      LOAN_LIMITS.DOWN_PAYMENT_PCT.max
                    )}
                    onChange={(e) => setDownPaymentPercent(Number(e.target.value))}
                    className="w-full accent-[#0F766E] cursor-pointer"
                  />
                  {validationErrors.downPaymentPercent && (
                    <p className="text-[11px] text-[#DC2626] mt-0.5">
                      {validationErrors.downPaymentPercent}
                    </p>
                  )}
                </div>

                {/* Tenure Years Slider + Synced Number Input (1-30 yrs) */}
                <div>
                  <div className="flex justify-between items-center mb-1 gap-2">
                    <Label className="text-xs font-bold text-[#14211C]">
                      Loan Tenure (1–30 Yrs)
                    </Label>
                    <div className="flex items-center gap-2">
                      <span className="text-[#5B6B65]">{breakdown.totalMonths} mos</span>
                      <Input
                        type="number"
                        min={LOAN_LIMITS.TENURE_YEARS.min}
                        max={LOAN_LIMITS.TENURE_YEARS.max}
                        step={1}
                        value={tenureYears}
                        onChange={(e) => setTenureYears(Number(e.target.value))}
                        onBlur={() =>
                          setTenureYears((v) =>
                            Math.round(
                              clampValue(
                                v,
                                LOAN_LIMITS.TENURE_YEARS.min,
                                LOAN_LIMITS.TENURE_YEARS.max
                              )
                            )
                          )
                        }
                        className="w-16 h-7 text-right text-xs font-bold px-2 border-[#D1D5DB]"
                      />
                      <span className="font-bold text-[#5B6B65]">Yrs</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={LOAN_LIMITS.TENURE_YEARS.min}
                    max={LOAN_LIMITS.TENURE_YEARS.max}
                    step="1"
                    value={clampValue(
                      tenureYears,
                      LOAN_LIMITS.TENURE_YEARS.min,
                      LOAN_LIMITS.TENURE_YEARS.max
                    )}
                    onChange={(e) => setTenureYears(Number(e.target.value))}
                    className="w-full accent-[#0F766E] cursor-pointer"
                  />
                  {validationErrors.tenureYears && (
                    <p className="text-[11px] text-[#DC2626] mt-0.5">
                      {validationErrors.tenureYears}
                    </p>
                  )}
                </div>

                {/* Interest Rate Slider + Synced Number Input (1-20%) */}
                <div>
                  <div className="flex justify-between items-center mb-1 gap-2">
                    <Label className="text-xs font-bold text-[#14211C]">
                      Interest Rate (1–20% p.a.)
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min={LOAN_LIMITS.INTEREST_RATE_PCT.min}
                        max={LOAN_LIMITS.INTEREST_RATE_PCT.max}
                        step={0.05}
                        value={interestRate}
                        onChange={(e) => {
                          setAppliedLenderLabel(null)
                          setInterestRate(Number(e.target.value))
                        }}
                        onBlur={() =>
                          setInterestRate((v) =>
                            clampValue(
                              v,
                              LOAN_LIMITS.INTEREST_RATE_PCT.min,
                              LOAN_LIMITS.INTEREST_RATE_PCT.max
                            )
                          )
                        }
                        className="w-18 h-7 text-right text-xs font-bold px-2 border-[#D1D5DB]"
                      />
                      <span className="font-bold text-[#0F766E]">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={LOAN_LIMITS.INTEREST_RATE_PCT.min}
                    max={LOAN_LIMITS.INTEREST_RATE_PCT.max}
                    step="0.05"
                    value={clampValue(
                      interestRate,
                      LOAN_LIMITS.INTEREST_RATE_PCT.min,
                      LOAN_LIMITS.INTEREST_RATE_PCT.max
                    )}
                    onChange={(e) => {
                      setAppliedLenderLabel(null)
                      setInterestRate(Number(e.target.value))
                    }}
                    className="w-full accent-[#0F766E] cursor-pointer"
                  />
                  {validationErrors.interestRate && (
                    <p className="text-[11px] text-[#DC2626] mt-0.5">
                      {validationErrors.interestRate}
                    </p>
                  )}
                </div>

                {/* Output Result Card */}
                <div className="p-4 bg-gradient-to-r from-[#F0FDF4] to-[#E6F4F1] border border-[#99C7BE]/40 rounded-xl text-center space-y-1">
                  <div className="text-[11px] font-bold text-[#5B6B65] uppercase tracking-wider">
                    Monthly Home Loan EMI
                  </div>
                  <div className="text-3xl font-black text-[#0F766E]">
                    {propertyPrice > 0 && !hasCalcValidationErrors
                      ? `₹${breakdown.monthlyEmi.toLocaleString("en-IN")}`
                      : "—"}
                  </div>
                  <div className="text-[10px] text-[#0B4F49] font-medium pt-1">
                    Principal:{" "}
                    {propertyPrice > 0
                      ? formatInrCompact(breakdown.loanPrincipal, { isPaise: false })
                      : "—"}{" "}
                    · Total Interest:{" "}
                    {propertyPrice > 0
                      ? formatInrCompact(breakdown.totalInterest, { isPaise: false })
                      : "—"}
                  </div>
                </div>

                {/* Principal vs Interest Ratio Bar */}
                <div>
                  <div className="flex justify-between text-[10px] font-bold text-[#5B6B65] mb-1">
                    <span>
                      Principal: {propertyPrice > 0 ? `${breakdown.principalRatioPct}%` : "—"}
                    </span>
                    <span>
                      Interest: {propertyPrice > 0 ? `${breakdown.interestRatioPct}%` : "—"}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#FEF3C7] rounded-full overflow-hidden flex">
                    <div
                      className="bg-[#0F766E] h-full"
                      style={{ width: `${propertyPrice > 0 ? breakdown.principalRatioPct : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-[#5B6B65] mt-4 pt-3 border-t border-[#EEF1EF]">
              {EMI_DISCLAIMER}
            </div>
          </Card>

          {/* PANEL 2: Borrower Eligibility & FOIR Analysis */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EF] mb-4">
                <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
                  <UserCheck className="size-4 text-[#0F766E]" />
                  <span>Eligibility &amp; FOIR</span>
                </h3>
                <div className="flex items-center gap-1 bg-[#F3F5F4] p-0.5 rounded-lg text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setBuyerMode("lead")}
                    className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      buyerMode === "lead" ? "bg-white text-[#0F766E] shadow-2xs" : "text-[#5B6B65]"
                    }`}
                  >
                    CRM Lead
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuyerMode("walkin")}
                    className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      buyerMode === "walkin" ? "bg-white text-[#0F766E] shadow-2xs" : "text-[#5B6B65]"
                    }`}
                  >
                    Walk-in
                  </button>
                </div>
              </div>

              <div className="space-y-3.5 text-xs">
                {/* Searchable Tenant Lead Selector vs Walk-in */}
                {buyerMode === "lead" ? (
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-[#14211C]">
                      Buyer Lead (Tenant Scoped)
                    </Label>
                    <div className="relative">
                      <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5B6B65]" />
                      <Input
                        type="text"
                        value={leadSearchQuery}
                        onChange={(e) => setLeadSearchQuery(e.target.value)}
                        placeholder="Search lead by name or locality..."
                        className="pl-8 h-8 bg-[#F9FAF9] border-[#D1D5DB] text-xs"
                      />
                    </div>
                    <Select value={selectedLeadId} onValueChange={setSelectedLeadId}>
                      <SelectTrigger className="w-full h-8 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-lg">
                        <SelectValue placeholder="Choose a buyer lead...">
                          {selectedLead
                            ? `${selectedLead.name}${selectedLead.locality ? ` · ${selectedLead.locality}` : ""}`
                            : "Choose a buyer lead..."}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50 max-h-60">
                        {filteredLeads.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-[#5B6B65]">
                            No matching leads found. Switch to Walk-in for manual entry.
                          </div>
                        ) : (
                          filteredLeads.map((l) => (
                            <SelectItem key={l.id} value={l.id}>
                              {l.name}
                              {l.locality ? ` · ${l.locality}` : ""}
                              {l.phoneDisplay ? ` (${l.phoneDisplay})` : " (No phone)"}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    {selectedLead && (
                      <div className="text-[11px] text-[#5B6B65] flex justify-between">
                        <span>Contact: {selectedLead.phoneDisplay || "No phone"}</span>
                        <span>{selectedLead.bhk || "—"}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-[#14211C]">
                      Walk-in Buyer Name (Local Only)
                    </Label>
                    <Input
                      type="text"
                      value={walkInBuyerName}
                      onChange={(e) => setWalkInBuyerName(e.target.value)}
                      placeholder="Enter walk-in client name..."
                      className="h-8 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                    />
                    <p className="text-[10px] text-[#5B6B65]">
                      WhatsApp quoting requires a registered CRM lead with consent.
                    </p>
                  </div>
                )}

                {/* FOIR % Configurable + Tooltip */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <div className="flex items-center gap-1.5">
                      <Label className="text-xs font-bold text-[#14211C]">
                        FOIR Ceiling (%)
                      </Label>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label="FOIR formula explanation"
                            className="text-[#5B6B65] hover:text-[#0F766E] cursor-pointer"
                          >
                            <Info className="size-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-xs text-[11px] leading-relaxed">
                          {FOIR_FORMULA_TOOLTIP}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <div className="flex items-center gap-1">
                      <Input
                        type="number"
                        min={LOAN_LIMITS.FOIR_PCT.min}
                        max={LOAN_LIMITS.FOIR_PCT.max}
                        step={5}
                        value={foirPercent}
                        onChange={(e) => setFoirPercent(Number(e.target.value))}
                        onBlur={() =>
                          setFoirPercent((v) =>
                            clampValue(v, LOAN_LIMITS.FOIR_PCT.min, LOAN_LIMITS.FOIR_PCT.max)
                          )
                        }
                        className="w-16 h-7 text-right text-xs font-bold px-2 border-[#D1D5DB]"
                      />
                      <span className="font-bold text-[#5B6B65]">%</span>
                    </div>
                  </div>
                  {validationErrors.foirPercent && (
                    <p className="text-[11px] text-[#DC2626] mt-0.5">
                      {validationErrors.foirPercent}
                    </p>
                  )}
                </div>

                {/* Monthly Gross Income */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <Label className="text-xs font-bold text-[#14211C]">
                      Monthly Gross Income (₹)
                    </Label>
                    <span className="font-black text-[#0F766E]">
                      {monthlyIncome > 0
                        ? formatInrCompact(monthlyIncome, { isPaise: false })
                        : "₹0"}
                    </span>
                  </div>
                  <Input
                    type="number"
                    min={0}
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(Math.max(0, Number(e.target.value) || 0))}
                    className="h-8 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                  />
                </div>

                {/* Existing Active EMIs */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <Label className="text-xs font-bold text-[#14211C]">
                      Existing Active EMIs (₹/mo)
                    </Label>
                    <span className="font-bold text-[#8F2A1D]">
                      {existingEmi > 0
                        ? `₹${existingEmi.toLocaleString("en-IN")}`
                        : "₹0"}
                    </span>
                  </div>
                  <Input
                    type="number"
                    min={0}
                    value={existingEmi}
                    onChange={(e) => setExistingEmi(Math.max(0, Number(e.target.value) || 0))}
                    className="h-8 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                  />
                </div>

                <div className="flex justify-between items-center py-1 border-b border-[#EEF1EF]">
                  <span className="text-[#5B6B65]">
                    Max FOIR Allowed ({foirResult.foirPercent}%):
                  </span>
                  <span className="font-black text-[#14211C]">
                    ₹{foirResult.maxFoirAllowedEmi.toLocaleString("en-IN")}/mo
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-[#EEF1EF]">
                  <span className="text-[#5B6B65]">Max Net Borrowing EMI:</span>
                  <span className="font-black text-[#0F766E]">
                    ₹{foirResult.maxNetBorrowingEmi.toLocaleString("en-IN")}/mo
                  </span>
                </div>

                {/* Sanction Result Banner */}
                <div className="p-3.5 bg-[#E6F4F1] rounded-xl border border-[#0F766E]/20 text-center space-y-1">
                  <span className="text-[11px] font-bold text-[#0F766E] uppercase tracking-wider block">
                    Indicative Eligible Sanction
                  </span>
                  <span className="text-2xl font-black text-[#0F766E] block">
                    {monthlyIncome > 0
                      ? formatInrCompact(foirResult.eligibleLoanPrincipal, { isPaise: false })
                      : "—"}
                  </span>
                  <span className="text-[10px] text-[#0B4F49] block font-medium">
                    {monthlyIncome > 0
                      ? `Supports property value up to ${formatInrCompact(
                          foirResult.maxSupportedPropertyPrice,
                          { isPaise: false }
                        )} (@ ${interestRate}%, ${tenureYears}y)`
                      : "Enter monthly income to compute inverse-EMI borrowing power."}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-[#5B6B65] mt-4 pt-3 border-t border-[#EEF1EF]">
              Calculated in browser only — buyer income and existing EMIs are never stored or logged.
            </div>
          </Card>

          {/* PANEL 3: Banking Partner Rate Comparison (Admin Editable, Zero Hardcoded Defaults) */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EEF1EF] mb-4">
                <div>
                  <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
                    <Landmark className="size-4 text-[#0F766E]" />
                    <span>Partner Bank Rates</span>
                  </h3>
                  <span className="text-[11px] font-semibold text-[#5B6B65] block mt-0.5">
                    {formattedRatesDate
                      ? `Indicative rates, updated ${formattedRatesDate}`
                      : "Rates not set"}
                  </span>
                </div>

                {viewer.canEditRates && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={openAddRateModal}
                    className="bg-[#E6F4F1] hover:bg-[#D1EBE5] text-[#0F766E] font-bold text-[11px] h-7 px-2.5 rounded-lg cursor-pointer"
                  >
                    <Plus className="size-3 mr-1" />
                    Add Rate
                  </Button>
                )}
              </div>

              {hubData?.ratesMigrationPending && (
                <div className="mb-3 p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl text-[11px] text-[#92400E]">
                  Partner bank rates table migration pending. Run{" "}
                  <code>npx prisma migrate deploy</code> after reviewing the SQL.
                </div>
              )}

              {isLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-10 w-full rounded-lg" />
                  <Skeleton className="h-10 w-full rounded-lg" />
                  <Skeleton className="h-10 w-full rounded-lg" />
                </div>
              ) : bankRates.length === 0 ? (
                <div className="py-10 px-3 text-center border border-dashed border-[#D1D5DB] rounded-xl bg-[#F9FAF9]">
                  <Landmark className="size-7 text-[#9CA3AF] mx-auto mb-2" />
                  <div className="text-xs font-bold text-[#14211C]">Rates not set</div>
                  <p className="text-[11px] text-[#5B6B65] mt-1">
                    {viewer.canEditRates
                      ? "Add your agency's partner bank interest rates to enable lender comparisons."
                      : "Contact your workspace admin to configure indicative partner bank rates."}
                  </p>
                  {viewer.canEditRates && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={openAddRateModal}
                      className="mt-3 bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-8 px-3 rounded-lg cursor-pointer"
                    >
                      <Plus className="size-3.5 mr-1" />
                      Add Partner Rate
                    </Button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                        <th className="py-2 px-1.5 font-bold">Lender</th>
                        <th className="py-2 px-1.5 font-bold text-center">Rate</th>
                        <th className="py-2 px-1.5 font-bold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF1EF]">
                      {bankRates.map((rateRow) => {
                        const rowEmi =
                          propertyPrice > 0
                            ? calculateMonthlyEmi(
                                breakdown.loanPrincipal,
                                rateRow.interestRatePct,
                                clampValue(
                                  tenureYears,
                                  LOAN_LIMITS.TENURE_YEARS.min,
                                  LOAN_LIMITS.TENURE_YEARS.max
                                )
                              )
                            : 0
                        return (
                          <tr
                            key={rateRow.id}
                            className={`hover:bg-[#F9FAF9] transition-colors ${
                              !rateRow.isActive ? "opacity-50" : ""
                            }`}
                          >
                            <td className="py-2.5 px-1.5">
                              <div className="font-bold text-[#14211C] flex items-center gap-1.5">
                                <span>{rateRow.lenderName}</span>
                                {!rateRow.isActive && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#E5E7EB] text-[#4B5563]">
                                    Paused
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#5B6B65]">
                                {propertyPrice > 0
                                  ? `EMI: ₹${rowEmi.toLocaleString("en-IN")}/mo`
                                  : "EMI: —"}{" "}
                                ·{" "}
                                {rateRow.processingFeePct !== null
                                  ? `Fee: ${rateRow.processingFeePct.toFixed(2)}%`
                                  : "Fee: —"}
                              </div>
                            </td>
                            <td className="py-2.5 px-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setInterestRate(rateRow.interestRatePct)
                                  setAppliedLenderLabel(rateRow.lenderName)
                                  toast.info(
                                    `Applied ${rateRow.lenderName} (${rateRow.interestRatePct.toFixed(2)}%) to calculator`
                                  )
                                }}
                                title="Click to apply this rate in calculator"
                                className="font-black text-[#0F766E] hover:underline cursor-pointer"
                              >
                                {rateRow.interestRatePct.toFixed(2)}%
                              </button>
                            </td>
                            <td className="py-2.5 px-1.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <span title={quoteDisabledReason || "Share offer via WhatsApp"}>
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={
                                      Boolean(quoteDisabledReason) ||
                                      !rateRow.isActive ||
                                      isDispatchingQuote
                                    }
                                    onClick={() =>
                                      setPendingShareAction({
                                        lenderName: rateRow.lenderName,
                                        interestRatePct: rateRow.interestRatePct,
                                      })
                                    }
                                    className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-[11px] h-7 px-2 rounded-lg font-bold cursor-pointer shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <Share2 className="size-3 mr-1" />
                                    <span>Share</span>
                                  </Button>
                                </span>

                                {viewer.canEditRates && (
                                  <>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => openEditRateModal(rateRow)}
                                      className="h-7 w-7 p-0 text-[#5B6B65] hover:text-[#14211C] cursor-pointer"
                                      title="Edit rate"
                                    >
                                      <Edit2 className="size-3" />
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => setPendingDeleteRate(rateRow)}
                                      className="h-7 w-7 p-0 text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                                      title="Delete rate"
                                    >
                                      <Trash2 className="size-3" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="p-3 bg-[#F8FAF9] rounded-xl border border-[#E3E7E4] text-[11px] text-[#5B6B65] mt-4">
              {EMI_DISCLAIMER} Sending a quote writes a timeline activity only and never alters lead pipeline stage.
            </div>
          </Card>
        </div>

        {/* 4. Active Loan Applications Pipeline Table */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-bold text-base text-[#14211C]">
                Active Home Loan Applications
              </h3>
              <p className="text-xs text-[#5B6B65]">
                Tenant-scoped banking sanction records and lender progress.
              </p>
            </div>
            <span className="text-xs font-bold text-[#0F766E] bg-[#E6F4F1] px-3 py-1 rounded-full">
              {loans.length} {loans.length === 1 ? "Application" : "Applications"}
            </span>
          </div>

          {isLoading ? (
            <div className="space-y-2.5 py-4">
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-3 px-3 font-bold">Applicant &amp; Contact</th>
                    <th className="py-3 px-3 font-bold">Property Unit</th>
                    <th className="py-3 px-3 font-bold">Loan Amount</th>
                    <th className="py-3 px-3 font-bold">Bank Partner</th>
                    <th className="py-3 px-3 font-bold text-center">Sanction Stage</th>
                    <th className="py-3 px-3 font-bold text-right">Applied Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {loans.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-[#5B6B65]">
                        No home loan applications logged yet. Click &quot;Log Application&quot; to start tracking.
                      </td>
                    </tr>
                  ) : (
                    loans.map((app) => (
                      <tr key={app.id} className="hover:bg-[#F9FAF9] transition-colors">
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-[#14211C]">{app.clientName}</div>
                          <div className="text-[11px] text-[#5B6B65]">
                            {app.leadMobile || (app.leadId ? "—" : "Walk-in Buyer")}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-[#14211C]">
                          {app.propertyTitle || "—"}
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="font-black text-sm text-[#0F766E]">
                            {app.loanAmount}
                          </span>
                          {app.emiDisplay && (
                            <div className="text-[10px] text-[#5B6B65]">
                              {app.emiDisplay} @ {app.interestRate}%
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-[#5B6B65] font-medium">
                          {app.bankName}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {viewer.canUpdateStage ? (
                            <Select
                              value={app.stage}
                              disabled={updatingLoanId === app.id}
                              onValueChange={(val) =>
                                void handleLoanStageChange(app.id, val as LoanApplicationStage)
                              }
                            >
                              <SelectTrigger className="h-7 text-[11px] font-bold bg-white border border-[#D1D5DB] rounded-full w-44 mx-auto">
                                <SelectValue>{app.stage}</SelectValue>
                              </SelectTrigger>
                              <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                                {ALLOWED_LOAN_STAGES.map((stg) => (
                                  <SelectItem key={stg} value={stg}>
                                    {stg}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#E6F4F1] text-[#0F766E]">
                              {app.stage}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right text-[#5B6B65] font-medium">
                          {new Date(app.createdAt).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* 5. Log Home Loan Application Dialog */}
        <Dialog open={newLoanModalOpen} onOpenChange={setNewLoanModalOpen}>
          <DialogContent className="sm:max-w-lg bg-white border border-[#E3E7E4] rounded-2xl p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Log Home Loan Application
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Record a buyer&apos;s lender sanction file in the tenant loan tracker.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleAddLoanApplicationSubmit} className="space-y-4 text-xs mt-2">
              <div className="flex items-center gap-2">
                <Label className="text-xs font-bold text-[#14211C]">Applicant Type:</Label>
                <div className="flex items-center gap-1 bg-[#F3F5F4] p-0.5 rounded-lg text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setNewAppBuyerMode("lead")}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      newAppBuyerMode === "lead" ? "bg-white text-[#0F766E]" : "text-[#5B6B65]"
                    }`}
                  >
                    CRM Lead
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewAppBuyerMode("walkin")}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      newAppBuyerMode === "walkin" ? "bg-white text-[#0F766E]" : "text-[#5B6B65]"
                    }`}
                  >
                    Walk-in Buyer
                  </button>
                </div>
              </div>

              {newAppBuyerMode === "lead" ? (
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Select Applicant Lead</Label>
                  <Select value={newAppLeadId} onValueChange={setNewAppLeadId}>
                    <SelectTrigger className="mt-1 w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl">
                      <SelectValue placeholder="Choose a lead...">
                        {leads.find((l) => l.id === newAppLeadId)?.name || "Choose a lead..."}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50 max-h-60">
                      {leads.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.name}
                          {l.locality ? ` · ${l.locality}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Walk-in Buyer Name</Label>
                  <Input
                    required
                    value={newAppWalkInName}
                    onChange={(e) => setNewAppWalkInName(e.target.value)}
                    placeholder="Full name of walk-in applicant"
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-xs font-semibold"
                  />
                </div>
              )}

              <div>
                <Label className="text-xs font-bold text-[#14211C]">
                  Property Unit (Optional)
                </Label>
                <Input
                  value={newAppPropertyTitle}
                  onChange={(e) => setNewAppPropertyTitle(e.target.value)}
                  placeholder={properties[0]?.title || "e.g. Skyline Heights 3BHK"}
                  className="mt-1 h-9 bg-white border-[#9CA3AF] text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Bank Partner</Label>
                  <Select value={newAppBank} onValueChange={setNewAppBank}>
                    <SelectTrigger className="mt-1 w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl">
                      <SelectValue placeholder="Choose bank...">
                        {newAppBank === "other" ? "Other / Custom Bank" : newAppBank || "Choose bank..."}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                      {activeBankRates.map((r) => (
                        <SelectItem key={r.id} value={r.lenderName}>
                          {r.lenderName} ({r.interestRatePct.toFixed(2)}%)
                        </SelectItem>
                      ))}
                      <SelectItem value="other">Other / Custom Bank</SelectItem>
                    </SelectContent>
                  </Select>
                  {newAppBank === "other" && (
                    <Input
                      required
                      value={newAppCustomBank}
                      onChange={(e) => setNewAppCustomBank(e.target.value)}
                      placeholder="Enter lender name..."
                      className="mt-2 h-8 bg-white border-[#9CA3AF] text-xs"
                    />
                  )}
                </div>

                <div>
                  <div className="flex justify-between items-center">
                    <Label className="text-xs font-bold text-[#14211C]">
                      Loan Amount (₹)
                    </Label>
                    <span className="text-[11px] font-bold text-[#0F766E]">
                      {Number(newAppAmountInr) > 0
                        ? formatInrCompact(Number(newAppAmountInr), { isPaise: false })
                        : "—"}
                    </span>
                  </div>
                  <Input
                    required
                    type="number"
                    min={1000}
                    step={1000}
                    value={newAppAmountInr}
                    onChange={(e) => setNewAppAmountInr(e.target.value)}
                    placeholder="e.g. 8500000"
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Initial Stage</Label>
                  <Select
                    value={newAppStage}
                    onValueChange={(v) => setNewAppStage(v as LoanApplicationStage)}
                  >
                    <SelectTrigger className="mt-1 w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl">
                      <SelectValue>{newAppStage}</SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                      {ALLOWED_LOAN_STAGES.map((stg) => (
                        <SelectItem key={stg} value={stg}>
                          {stg}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Applied Date</Label>
                  <Input
                    required
                    type="date"
                    max={getTodayIsoDate()}
                    value={newAppAppliedDate}
                    onChange={(e) => setNewAppAppliedDate(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                  />
                </div>
              </div>

              <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF] gap-2">
                <Button
                  type="button"
                  onClick={() => setNewLoanModalOpen(false)}
                  className="bg-white text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs font-semibold rounded-xl h-9 px-3 cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmittingApp}
                  className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl h-9 px-4 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingApp ? "Saving..." : "Submit Application"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* 6. Admin Partner Bank Rate Add/Edit Dialog */}
        <Dialog open={rateModalOpen} onOpenChange={setRateModalOpen}>
          <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                {editingRateId ? "Edit Partner Bank Rate" : "Add Partner Bank Rate"}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Admin-configured indicative lender rates for this workspace. All edits write to the audit log.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveRateSubmit} className="space-y-4 text-xs mt-2">
              <div>
                <Label className="text-xs font-bold text-[#14211C]">Lender Name</Label>
                <Input
                  required
                  value={rateFormLender}
                  onChange={(e) => setRateFormLender(e.target.value)}
                  placeholder="e.g. HDFC Bank / SBI"
                  className="mt-1 h-9 bg-white border-[#9CA3AF] text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">
                    Interest Rate (1–20% p.a.)
                  </Label>
                  <Input
                    required
                    type="number"
                    min={1}
                    max={20}
                    step={0.05}
                    value={rateFormPct}
                    onChange={(e) => setRateFormPct(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-xs font-semibold"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">
                    Processing Fee % (Optional)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    step={0.05}
                    value={rateFormFeePct}
                    onChange={(e) => setRateFormFeePct(e.target.value)}
                    placeholder="e.g. 0.25"
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Effective From</Label>
                  <Input
                    required
                    type="date"
                    value={rateFormEffective}
                    onChange={(e) => setRateFormEffective(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-xs font-semibold"
                  />
                </div>
                <label className="flex items-center gap-2 h-9 px-3 border border-[#D1D5DB] rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rateFormActive}
                    onChange={(e) => setRateFormActive(e.target.checked)}
                    className="accent-[#0F766E]"
                  />
                  <span className="font-semibold text-[#14211C]">Active in Hub</span>
                </label>
              </div>

              <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF] gap-2">
                <Button
                  type="button"
                  onClick={() => setRateModalOpen(false)}
                  className="bg-white text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs font-semibold rounded-xl h-9 px-3 cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingRate}
                  className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl h-9 px-4 cursor-pointer disabled:opacity-50"
                >
                  {isSavingRate ? "Saving..." : "Save Rate"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* 7. Guarded Quote Dispatch Confirm Dialog */}
        <ConfirmActionDialog
          open={Boolean(pendingShareAction)}
          onOpenChange={(open) => {
            if (!open && !isDispatchingQuote) setPendingShareAction(null)
          }}
          title={
            pendingShareAction?.lenderName
              ? `Send ${pendingShareAction.lenderName} Quote via WhatsApp?`
              : "Send EMI Quote via WhatsApp?"
          }
          description={
            selectedLead
              ? `Send indicative quote (EMI ₹${calculateMonthlyEmi(
                  breakdown.loanPrincipal,
                  pendingShareAction?.interestRatePct ?? interestRate,
                  tenureYears
                ).toLocaleString("en-IN")}/mo @ ${
                  pendingShareAction?.interestRatePct ?? interestRate
                }%) to ${selectedLead.name} (${selectedLead.phoneDisplay}). Compliance consent/DND checks will run first, a "Loan Quote Dispatched" timeline activity + AuditLog will be recorded, and the lead's pipeline stage will NOT change.`
              : "Select a CRM lead first."
          }
          confirmLabel={isDispatchingQuote ? "Sending..." : "Send WhatsApp Quote"}
          onConfirm={() => {
            void handleDispatchQuoteConfirmed()
          }}
        />

        {/* 8. Admin Delete Rate Confirm Dialog */}
        <ConfirmActionDialog
          open={Boolean(pendingDeleteRate)}
          onOpenChange={(open) => {
            if (!open) setPendingDeleteRate(null)
          }}
          title={`Remove ${pendingDeleteRate?.lenderName || "bank rate"}?`}
          description="This removes the lender rate from your tenant comparison table and logs the action in AuditLog."
          confirmLabel="Delete Rate"
          onConfirm={() => {
            void handleDeleteRateConfirmed()
          }}
        />
      </div>
    </TooltipProvider>
  )
}
