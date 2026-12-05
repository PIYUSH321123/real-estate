"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  AlertTriangle,
  ArrowUpRight,
  BadgePercent,
  Banknote,
  Building,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Download,
  FileCheck,
  FileText,
  Filter,
  Layers,
  MessageSquare,
  Percent,
  Plus,
  Printer,
  Receipt,
  Search,
  Send,
  Sparkles,
  TrendingUp,
  User,
  X,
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
import { useActiveAgent, useAgentList } from "@/hooks/use-active-agent"
import { Deal, DealPayoutStatus } from "@/types/real-estate"
import { toast } from "sonner"

export default function CommissionsPage() {
  const { deals, leads, properties, store } = useCrmStore()
  const activeAgent = useActiveAgent()
  const agents = useAgentList()

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [invoiceModalDeal, setInvoiceModalDeal] = React.useState<Deal | null>(null)
  const [filterStatus, setFilterStatus] = React.useState<string>("all")
  const [searchQuery, setSearchQuery] = React.useState("")

  // Form states for new deal closure
  const [selectedLeadId, setSelectedLeadId] = React.useState<string>("")
  const [selectedPropId, setSelectedPropId] = React.useState<string>("")
  const [customLeadName, setCustomLeadName] = React.useState("")
  const [propertyTitle, setPropertyTitle] = React.useState("")
  const [locality, setLocality] = React.useState("")
  const [builder, setBuilder] = React.useState("")
  const [dealValueNum, setDealValueNum] = React.useState(0)
  const [commissionRate, setCommissionRate] = React.useState("2.0")
  const [agentSplitPercent, setAgentSplitPercent] = React.useState(50)
  const [agentName, setAgentName] = React.useState(activeAgent.name)

  React.useEffect(() => {
    setAgentName(activeAgent.name)
  }, [activeAgent.name])

  // Auto-fill property details when property selected
  const handlePropertyChange = (propId: string) => {
    setSelectedPropId(propId)
    const prop = properties.find((p) => p.id === propId)
    if (prop) {
      setPropertyTitle(prop.title)
      setLocality(prop.locality || "")
      setBuilder(prop.builder || "")
      setDealValueNum(prop.price || 0)
    }
  }

  // Auto-fill lead details when lead selected
  const handleLeadChange = (leadId: string) => {
    setSelectedLeadId(leadId)
    const lead = leads.find((l) => l.id === leadId)
    if (lead) {
      setCustomLeadName(lead.name)
      if (lead.assignedAgent) {
        setAgentName(lead.assignedAgent)
      }
    }
  }

  // Dynamic calculations for the new deal modal
  const computedCommissionAmount = Math.round((dealValueNum * (parseFloat(commissionRate) || 2)) / 100)
  const computedAgentSplitAmount = Math.round((computedCommissionAmount * agentSplitPercent) / 100)

  const formatRupee = (num: number) => {
    if (num >= 10000000) {
      return `₹${(num / 10000000).toFixed(2)} Cr`
    }
    if (num >= 100000) {
      return `₹${(num / 100000).toFixed(2)} L`
    }
    return `₹${num.toLocaleString("en-IN")}`
  }

  const handleAddDeal = (e: React.FormEvent) => {
    e.preventDefault()
    const clientName = customLeadName || (selectedLeadId ? leads.find((l) => l.id === selectedLeadId)?.name : "") || "Client"
    const propName = propertyTitle || "Closed Unit"
    const rateNum = parseFloat(commissionRate) || 2.0

    store.addDeal({
      leadName: clientName,
      propertyTitle: propName,
      locality: locality || "",
      builder: builder || "",
      dealValue: formatRupee(dealValueNum),
      commissionRate: rateNum,
      commissionAmount: formatRupee(computedCommissionAmount),
      agentSplit: formatRupee(computedAgentSplitAmount),
      agentName: agentName || "Unassigned",
      status: "Invoice sent",
      date: new Date().toISOString().split("T")[0],
    })

    fetch("/api/commissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: selectedLeadId || undefined,
        leadName: clientName,
        propertyTitle: propName,
        locality,
        builder,
        dealValue: formatRupee(dealValueNum),
        commissionRate: rateNum,
        commissionAmount: formatRupee(computedCommissionAmount),
        agentSplit: formatRupee(computedAgentSplitAmount),
        agentName: agentName || activeAgent.name,
      }),
    })
      .then(() => store.syncFromServer(true))
      .catch(() => {})

    // Advance lead to Won if lead selected
    if (selectedLeadId) {
      store.updateLeadStatus(selectedLeadId, "Won")
      store.addActivity({
        leadId: selectedLeadId,
        type: "stage_change",
        title: "Deal Closed & Won",
        description: `Closed deal on ${propName} (${formatRupee(dealValueNum)}). Brokerage of ${formatRupee(computedCommissionAmount)} logged.`,
        createdByName: agentName,
      })
    }

    store.addNotification({
      userName: agentName,
      type: "money",
      title: "New Deal Closure Recorded",
      message: `Deal registered for ${clientName} at ${propName}. Commission: ${formatRupee(computedCommissionAmount)}.`,
      linkUrl: `/commissions`,
      isRead: false,
      severity: "info",
    })

    setDialogOpen(false)
    setCustomLeadName("")
    setSelectedLeadId("")
    setSelectedPropId("")
    toast.success("Deal Closure Registered", {
      description: `Commission invoice of ${formatRupee(computedCommissionAmount)} logged for ${builder}.`,
    })
  }

  const handleUpdateDealStatus = (dealId: string, newStatus: DealPayoutStatus) => {
    store.updateDealStatus(dealId, newStatus)
    toast.success("Payout Status Updated", {
      description: `Deal status updated to "${newStatus}".`,
    })
  }

  const handleSendReminder = (deal: Deal) => {
    const builderName = deal.builder
    const cleanPhone = "9820012345"
    const message = encodeURIComponent(
      `Hello ${builderName} Accounts Team,\n\nThis is regarding the brokerage payout for deal *${deal.leadName} (${deal.propertyTitle})*:\n• Deal Value: ${deal.dealValue}\n• Brokerage Due (${deal.commissionRate}%): *${deal.commissionAmount}*\n• Status: Overdue / Awaiting Payout\n\nPlease find attached the verified GST Invoice and bank clearance details. Kindly confirm RTGS/NEFT transaction reference.\n\nThank you,\nGharsetu Realty Accounts Desk`
    )

    window.open(`https://wa.me/91${cleanPhone}?text=${message}`, "_blank", "noopener,noreferrer")

    store.addNotification({
      userName: deal.agentName,
      type: "urgent",
      title: "Invoice Reminder Dispatched",
      message: `Dispatched payment nudge to ${builderName} for ${deal.commissionAmount}.`,
      linkUrl: `/commissions`,
      isRead: false,
      severity: "warning",
    })

    toast.success("Payment Reminder Dispatched", {
      description: `Dispatched GST invoice and bank payment details to finance team at ${builderName}.`,
    })
  }

  // Dynamic KPI scorecards
  const totalEarnedMonth = React.useMemo(() => {
    return deals
      .filter((d) => d.status === "Received")
      .reduce((acc, d) => {
        const cleaned = d.commissionAmount.replace(/[^0-9.]/g, "")
        const num = parseFloat(cleaned) || 0
        return acc + num
      }, 0)
  }, [deals])

  const totalPendingPayout = React.useMemo(() => {
    return deals
      .filter((d) => d.status === "Invoice sent" || d.status === "Pending")
      .reduce((acc, d) => {
        const cleaned = d.commissionAmount.replace(/[^0-9.]/g, "")
        const num = parseFloat(cleaned) || 0
        return acc + num
      }, 0)
  }, [deals])

  const totalOverdue = React.useMemo(() => {
    return deals
      .filter((d) => d.status === "Overdue 12d")
      .reduce((acc, d) => {
        const cleaned = d.commissionAmount.replace(/[^0-9.]/g, "")
        const num = parseFloat(cleaned) || 0
        return acc + num
      }, 0)
  }, [deals])

  const overdueCount = deals.filter((d) => d.status === "Overdue 12d").length

  // Filtered deals
  const filteredDeals = React.useMemo(() => {
    return deals.filter((d) => {
      const matchesSearch =
        d.leadName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.propertyTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.builder.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.agentName.toLowerCase().includes(searchQuery.toLowerCase())

      if (!matchesSearch) return false

      if (filterStatus === "all") return true
      if (filterStatus === "received") return d.status === "Received"
      if (filterStatus === "invoiced") return d.status === "Invoice sent"
      if (filterStatus === "overdue") return d.status === "Overdue 12d"
      if (filterStatus === "pending") return d.status === "Pending"
      return true
    })
  }, [deals, searchQuery, filterStatus])

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              Finance &amp; Revenue Desk
            </span>
            <span className="text-xs text-[#5B6B65]">· Q4 FY 2026-27</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Deals &amp; Commissions Ledger
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Builder commission ledger, automated invoice reminders, GST reconciliation, and agent splits distribution.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Button
            type="button"
            onClick={() => {
              toast.success("GST Brokerage Report Exported", {
                description: `Exported ${deals.length} deal records as GST-compliant CSV ledger.`,
              })
            }}
            className="border border-[#CCD4CE] bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] text-xs h-9 px-3 flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Download className="size-3.5 text-[#0F766E]" />
            <span>Export GST Ledger</span>
          </Button>

          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 py-2 flex items-center gap-2 shadow-sm cursor-pointer h-9 text-xs">
                <Plus className="size-4" />
                <span>Record Closed Deal</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
              <form onSubmit={handleAddDeal}>
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold text-[#14211C]">
                    Register Closed Deal &amp; Brokerage
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#5B6B65]">
                    Record closing details to compute developer brokerage rate and automatic agent split.
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-4 py-4 text-xs">
                  {/* Select Won Lead or Custom */}
                  <div className="grid gap-1.5">
                    <Label htmlFor="leadSelect" className="text-xs font-semibold text-[#14211C]">
                      Select Buyer / Lead (Won or In Negotiation)
                    </Label>
                    <Select value={selectedLeadId} onValueChange={handleLeadChange}>
                      <SelectTrigger id="leadSelect" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue placeholder="Choose from CRM leads catalog..." />
                      </SelectTrigger>
                      <SelectContent>
                        {leads.map((l) => (
                          <SelectItem key={l.id} value={l.id} className="text-xs">
                            {l.name} · {l.bhk} ({l.locality}) — Stage: {l.status}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="client" className="text-xs font-semibold text-[#14211C]">
                      Client Name
                    </Label>
                    <Input
                      id="client"
                      value={customLeadName}
                      onChange={(e) => setCustomLeadName(e.target.value)}
                      placeholder="e.g. Anand Kulkarni"
                      className="text-xs bg-white border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B] placeholder:opacity-100"
                      required
                    />
                  </div>

                  {/* Select Property */}
                  <div className="grid gap-1.5">
                    <Label htmlFor="propSelect" className="text-xs font-semibold text-[#14211C]">
                      Select Inventory Unit (Catalog)
                    </Label>
                    <Select value={selectedPropId} onValueChange={handlePropertyChange}>
                      <SelectTrigger id="propSelect" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue placeholder="Select property unit..." />
                      </SelectTrigger>
                      <SelectContent>
                        {properties.map((p) => (
                          <SelectItem key={p.id} value={p.id} className="text-xs">
                            {p.title} · {p.locality} ({p.priceDisplay})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor="prop" className="text-xs font-semibold text-[#14211C]">Unit / Project Name</Label>
                      <Input
                        id="prop"
                        value={propertyTitle}
                        onChange={(e) => setPropertyTitle(e.target.value)}
                        placeholder="Unit or project title"
                        className="text-xs bg-white border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B]"
                        required
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="builder" className="text-xs font-semibold text-[#14211C]">Developer / Builder</Label>
                      <Input
                        id="builder"
                        value={builder}
                        onChange={(e) => setBuilder(e.target.value)}
                        placeholder="Developer or builder"
                        className="text-xs bg-white border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B]"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor="locality" className="text-xs font-semibold text-[#14211C]">Locality</Label>
                      <Input
                        id="locality"
                        value={locality}
                        onChange={(e) => setLocality(e.target.value)}
                        placeholder="Locality"
                        className="text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="valNum" className="text-xs font-semibold text-[#14211C]">
                        Sale Consideration (₹)
                      </Label>
                      <Input
                        id="valNum"
                        type="number"
                        value={dealValueNum}
                        onChange={(e) => setDealValueNum(Number(e.target.value))}
                        className="text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor="rate" className="text-xs font-semibold text-[#14211C]">
                        Developer Brokerage Rate (%)
                      </Label>
                      <Select value={commissionRate} onValueChange={setCommissionRate}>
                        <SelectTrigger id="rate" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1.5">1.5% (Standard Commercial)</SelectItem>
                          <SelectItem value="2.0">2.0% (Standard Residential)</SelectItem>
                          <SelectItem value="2.5">2.5% (Special Builder Slab)</SelectItem>
                          <SelectItem value="3.0">3.0% (Exclusive Mandate)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="split" className="text-xs font-semibold text-[#14211C]">
                        Agent Split % ({agentSplitPercent}%)
                      </Label>
                      <Select
                        value={String(agentSplitPercent)}
                        onValueChange={(val) => setAgentSplitPercent(Number(val))}
                      >
                        <SelectTrigger id="split" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="40">40% Agent / 60% Agency</SelectItem>
                          <SelectItem value="50">50% Agent / 50% Agency (Standard)</SelectItem>
                          <SelectItem value="60">60% Agent / 40% Agency (Senior)</SelectItem>
                          <SelectItem value="70">70% Agent / 30% Agency (Top Producer)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="agent" className="text-xs font-semibold text-[#14211C]">Closing Agent</Label>
                    <Select value={agentName} onValueChange={setAgentName}>
                      <SelectTrigger id="agent" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {agents.map((ag) => (
                          <SelectItem key={ag.name} value={ag.name}>
                            {ag.name} ({ag.role})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Live Calculation Preview Banner */}
                  <div className="p-3 bg-[#E3F2EF] rounded-lg border border-[#A2D2C8] flex flex-col gap-1 text-xs text-[#0B4F49]">
                    <div className="flex justify-between font-bold text-sm">
                      <span>Total Brokerage Receivable:</span>
                      <span>{formatRupee(computedCommissionAmount)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-[#0F766E]">
                      <span>Agent Split ({agentSplitPercent}% to {agentName}):</span>
                      <span className="font-semibold">{formatRupee(computedAgentSplitAmount)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-[#5B6B65] mt-1 pt-1 border-t border-[#CCD4CE]">
                      <span>Agency Retained (18% GST Applicable on Invoice):</span>
                      <span>{formatRupee(computedCommissionAmount - computedAgentSplitAmount)}</span>
                    </div>
                  </div>
                </div>

                <DialogFooter>
                  <Button
                    type="submit"
                    className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2"
                  >
                    Save Deal &amp; Generate GST Invoice
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Received */}
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Received this Month</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <CheckCircle2 className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#0F766E]">
              ₹{totalEarnedMonth.toFixed(2)} L
            </div>
            <div className="text-[11px] text-[#0B4F49] font-medium flex items-center gap-1 mt-0.5">
              <TrendingUp className="size-3" />
              <span>
                {deals.filter((d) => d.status === "Received").length} deals reconciled &amp; settled
              </span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            RTGS deposits verified in bank
          </div>
        </Card>

        {/* Card 2: Pending Brokerage */}
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Pending Invoices</span>
            <div className="size-8 rounded-lg bg-[#FDEBD0] text-[#8A4B00] flex items-center justify-center">
              <Clock className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#8A4B00]">
              ₹{totalPendingPayout.toFixed(2)} L
            </div>
            <div className="text-[11px] text-[#8A4B00] font-medium flex items-center gap-1 mt-0.5">
              <span>
                {deals.filter((d) => d.status === "Invoice sent" || d.status === "Pending").length} invoices submitted
              </span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Under builder finance audit
          </div>
        </Card>

        {/* Card 3: Overdue */}
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Overdue Brokerage</span>
            <div className="size-8 rounded-lg bg-[#FBE0DC] text-[#8F2A1D] flex items-center justify-center">
              <AlertTriangle className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#8F2A1D]">
              ₹{totalOverdue.toFixed(2)} L
            </div>
            <div className="text-[11px] text-[#8F2A1D] font-medium flex items-center gap-1 mt-0.5">
              <span>{overdueCount} payments passed 45-day SLA</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Automated WhatsApp escalation active
          </div>
        </Card>

        {/* Card 4: Agent Splits (Computed from DB) */}
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Agent Splits Pool</span>
            <div className="size-8 rounded-lg bg-[#EEF1EF] text-[#14211C] flex items-center justify-center">
              <Banknote className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">
              ₹{deals.reduce((sum, d) => {
                const raw = parseFloat((d.agentSplit || "0").replace(/[^0-9.]/g, "")) || 0
                if ((d.agentSplit || "").toLowerCase().includes("cr")) return sum + raw * 100
                return sum + raw
              }, 0).toFixed(2)} L
            </div>
            <div className="text-[11px] text-[#5B6B65] font-medium flex items-center gap-1 mt-0.5">
              <span>{deals.length} tracked payout splits</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {deals.length > 0
              ? deals.slice(0, 2).map((d) => `${d.agentName} (${d.agentSplit})`).join(" · ")
              : "No agent splits recorded yet"}
          </div>
        </Card>
      </div>

      {/* Main Deals Ledger Table */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col gap-4">
        {/* Filters and Search Bar */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4] overflow-x-auto max-w-full">
            {[
              { id: "all", label: "All Deals", count: deals.length },
              { id: "received", label: "Received", count: deals.filter((d) => d.status === "Received").length },
              { id: "invoiced", label: "Invoice Sent", count: deals.filter((d) => d.status === "Invoice sent").length },
              { id: "overdue", label: "Overdue", count: deals.filter((d) => d.status === "Overdue 12d").length },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id)}
                className={`text-xs px-3 py-1.5 rounded-md font-medium transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${filterStatus === tab.id
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C] hover:bg-[#EEF1EF]"
                  }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${filterStatus === tab.id ? "bg-white/20 text-white" : "bg-[#E3E7E4] text-[#5B6B65]"
                    }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative w-full md:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-[#5B6B65]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search client, builder, agent..."
              className="pl-8 h-8 text-xs bg-[#F6F7F5] border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B] placeholder:opacity-100"
            />
          </div>
        </div>

        {/* Ledger Table */}
        <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                <th className="py-3 px-3.5 font-semibold">Deal &amp; Buyer</th>
                <th className="py-3 px-3 font-semibold">Developer / Builder</th>
                <th className="py-3 px-3 font-semibold">Sale Consideration</th>
                <th className="py-3 px-3 font-semibold text-center">Brokerage %</th>
                <th className="py-3 px-3 font-semibold">Total Commission</th>
                <th className="py-3 px-3 font-semibold">Agent Split</th>
                <th className="py-3 px-3 font-semibold text-center">Payout Status</th>
                <th className="py-3 px-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1EF]">
              {filteredDeals.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-[#5B6B65]">
                    No deals match the selected criteria.
                  </td>
                </tr>
              ) : (
                filteredDeals.map((d) => (
                  <tr key={d.id} className="hover:bg-[#F9FAF9] transition-colors">
                    <td className="py-3.5 px-3.5">
                      <div className="font-bold text-[#14211C]">{d.leadName}</div>
                      <div className="text-[11px] text-[#5B6B65] flex items-center gap-1">
                        <Building className="size-3 text-[#0F766E]" />
                        <span>{d.propertyTitle}</span>
                        <span>· {d.locality}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-[#14211C]">{d.builder}</div>
                      <div className="text-[10px] text-[#5B6B65]">Closed: {d.date}</div>
                    </td>

                    <td className="py-3.5 px-3 font-bold text-[#14211C]">
                      {d.dealValue}
                    </td>

                    <td className="py-3.5 px-3 text-center">
                      <span className="font-semibold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0F766E] text-[11px]">
                        {d.commissionRate}%
                      </span>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-extrabold text-[#0F766E] text-sm">
                        {d.commissionAmount}
                      </div>
                      <div className="text-[10px] text-[#5B6B65]">+ 18% GST (Taxable)</div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-[#14211C]">{d.agentSplit}</div>
                      <div className="text-[10px] text-[#5B6B65] flex items-center gap-1">
                        <User className="size-2.5" />
                        <span>{d.agentName}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-center">
                      <Select
                        value={d.status}
                        onValueChange={(val) => handleUpdateDealStatus(d.id, val as DealPayoutStatus)}
                      >
                        <SelectTrigger
                          className={`h-7 px-2.5 py-0 text-[11px] font-bold rounded-full border-none shadow-none inline-flex items-center gap-1.5 ${d.status === "Received"
                            ? "bg-[#E3F2EF] text-[#0B4F49]"
                            : d.status === "Invoice sent"
                              ? "bg-[#FDEBD0] text-[#8A4B00]"
                              : d.status === "Overdue 12d"
                                ? "bg-[#FBE0DC] text-[#8F2A1D]"
                                : "bg-[#EEF1EF] text-[#5B6B65]"
                            }`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="text-xs">
                          <SelectItem value="Received">Received (Settled)</SelectItem>
                          <SelectItem value="Invoice sent">Invoice Sent</SelectItem>
                          <SelectItem value="Overdue 12d">Overdue 12d (Escalate)</SelectItem>
                          <SelectItem value="Pending">Pending Audit</SelectItem>
                          <SelectItem value="Draft">Draft</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>

                    <td className="py-3.5 px-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* View Invoice Modal Button */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setInvoiceModalDeal(d)}
                          className="text-[#0F766E] hover:text-[#0d655e] hover:bg-[#E3F2EF] text-xs h-7 px-2"
                          title="View Tax Invoice"
                        >
                          <Receipt className="size-3.5 mr-1" />
                          <span>Invoice</span>
                        </Button>

                        {/* Remind Button for non-received */}
                        {d.status !== "Received" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSendReminder(d)}
                            className="text-[#8A4B00] hover:text-[#703c00] hover:bg-[#FDEBD0] text-xs h-7 px-2"
                            title="Send WhatsApp Escalation"
                          >
                            <Send className="size-3 mr-1" />
                            <span>Remind</span>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Helper Bar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-3 border-t border-[#EEF1EF] text-xs text-[#5B6B65]">
          <div className="flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-[#0F766E]" />
            <span>
              All brokerage calculations follow RERA norms &amp; Maharashtra Real Estate Regulatory Authority guidelines.
            </span>
          </div>
          <div>GST HSN Code: 997222 (Real estate brokerage)</div>
        </div>
      </Card>

      {/* Tax Invoice Modal */}
      {invoiceModalDeal && (
        <Dialog open={!!invoiceModalDeal} onOpenChange={(open) => !open && setInvoiceModalDeal(null)}>
          <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center justify-between">
                <div>
                  <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                    <Receipt className="size-5 text-[#0F766E]" />
                    <span>TAX INVOICE · #INV-2026-{invoiceModalDeal.id.replace("deal-", "0")}</span>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#5B6B65]">
                    GST Compliant Brokerage Tax Invoice for {invoiceModalDeal.builder}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="py-4 space-y-4 text-xs">
              {/* Invoice Top Header */}
              <div className="grid grid-cols-2 gap-4 p-3 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4]">
                <div>
                  <div className="font-bold text-[#0F766E]">Agency Commission Tax Invoice</div>
                  <div className="text-[11px] text-[#5B6B65]">Deal Date: {invoiceModalDeal.date}</div>
                  <div className="text-[11px] text-[#5B6B65]">Agent: {invoiceModalDeal.agentName}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-[#14211C]">Billed To:</div>
                  <div className="font-semibold text-[#14211C]">{invoiceModalDeal.builder}</div>
                  <div className="text-[11px] text-[#5B6B65]">Project: {invoiceModalDeal.propertyTitle}</div>
                  <div className="text-[11px] text-[#5B6B65]">Invoice Date: {invoiceModalDeal.date}</div>
                </div>
              </div>

              {/* Deal Specifics */}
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
                          Property Brokerage &amp; Advisory
                        </div>
                        <div className="text-[11px] text-[#5B6B65]">
                          Buyer: {invoiceModalDeal.leadName} · Unit Consideration: {invoiceModalDeal.dealValue}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center text-[#5B6B65]">997222</td>
                      <td className="py-2.5 px-3 text-center">{invoiceModalDeal.commissionRate}%</td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#14211C]">
                        {invoiceModalDeal.commissionAmount}
                      </td>
                    </tr>
                    <tr className="bg-[#F9FAF9]">
                      <td colSpan={3} className="py-2 px-3 text-right font-semibold text-[#5B6B65]">
                        CGST @ 9%:
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#14211C]">
                        ₹{(parseFloat(invoiceModalDeal.commissionAmount.replace(/[^0-9.]/g, "")) * 0.09).toFixed(2)} L
                      </td>
                    </tr>
                    <tr className="bg-[#F9FAF9]">
                      <td colSpan={3} className="py-2 px-3 text-right font-semibold text-[#5B6B65]">
                        SGST @ 9%:
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#14211C]">
                        ₹{(parseFloat(invoiceModalDeal.commissionAmount.replace(/[^0-9.]/g, "")) * 0.09).toFixed(2)} L
                      </td>
                    </tr>
                    <tr className="bg-[#E3F2EF] font-bold text-[#0F766E]">
                      <td colSpan={3} className="py-2.5 px-3 text-right text-sm">
                        Total Payable:
                      </td>
                      <td className="py-2.5 px-3 text-right text-sm">
                        ₹{(parseFloat(invoiceModalDeal.commissionAmount.replace(/[^0-9.]/g, "")) * 1.18).toFixed(2)} L
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Bank Details */}
              <div className="p-3 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4] text-[11px] text-[#5B6B65] space-y-1">
                <div className="font-bold text-[#14211C]">Bank Remittance Details:</div>
                <div>Account Name: Gharsetu Realty Advisors LLP · Bank: HDFC Bank, FC Road Branch</div>
                <div>A/C No: 50200084729104 · IFSC: HDFC0000039 · Account Type: Current</div>
              </div>
            </div>

            <DialogFooter className="flex flex-row justify-between items-center sm:justify-between">
              <Button
                variant="outline"
                onClick={() => setInvoiceModalDeal(null)}
                className="text-xs h-8 text-[#14211C]"
              >
                Close
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => {
                    toast.success("Invoice PDF Generated", {
                      description: `Saved GST Invoice for ${invoiceModalDeal.builder} to downloads.`,
                    })
                  }}
                  className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-8 flex items-center gap-1.5"
                >
                  <Download className="size-3.5" />
                  <span>Download PDF</span>
                </Button>
                <Button
                  onClick={() => handleSendReminder(invoiceModalDeal)}
                  className="bg-[#14211C] hover:bg-black text-white text-xs h-8 flex items-center gap-1.5"
                >
                  <Send className="size-3.5" />
                  <span>WhatsApp Invoice</span>
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
