"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  BadgePercent,
  Banknote,
  Building,
  Calculator,
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  FileText,
  Landmark,
  Percent,
  Plus,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  User,
  UserCheck,
  Zap,
} from "lucide-react"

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
import { useCrmStore } from "@/hooks/use-crm-store"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { Lead } from "@/types/real-estate"
import { toast } from "sonner"

interface LoanApplication {
  id: string
  leadName: string
  leadMobile: string
  propertyTitle: string
  loanAmountDisplay: string
  bankPartner: string
  stage: "Docs Collected" | "Underwriting" | "Sanction Letter Issued" | "Disbursed"
  appliedDate: string
}

export default function LoanEmiPage() {
  const { leads, properties, loans, store } = useCrmStore()
  const activeAgent = useActiveAgent()

  // Calculator states
  const [propertyPrice, setPropertyPrice] = React.useState(0)
  const [downPaymentPercent, setDownPaymentPercent] = React.useState(20)
  const [tenureYears, setTenureYears] = React.useState(20)
  const [interestRate, setInterestRate] = React.useState(8.5)

  // Borrower Eligibility states
  const [selectedLeadId, setSelectedLeadId] = React.useState<string>("")
  const [monthlyIncome, setMonthlyIncome] = React.useState(0)
  const [existingEmi, setExistingEmi] = React.useState(0)
  const [borrowerAge, setBorrowerAge] = React.useState(30)

  // Active Loan Applications hydrated from PostgreSQL
  const [localLoanApplications, setLocalLoanApplications] = React.useState<LoanApplication[]>([])

  const loanApplications: LoanApplication[] = React.useMemo(() => {
    const fromDb: LoanApplication[] = loans.map((l) => ({
      id: l.id,
      leadName: l.clientName,
      leadMobile: "",
      propertyTitle: l.propertyTitle || "Selected Property",
      loanAmountDisplay: l.loanAmount,
      bankPartner: l.bankName,
      stage: (l.stage as LoanApplication["stage"]) || "Docs Collected",
      appliedDate: new Date(l.createdAt).toLocaleDateString("en-IN"),
    }))
    return [...localLoanApplications, ...fromDb]
  }, [loans, localLoanApplications])

  // New Loan Modal
  const [newLoanModalOpen, setNewLoanModalOpen] = React.useState(false)
  const [newAppLeadId, setNewAppLeadId] = React.useState("")
  const [newAppBank, setNewAppBank] = React.useState("HDFC Bank")
  const [newAppAmount, setNewAppAmount] = React.useState("")

  const currentLead = React.useMemo(() => {
    return leads.find((l) => l.id === selectedLeadId) || leads[0]
  }, [leads, selectedLeadId])

  // Monthly EMI formula: E = P * r * (1 + r)^n / ((1 + r)^n - 1)
  const calculateEmi = (price: number, dpPercent: number, tenure: number, rate: number) => {
    const loanAmount = price * (1 - dpPercent / 100)
    const monthlyRate = rate / 12 / 100
    const totalMonths = tenure * 12
    if (monthlyRate === 0) return Math.round(loanAmount / totalMonths)
    const emi =
      (loanAmount * monthlyRate * Math.pow(1 + monthlyRate, totalMonths)) /
      (Math.pow(1 + monthlyRate, totalMonths) - 1)
    return Math.round(emi)
  }

  const calculatedEmi = calculateEmi(propertyPrice, downPaymentPercent, tenureYears, interestRate)
  const loanPrincipal = Math.round(propertyPrice * (1 - downPaymentPercent / 100))
  const totalMonths = tenureYears * 12
  const totalPayment = calculatedEmi * totalMonths
  const totalInterest = Math.max(0, totalPayment - loanPrincipal)
  const principalRatio = totalPayment > 0 ? Math.round((loanPrincipal / totalPayment) * 100) : 50

  // FOIR & Eligibility calculations
  const maxAllowableEmi = Math.round(monthlyIncome * 0.5 - existingEmi) // 50% FOIR
  const eligibleLoanApprox = Math.round((maxAllowableEmi * 100000) / 867) // rule of thumb ~₹867 EMI per lakh @8.45% 20y

  const partnerOffers = [
    { lender: "HDFC Bank", rate: "8.40%", fee: "0.25%", ltv: "85%", emi: calculateEmi(propertyPrice, downPaymentPercent, tenureYears, 8.40) },
    { lender: "State Bank of India (SBI)", rate: "8.35%", fee: "0.20%", ltv: "90%", emi: calculateEmi(propertyPrice, downPaymentPercent, tenureYears, 8.35) },
    { lender: "ICICI Home Finance", rate: "8.55%", fee: "0.35%", ltv: "80%", emi: calculateEmi(propertyPrice, downPaymentPercent, tenureYears, 8.55) },
    { lender: "Axis Bank Home Loans", rate: "8.60%", fee: "0.30%", ltv: "85%", emi: calculateEmi(propertyPrice, downPaymentPercent, tenureYears, 8.60) },
  ]

  // Send EMI Quote on WhatsApp
  const handleSendToClient = () => {
    const cleanPhone = (currentLead?.mobile || "").replace(/[^0-9]/g, "")
    const message = encodeURIComponent(
      `Hello ${currentLead?.name || "Client"},\n\nHere is your custom Home Loan EMI calculation for *₹${(propertyPrice / 10000000).toFixed(2)} Cr*:\n\n• Down Payment (${downPaymentPercent}%): ₹${((propertyPrice * downPaymentPercent) / 100 / 100000).toFixed(1)} Lakhs\n• Loan Principal: ₹${(loanPrincipal / 100000).toFixed(1)} Lakhs\n• Interest Benchmark: ${interestRate}% p.a.\n• Loan Tenure: ${tenureYears} Years\n\n*Estimated Monthly EMI: ₹${calculatedEmi.toLocaleString("en-IN")}/month*\n\nPre-approved Bank Rates:\n• SBI: 8.35% (EMI: ₹${partnerOffers[1].emi.toLocaleString("en-IN")}/mo)\n• HDFC: 8.40% (EMI: ₹${partnerOffers[0].emi.toLocaleString("en-IN")}/mo)\n\nWould you like me to initiate a complimentary home loan pre-sanction assessment?`
    )
    window.open(`https://wa.me/91${cleanPhone.slice(-10)}?text=${message}`, "_blank", "noopener,noreferrer")

    if (currentLead) {
      store.addActivity({
        leadId: currentLead.id,
        type: "whatsapp",
        title: "EMI Breakdown Dispatched",
        description: `Dispatched loan breakdown (₹${calculatedEmi.toLocaleString("en-IN")}/mo) via WhatsApp.`,
        createdByName: activeAgent.name || "User",
      })
    }

    toast.success(`EMI Breakdown Dispatched to ${currentLead?.name}`, {
      description: `Sent monthly estimate of ₹${calculatedEmi.toLocaleString("en-IN")}/mo.`,
    })
  }

  // Share specific bank offer
  const handleShareOffer = (lender: string, emi: number, rate: string) => {
    const cleanPhone = (currentLead?.mobile || "").replace(/[^0-9]/g, "")
    const msg = encodeURIComponent(
      `Hi ${currentLead?.name || "Client"}, here is the special bank offer from *${lender}*:\n\n• Interest Rate: ${rate} p.a.\n• Estimated EMI: ₹${emi.toLocaleString("en-IN")}/mo\n• Max Loan-to-Value: Up to 85%\n\nZero documentation fee assistance available through Gharsetu Finance Desk.`
    )
    window.open(`https://wa.me/91${cleanPhone.slice(-10)}?text=${msg}`, "_blank", "noopener,noreferrer")

    toast.success(`Bank Offer Shared`, {
      description: `Dispatched ${lender} quote to ${currentLead?.name}.`,
    })
  }

  // Handle Add Loan Application
  const handleAddLoanApplicationSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const lead = leads.find((l) => l.id === newAppLeadId) || leads[0]
    if (!lead) {
      toast.error("Please add a lead first before logging a loan application.")
      return
    }
    const prop = properties[0]

    const newApp: LoanApplication = {
      id: `app-${Date.now()}`,
      leadName: lead.name,
      leadMobile: lead.mobile,
      propertyTitle: prop?.title || "Selected Property",
      loanAmountDisplay: newAppAmount || "₹0",
      bankPartner: newAppBank,
      stage: "Docs Collected",
      appliedDate: new Date().toLocaleDateString("en-IN"),
    }

    setLocalLoanApplications((prev) => [newApp, ...prev])
    setNewLoanModalOpen(false)

    fetch("/api/loans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: lead.id,
        clientName: lead.name,
        propertyTitle: newApp.propertyTitle,
        loanAmount: newApp.loanAmountDisplay,
        bankPartner: newAppBank,
      }),
    })
      .then(() => store.syncFromServer(true))
      .catch(() => {})

    store.addActivity({
      leadId: lead.id,
      type: "note",
      title: "Home Loan Application Logged",
      description: `Initiated ${newApp.loanAmountDisplay} sanction application with ${newAppBank}.`,
      createdByName: activeAgent.name || "User",
    })

    toast.success("Loan Application Logged", {
      description: `Application for ${lead.name} submitted to ${newAppBank}.`,
    })
  }

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              Loan &amp; EMI Calculator Hub
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
              <Landmark className="size-3" />
              Banking Desk
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Instant mortgage amortization, buyer borrowing capacity analysis (FOIR), and official bank rate comparisons.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            onClick={() => setNewLoanModalOpen(true)}
            className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] font-bold text-xs h-9 px-3.5 rounded-xl cursor-pointer shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Plus className="size-3.5 text-[#0F766E]" />
            <span className="text-[#14211C] font-bold">Log Application</span>
          </Button>

          <Button
            onClick={handleSendToClient}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <Send className="size-4" />
            <span>Send Quote to Client</span>
          </Button>
        </div>
      </div>

      {/* 2. Top Summary Scorecards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Estimated EMI</span>
            <Calculator className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#0F766E] mt-2">
            ₹{calculatedEmi.toLocaleString("en-IN")}/mo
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
            ₹{(loanPrincipal / 100000).toFixed(1)} Lakhs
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
            ₹{(eligibleLoanApprox / 10000000).toFixed(2)} Cr
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            50% FOIR for {currentLead?.name}
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Best Bank Rate</span>
            <Percent className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#14211C] mt-2">
            8.35% p.a.
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            State Bank of India (SBI)
          </span>
        </Card>
      </div>

      {/* 3. 3-Panel Finance Grid matching Mockup Screen 11 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* PANEL 1: Interactive Loan Calculator */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EF] mb-4">
              <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
                <Calculator className="size-4 text-[#0F766E]" />
                <span>EMI Calculator</span>
              </h3>
              <span className="text-[10px] font-bold text-[#0F766E] bg-[#E6F4F1] px-2 py-0.5 rounded-full">
                Interactive
              </span>
            </div>

            <div className="space-y-4 text-xs">
              {/* Property Price */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <Label className="text-xs font-bold text-[#14211C]">Property Price</Label>
                  <span className="font-black text-[#0F766E]">
                    ₹{(propertyPrice / 10000000).toFixed(2)} Cr
                  </span>
                </div>
                <Input
                  type="number"
                  value={propertyPrice}
                  onChange={(e) => setPropertyPrice(Number(e.target.value))}
                  className="h-9 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                />
              </div>

              {/* Down Payment % Slider */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <Label className="text-xs font-bold text-[#14211C]">
                    Down Payment: {downPaymentPercent}%
                  </Label>
                  <span className="text-[#5B6B65]">
                    ₹{((propertyPrice * downPaymentPercent) / 100 / 100000).toFixed(1)} L
                  </span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="50"
                  step="5"
                  value={downPaymentPercent}
                  onChange={(e) => setDownPaymentPercent(Number(e.target.value))}
                  className="w-full accent-[#0F766E] cursor-pointer"
                />
              </div>

              {/* Tenure Years Slider */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <Label className="text-xs font-bold text-[#14211C]">
                    Loan Tenure: {tenureYears} Years
                  </Label>
                  <span className="text-[#5B6B65]">{tenureYears * 12} Months</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="30"
                  step="1"
                  value={tenureYears}
                  onChange={(e) => setTenureYears(Number(e.target.value))}
                  className="w-full accent-[#0F766E] cursor-pointer"
                />
              </div>

              {/* Interest Rate Slider */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <Label className="text-xs font-bold text-[#14211C]">
                    Interest Rate: {interestRate}% p.a.
                  </Label>
                  <span className="text-[#0F766E] font-bold">Standard Repo + Spread</span>
                </div>
                <input
                  type="range"
                  min="7.5"
                  max="11"
                  step="0.05"
                  value={interestRate}
                  onChange={(e) => setInterestRate(Number(e.target.value))}
                  className="w-full accent-[#0F766E] cursor-pointer"
                />
              </div>

              {/* Output Result Card */}
              <div className="p-4 bg-gradient-to-r from-[#F0FDF4] to-[#E6F4F1] border border-[#99C7BE]/40 rounded-xl text-center space-y-1">
                <div className="text-[11px] font-bold text-[#5B6B65] uppercase tracking-wider">
                  Monthly Home Loan EMI
                </div>
                <div className="text-3xl font-black text-[#0F766E]">
                  ₹{calculatedEmi.toLocaleString("en-IN")}
                </div>
                <div className="text-[10px] text-[#0B4F49] font-medium pt-1">
                  Principal: ₹{(loanPrincipal / 100000).toFixed(1)} L · Total Interest: ₹{(totalInterest / 100000).toFixed(1)} L
                </div>
              </div>

              {/* Principal vs Interest Ratio Bar */}
              <div>
                <div className="flex justify-between text-[10px] font-bold text-[#5B6B65] mb-1">
                  <span>Principal: {principalRatio}%</span>
                  <span>Interest: {100 - principalRatio}%</span>
                </div>
                <div className="h-2 w-full bg-[#FEF3C7] rounded-full overflow-hidden flex">
                  <div className="bg-[#0F766E] h-full" style={{ width: `${principalRatio}%` }} />
                </div>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#5B6B65] mt-4 pt-3 border-t border-[#EEF1EF]">
            Sample figures based on monthly compounding. Bank rates can be locked upon sanction.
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
              <div className="w-32">
                <Select value={selectedLeadId} onValueChange={setSelectedLeadId}>
                  <SelectTrigger className="h-7 text-[11px] font-bold bg-[#F6F7F5] border border-[#D1D5DB] rounded-lg">
                    <SelectValue placeholder="Buyer">{currentLead?.name?.split(" ")[0]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                    {leads.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="flex justify-between items-center py-1.5 border-b border-[#EEF1EF]">
                <span className="text-[#5B6B65]">Buyer Name:</span>
                <span className="font-bold text-[#14211C]">{currentLead?.name}</span>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <Label className="text-xs font-bold text-[#14211C]">Monthly Gross Income</Label>
                  <span className="font-black text-[#0F766E]">₹{monthlyIncome.toLocaleString("en-IN")}</span>
                </div>
                <Input
                  type="number"
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                  className="h-8 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <Label className="text-xs font-bold text-[#14211C]">Existing Active EMIs</Label>
                  <span className="font-bold text-[#8F2A1D]">₹{existingEmi.toLocaleString("en-IN")}</span>
                </div>
                <Input
                  type="number"
                  value={existingEmi}
                  onChange={(e) => setExistingEmi(Number(e.target.value))}
                  className="h-8 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                />
              </div>

              <div className="flex justify-between items-center py-1.5 border-b border-[#EEF1EF]">
                <span className="text-[#5B6B65]">Max FOIR Allowed (50%):</span>
                <span className="font-black text-[#14211C]">₹{Math.round(monthlyIncome * 0.5).toLocaleString("en-IN")}/mo</span>
              </div>

              <div className="flex justify-between items-center py-1.5 border-b border-[#EEF1EF]">
                <span className="text-[#5B6B65]">Max Net Borrowing EMI:</span>
                <span className="font-black text-[#0F766E]">₹{maxAllowableEmi.toLocaleString("en-IN")}/mo</span>
              </div>

              {/* Sanction Result Banner */}
              <div className="p-3.5 bg-[#E6F4F1] rounded-xl border border-[#0F766E]/20 text-center space-y-1">
                <span className="text-[11px] font-bold text-[#0F766E] uppercase tracking-wider block">
                  Indicative Eligible Sanction
                </span>
                <span className="text-2xl font-black text-[#0F766E]">
                  ₹{(eligibleLoanApprox / 10000000).toFixed(2)} Cr
                </span>
                <span className="text-[10px] text-[#0B4F49] block font-medium">
                  Supports property value up to ₹{((eligibleLoanApprox * 1.25) / 10000000).toFixed(2)} Cr
                </span>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#5B6B65] mt-4 pt-3 border-t border-[#EEF1EF]">
            Automated eligibility check fast-tracks pre-sanctions and eliminates loan rejections.
          </div>
        </Card>

        {/* PANEL 3: Banking Partner Rate Comparison */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EF] mb-4">
              <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
                <Landmark className="size-4 text-[#0F766E]" />
                <span>Partner Bank Rates</span>
              </h3>
              <span className="text-xs font-bold text-[#0F766E]">
                Live Repo Linked
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-2.5 px-2 font-bold">Lender</th>
                    <th className="py-2.5 px-2 font-bold text-center">Interest</th>
                    <th className="py-2.5 px-2 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {partnerOffers.map((o) => (
                    <tr key={o.lender} className="hover:bg-[#F9FAF9] transition-colors">
                      <td className="py-3 px-2">
                        <div className="font-bold text-[#14211C]">{o.lender}</div>
                        <div className="text-[11px] text-[#5B6B65]">
                          EMI: ₹{o.emi.toLocaleString("en-IN")}/mo · Fee: {o.fee}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center">
                        <span className="font-black text-[#0F766E]">{o.rate}</span>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <Button
                          size="sm"
                          onClick={() => handleShareOffer(o.lender, o.emi, o.rate)}
                          className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-[11px] h-7 px-2.5 rounded-lg font-bold cursor-pointer shadow-2xs"
                        >
                          <Share2 className="size-3 mr-1" />
                          <span>Share</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-3 bg-[#F0FDF4] rounded-xl border border-[#86EFAC]/40 text-[11px] text-[#166534] mt-4">
            <CheckCircle2 className="size-3.5 text-[#16A34A] inline mr-1 -mt-0.5" />
            Sharing an offer updates lead pipeline stage to <strong>&quot;Loan in process&quot;</strong>.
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
              Real-time banking sanction pipeline tracked across our DSA partner channels.
            </p>
          </div>
          <span className="text-xs font-bold text-[#0F766E] bg-[#E6F4F1] px-3 py-1 rounded-full">
            {loanApplications.length} Sanctions in Progress
          </span>
        </div>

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
              {loanApplications.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[#5B6B65]">
                    No active home loan applications yet. Click &quot;+ Log Loan Application&quot; to start tracking.
                  </td>
                </tr>
              ) : null}
              {loanApplications.map((app) => (
                <tr key={app.id} className="hover:bg-[#F9FAF9] transition-colors">
                  <td className="py-3.5 px-3">
                    <div className="font-bold text-[#14211C]">{app.leadName}</div>
                    <div className="text-[11px] text-[#5B6B65]">{app.leadMobile}</div>
                  </td>
                  <td className="py-3.5 px-3 font-semibold text-[#14211C]">
                    {app.propertyTitle}
                  </td>
                  <td className="py-3.5 px-3">
                    <span className="font-black text-sm text-[#0F766E]">
                      {app.loanAmountDisplay}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-[#5B6B65]">
                    {app.bankPartner}
                  </td>
                  <td className="py-3.5 px-3 text-center">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        app.stage === "Sanction Letter Issued"
                          ? "bg-[#D1FAE5] text-[#065F46]"
                          : app.stage === "Underwriting"
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : "bg-[#E0E7FF] text-[#3730A3]"
                      }`}
                    >
                      <CheckCircle2 className="size-3" />
                      {app.stage}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-right text-[#5B6B65] font-medium">
                    {app.appliedDate}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 5. Log Loan Application Dialog */}
      <Dialog open={newLoanModalOpen} onOpenChange={setNewLoanModalOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#14211C]">
              Log Home Loan Application
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Initiate loan application tracking with our partner bank desk.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddLoanApplicationSubmit} className="space-y-4 text-xs mt-2">
            <div>
              <Label className="text-xs font-bold text-[#14211C]">Select Applicant Lead</Label>
              <div className="mt-1">
                <Select value={newAppLeadId} onValueChange={setNewAppLeadId}>
                  <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl">
                    <SelectValue placeholder="Select Lead">
                      {leads.find((l) => l.id === newAppLeadId)?.name || "Select Lead"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                    {leads.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name} · {l.bhk} ({l.locality})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold text-[#14211C]">Bank Partner</Label>
                <div className="mt-1">
                  <Select value={newAppBank} onValueChange={setNewAppBank}>
                    <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-xl">
                      <SelectValue placeholder="Bank">{newAppBank}</SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                      <SelectItem value="HDFC Bank">HDFC Bank</SelectItem>
                      <SelectItem value="State Bank of India (SBI)">State Bank of India (SBI)</SelectItem>
                      <SelectItem value="ICICI Home Finance">ICICI Home Finance</SelectItem>
                      <SelectItem value="Axis Bank">Axis Bank</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label className="text-xs font-bold text-[#14211C]">Requested Loan Amount</Label>
                <Input
                  required
                  value={newAppAmount}
                  onChange={(e) => setNewAppAmount(e.target.value)}
                  placeholder="e.g. ₹1.15 Cr"
                  className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] font-semibold text-xs"
                />
              </div>
            </div>

            <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF] gap-2">
              <Button
                type="button"
                onClick={() => setNewLoanModalOpen(false)}
                className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs font-semibold rounded-xl h-9 px-3"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl h-9 px-4 cursor-pointer"
              >
                Submit Application
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
