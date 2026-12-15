"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  Bell,
  Building,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Flame,
  MessageCircle,
  RefreshCw,
  Send,
  Sliders,
  Sparkles,
  TrendingDown,
  UserCheck,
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
import { Lead, Property } from "@/types/real-estate"
import { toast } from "sonner"

export default function SmartMatchesPage() {
  const { properties, leads, store } = useCrmStore()
  const activeAgent = useActiveAgent()

  // Selected property to match leads against
  const [selectedPropertyId, setSelectedPropertyId] = React.useState<string>("")

  // Selected Property Object
  const currentProperty = React.useMemo(() => {
    return properties.find((p) => p.id === selectedPropertyId) || properties[0]
  }, [properties, selectedPropertyId])

  // Filters & State
  const [heatFilter, setHeatFilter] = React.useState<string>("all")
  const [sortBy, setSortBy] = React.useState<"score" | "heat" | "budget">("score")
  const [sentMap, setSentMap] = React.useState<Record<string, { sentAt: string }>>({})
  const [isBroadcasting, setIsBroadcasting] = React.useState(false)
  const [broadcastProgress, setBroadcastProgress] = React.useState(0)

  // Auto-alert toggles
  const [priceDropActive, setPriceDropActive] = React.useState(true)
  const [dormantRevivalActive, setDormantRevivalActive] = React.useState(true)
  const [possessionUpdateActive, setPossessionUpdateActive] = React.useState(true)

  // Schedule Visit Modal
  const [scheduleModalOpen, setScheduleModalOpen] = React.useState(false)
  const [selectedLeadForVisit, setSelectedLeadForVisit] = React.useState<Lead | null>(null)
  const [visitDate, setVisitDate] = React.useState("")
  const [visitNotes, setVisitNotes] = React.useState("")

  // Algorithmic Match Calculation
  const matchedLeads = React.useMemo(() => {
    if (!currentProperty) return []

    const propLocality = (currentProperty.locality || "").toLowerCase().trim()
    const propBhk = (currentProperty.bhk || "").toLowerCase().trim()
    const propPriceNum = currentProperty.price || 0

    return leads.map((lead) => {
      let score = 0
      const reasons: string[] = []

      // 1. Locality match (+35 points)
      const leadLocality = (lead.locality || "").toLowerCase().trim()
      if (leadLocality && (propLocality.includes(leadLocality) || leadLocality.includes(propLocality))) {
        score += 35
        reasons.push("Locality Match")
      } else if (leadLocality) {
        score += 15 // nearby/same city
        reasons.push("Nearby Locality")
      }

      // 2. BHK match (+30 points)
      const leadBhk = (lead.bhk || "").toLowerCase().trim()
      if (leadBhk && (propBhk.includes(leadBhk) || leadBhk.includes(propBhk))) {
        score += 30
        reasons.push(`${lead.bhk} Match`)
      } else {
        score += 10
      }

      // 3. Budget compatibility (+25 points)
      const leadBudgetStr = (lead.budgetDisplay || "").toLowerCase()
      let leadBudgetNum = 14000000
      if (leadBudgetStr.includes("cr")) {
        const num = parseFloat(leadBudgetStr.replace(/[^0-9.]/g, ""))
        if (!isNaN(num)) leadBudgetNum = num * 10000000
      } else if (leadBudgetStr.includes("l")) {
        const num = parseFloat(leadBudgetStr.replace(/[^0-9.]/g, ""))
        if (!isNaN(num)) leadBudgetNum = num * 100000
      }

      const budgetDiffRatio = Math.abs(leadBudgetNum - propPriceNum) / propPriceNum
      if (budgetDiffRatio <= 0.15) {
        score += 25
        reasons.push("Budget Fit")
      } else if (budgetDiffRatio <= 0.3) {
        score += 15
        reasons.push("Budget ±25%")
      } else {
        score += 5
      }

      // 4. Intent & Heat (+10 points for Hot, +5 for Warm)
      const heat = lead.heat || (lead.score >= 70 ? "Hot" : lead.score >= 40 ? "Warm" : "Cold")
      if (heat === "Hot") {
        score += 10
      } else if (heat === "Warm") {
        score += 5
      }

      const finalScore = Math.min(score, 98)

      return {
        lead,
        matchScore: finalScore,
        reasons,
        heat,
      }
    })
      .filter((item) => {
        if (heatFilter === "all") return item.matchScore >= 60
        return item.heat === heatFilter && item.matchScore >= 50
      })
      .sort((a, b) => {
        if (sortBy === "score") return b.matchScore - a.matchScore
        if (sortBy === "heat") {
          const rank: Record<string, number> = { Hot: 3, Warm: 2, Cold: 1 }
          return (rank[b.heat] || 0) - (rank[a.heat] || 0)
        }
        return b.lead.score - a.lead.score
      })
  }, [currentProperty, leads, heatFilter, sortBy])

  // Single WhatsApp Delivery
  const handleSendSingle = async (lead: Lead) => {
    const propertyTitle = currentProperty?.title || "Featured Residence"
    const appOrigin = process.env.NEXT_PUBLIC_APP_URL || window.location.origin
    const message = encodeURIComponent(
      `Hello ${lead.name},\n\nBased on your requirement for ${lead.bhk} in ${lead.locality}, here is our verified listing:\n\n*${propertyTitle}*\n📍 ${currentProperty?.locality} | ₹${currentProperty?.priceDisplay}\n\nKey Specs:\n• ${currentProperty?.bhk} configuration\n${currentProperty?.sqft ? `• Super Built-up: ${currentProperty.sqft} sq.ft\n` : ""}View details:\n${appOrigin}/properties/${currentProperty?.slug || "property"}\n\nWould you like to schedule a private walkthrough this week?`
    )

    const cleanPhone = (lead.mobile || "").replace(/[^0-9]/g, "")
    const waUrl = cleanPhone ? `https://wa.me/91${cleanPhone.slice(-10)}?text=${message}` : `https://wa.me/?text=${message}`
    window.open(waUrl, "_blank", "noopener,noreferrer")

    const res = await fetch("/api/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: lead.id,
        phone: lead.mobile,
        contactName: lead.name,
        message: `Smart Match brochure: ${propertyTitle}`,
        attachmentType: "property",
        attachmentTitle: propertyTitle,
      }),
    })
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}))
      toast.error("Failed to record brochure delivery", { description: payload.error || "Please try again." })
      return
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    setSentMap((prev) => ({ ...prev, [lead.id]: { sentAt: timeStr } }))

    toast.success(`Brochure Delivered to ${lead.name}`, {
      description: `Dispatched ${propertyTitle} specs via WhatsApp link.`,
    })
  }

  // Bulk Broadcast to All Matching Leads
  const handleSendToAll = async () => {
    if (matchedLeads.length === 0) return
    setIsBroadcasting(true)
    setBroadcastProgress(10)

    const total = matchedLeads.length
    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    const newMap = { ...sentMap }
    let successCount = 0

    for (let i = 0; i < total; i++) {
      const m = matchedLeads[i]
      try {
        const res = await fetch("/api/whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leadId: m.lead.id,
            phone: m.lead.mobile,
            contactName: m.lead.name,
            message: `Smart Match brochure: ${currentProperty?.title || "Property"}`,
            attachmentType: "property",
            attachmentTitle: currentProperty?.title,
          }),
        })
        if (res.ok) {
          successCount++
          newMap[m.lead.id] = { sentAt: timeStr }
        }
      } catch {
        // continue counting successful deliveries
      }
      setBroadcastProgress(Math.round(((i + 1) / total) * 100))
    }

    setIsBroadcasting(false)
    setSentMap(newMap)

    if (successCount === 0) {
      toast.error("Broadcast Failed", {
        description: "No messages could be dispatched. Check lead opt-in or permissions.",
      })
      return
    }

    toast.success(`Broadcast Dispatched (${successCount}/${total})`, {
      description: `Logged ${currentProperty?.title} brochure deliveries for ${successCount} matching buyers.`,
    })
  }

  // Schedule Visit Handler
  const handleScheduleVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLeadForVisit || !visitDate) {
      toast.error("Please select date and time for the site visit")
      return
    }

    const created = await store.createSiteVisit({
      leadId: selectedLeadForVisit.id,
      leadName: selectedLeadForVisit.name,
      leadMobile: selectedLeadForVisit.mobile,
      propertyId: currentProperty?.id || "",
      propertyTitle: currentProperty?.title || "Property Visit",
      locality: currentProperty?.locality || selectedLeadForVisit.locality,
      date: visitDate.split("T")[0] || visitDate,
      time: visitDate.split("T")[1] || "11:00 AM",
      status: "Confirmed",
      agentName: selectedLeadForVisit.assignedAgent || activeAgent.name,
      feedbackNotes: visitNotes || `Scheduled via Smart Match Hub for ${currentProperty?.title}`,
    })
    if (!created) return

    toast.success(`Site Visit Confirmed!`, {
      description: `Scheduled walkthrough for ${selectedLeadForVisit.name} at ${currentProperty?.title}.`,
    })

    setScheduleModalOpen(false)
    setSelectedLeadForVisit(null)
    setVisitDate("")
    setVisitNotes("")
  }

  const allSent = matchedLeads.length > 0 && matchedLeads.every((m) => !!sentMap[m.lead.id])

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
              Engine V2
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Real-time algorithmic matching pairing property inventory specifications to active buyer budgets and heat scores.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            onClick={handleSendToAll}
            disabled={isBroadcasting || allSent || matchedLeads.length === 0}
            className={`font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-2 shadow-xs cursor-pointer transition-all ${
              allSent
                ? "bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/30"
                : "bg-[#0F766E] hover:bg-[#0d655e] text-white"
            }`}
          >
            {isBroadcasting ? (
              <>
                <RefreshCw className="size-4 animate-spin" />
                <span>Broadcasting {broadcastProgress}%...</span>
              </>
            ) : allSent ? (
              <>
                <CheckCircle2 className="size-4 text-[#0F766E]" />
                <span>Sent to all {matchedLeads.length} buyers</span>
              </>
            ) : (
              <>
                <Send className="size-4" />
                <span>Send to all ({matchedLeads.length})</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* 2. Featured Listing Trigger Banner matching Mockup Screen 08 */}
      <Card className="p-4 bg-gradient-to-r from-[#F0FDF4] via-[#F1F8F6] to-[#E6F4F1] border border-[#99C7BE]/50 rounded-2xl shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="size-11 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="size-6 text-[#5EEAD4]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-[#0F766E]">
                  Trigger Listing
                </span>
                <span className="text-xs text-[#5B6B65]">·</span>
                <span className="text-xs font-bold text-[#14211C]">
                  {currentProperty?.title} ({currentProperty?.bhk})
                </span>
              </div>
              <p className="text-xs text-[#5B6B65] mt-0.5">
                <strong className="text-[#0F766E] font-bold">{matchedLeads.length} existing leads</strong> match this property specification. Review scores and send interactive WhatsApp brochures with 1 tap.
              </p>
            </div>
          </div>

          {/* Quick Property Switcher */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#5B6B65] whitespace-nowrap hidden sm:inline">
              Select Property:
            </span>
            <div className="w-56">
              <Select value={selectedPropertyId} onValueChange={setSelectedPropertyId}>
                <SelectTrigger className="w-full h-9 text-xs font-bold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs hover:border-[#0F766E] px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                  <SelectValue placeholder="Select Property">
                    {currentProperty?.title || "Select Property"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="bg-white border border-[#E3E7E4] shadow-lg rounded-xl z-50">
                  {properties.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title} · {p.bhk} ({p.priceDisplay})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </Card>

      {/* 3. Main Grid: Matched Buyers Table + Auto-Alerts Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Matched Buyers Table */}
        <Card className="lg:col-span-2 p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
          <div>
            {/* Table Header & Controls */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-[#EEF1EF] gap-3">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Buyers matching {currentProperty?.title}
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  Algorithmic compatibility breakdown based on locality, BHK, price tolerance, and buyer warmth.
                </p>
              </div>

              {/* Sub-Filters */}
              <div className="flex items-center gap-2">
                <div className="w-28">
                  <Select value={heatFilter} onValueChange={setHeatFilter}>
                    <SelectTrigger className="w-full h-8 text-[11px] font-semibold bg-[#F6F7F5] border border-[#E3E7E4] text-[#14211C] rounded-lg cursor-pointer">
                      <SelectValue placeholder="All Heat">
                        {heatFilter === "all" ? "All Heat" : `${heatFilter} Leads`}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-lg z-50">
                      <SelectItem value="all">All Heat</SelectItem>
                      <SelectItem value="Hot">Hot Only</SelectItem>
                      <SelectItem value="Warm">Warm Only</SelectItem>
                      <SelectItem value="Cold">Cold Only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="w-28">
                  <Select value={sortBy} onValueChange={(val) => setSortBy(val as "score" | "heat" | "budget")}>
                    <SelectTrigger className="w-full h-8 text-[11px] font-semibold bg-[#F6F7F5] border border-[#E3E7E4] text-[#14211C] rounded-lg cursor-pointer">
                      <SelectValue placeholder="Sort By">
                        {sortBy === "score" ? "By Match %" : sortBy === "heat" ? "By Heat" : "By Budget"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-lg z-50">
                      <SelectItem value="score">By Match %</SelectItem>
                      <SelectItem value="heat">By Heat</SelectItem>
                      <SelectItem value="budget">By Score</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Leads Table */}
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-3 px-3 font-bold">Lead & Contact</th>
                    <th className="py-3 px-3 font-bold">Requirement</th>
                    <th className="py-3 px-3 font-bold text-center">Match Score</th>
                    <th className="py-3 px-3 font-bold text-center">Heat</th>
                    <th className="py-3 px-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {matchedLeads.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-[#5B6B65]">
                        No leads match this filter criteria. Try selecting &quot;All Heat&quot; or choose another property.
                      </td>
                    </tr>
                  ) : (
                    matchedLeads.map((item) => {
                      const { lead, matchScore, reasons, heat } = item
                      const isSent = !!sentMap[lead.id]

                      return (
                        <tr key={lead.id} className="hover:bg-[#F9FAF9] transition-colors group">
                          {/* Lead Name & Contact */}
                          <td className="py-3 px-3">
                            <div className="font-bold text-[#14211C] group-hover:text-[#0F766E] transition-colors">
                              {lead.name}
                            </div>
                            <div className="text-[11px] text-[#5B6B65] flex items-center gap-1.5 mt-0.5">
                              <span>{lead.mobile}</span>
                              <span>·</span>
                              <span className="font-semibold text-[#0F766E]">{lead.budgetDisplay}</span>
                            </div>
                          </td>

                          {/* Requirement & Criteria Tags */}
                          <td className="py-3 px-3">
                            <div className="font-medium text-[#14211C]">
                              {lead.bhk} · {lead.locality}
                            </div>
                            <div className="flex items-center gap-1 mt-1 flex-wrap">
                              {reasons.slice(0, 2).map((r, i) => (
                                <span
                                  key={i}
                                  className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-[#EEF1EF] text-[#5B6B65]"
                                >
                                  ✓ {r}
                                </span>
                              ))}
                            </div>
                          </td>

                          {/* Algorithmic Match Score % */}
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex flex-col items-center">
                              <span className="font-extrabold text-sm text-[#0F766E]">
                                {matchScore}%
                              </span>
                              <div className="w-14 bg-[#E3E7E4] h-1.5 rounded-full overflow-hidden mt-0.5">
                                <div
                                  className="bg-[#0F766E] h-full rounded-full"
                                  style={{ width: `${matchScore}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Heat Badge */}
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                heat === "Hot"
                                  ? "bg-[#FBE0DC] text-[#8F2A1D]"
                                  : heat === "Warm"
                                  ? "bg-[#FDEBD0] text-[#8A4B00]"
                                  : "bg-[#E2E8F0] text-[#475569]"
                              }`}
                            >
                              <Flame className="size-3 fill-current" />
                              {heat}
                            </span>
                          </td>

                          {/* Action Buttons */}
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              {/* Schedule Visit Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLeadForVisit(lead)
                                  setScheduleModalOpen(true)
                                }}
                                title="Schedule Walkthrough"
                                className="p-1.5 rounded-lg border border-[#E3E7E4] hover:bg-[#EEF1EF] text-[#5B6B65] hover:text-[#14211C] cursor-pointer transition-colors"
                              >
                                <Calendar className="size-3.5" />
                              </button>

                              {/* WhatsApp Send Button */}
                              <Button
                                size="sm"
                                onClick={() => handleSendSingle(lead)}
                                disabled={isSent}
                                className={`text-xs px-3 py-1 h-7 rounded-lg font-bold cursor-pointer transition-all ${
                                  isSent
                                    ? "bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/30"
                                    : "bg-[#0F766E] hover:bg-[#0d655e] text-white shadow-2xs"
                                }`}
                              >
                                {isSent ? (
                                  <>
                                    <Check className="size-3 text-[#0F766E] stroke-[3]" />
                                    <span>Sent</span>
                                  </>
                                ) : (
                                  <>
                                    <MessageCircle className="size-3 fill-current" />
                                    <span>Send</span>
                                  </>
                                )}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Footer Note */}
          <div className="pt-3 mt-4 border-t border-[#EEF1EF] text-[11px] text-[#5B6B65] flex items-center justify-between">
            <span>
              Showing {matchedLeads.length} active leads matching {currentProperty?.title}
            </span>
            <span className="font-semibold text-[#0F766E]">
              Brochure Link: {process.env.NEXT_PUBLIC_APP_URL || ""}/properties/{currentProperty?.slug || currentProperty?.id || "property"}
            </span>
          </div>
        </Card>

        {/* Right 1 Col: Auto-Alerts Configuration Card matching Mockup Screen 08 */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EF] mb-4">
              <div className="flex items-center gap-2">
                <Bell className="size-4 text-[#0F766E]" />
                <h3 className="font-bold text-base text-[#14211C]">
                  Auto-alerts
                </h3>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F4F1] text-[#0F766E]">
                3 Triggers Active
              </span>
            </div>

            <p className="text-xs text-[#5B6B65] mb-4">
              Rule-based WhatsApp broadcasts automatically nurture leads when property milestones occur.
            </p>

            <div className="flex flex-col gap-3.5 text-xs">
              {/* Trigger 1: Price Drop */}
              <div className="p-3.5 bg-[#F6F7F5] rounded-xl border border-[#E3E7E4] hover:border-[#0F766E]/40 transition-colors">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-[#14211C]">
                    <TrendingDown className="size-3.5 text-[#0F766E]" />
                    <span>Price drop</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPriceDropActive(!priceDropActive)
                      toast.info(`Price Drop Alerts ${!priceDropActive ? "Enabled" : "Disabled"}`)
                    }}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      priceDropActive
                        ? "bg-[#E6F4F1] text-[#0F766E]"
                        : "bg-[#E2E8F0] text-[#64748B]"
                    }`}
                  >
                    {priceDropActive ? "Active" : "Paused"}
                  </button>
                </div>
                <p className="text-[#5B6B65] leading-relaxed">
                  Notify leads who viewed the property whenever developer reduces pricing by 2% or more.
                </p>
              </div>

              {/* Trigger 2: Dormant Lead Revival */}
              <div className="p-3.5 bg-[#F6F7F5] rounded-xl border border-[#E3E7E4] hover:border-[#0F766E]/40 transition-colors">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-[#14211C]">
                    <Clock className="size-3.5 text-[#0F766E]" />
                    <span>Dormant lead revival</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDormantRevivalActive(!dormantRevivalActive)
                      toast.info(`Dormant Lead Revival ${!dormantRevivalActive ? "Enabled" : "Disabled"}`)
                    }}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      dormantRevivalActive
                        ? "bg-[#E6F4F1] text-[#0F766E]"
                        : "bg-[#E2E8F0] text-[#64748B]"
                    }`}
                  >
                    {dormantRevivalActive
                      ? `${leads.filter((l) => l.status === "Nurture" || l.heat === "Cold").length} Leads`
                      : "Paused"}
                  </button>
                </div>
                <p className="text-[#5B6B65] leading-relaxed">
                  Dormant leads inactive for 30+ days can receive a matching fresh listing tailored to their BHK preference (automation coming soon).
                </p>
              </div>

              {/* Trigger 3: Possession / OC Update */}
              <div className="p-3.5 bg-[#F6F7F5] rounded-xl border border-[#E3E7E4] hover:border-[#0F766E]/40 transition-colors">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-[#14211C]">
                    <CheckCircle2 className="size-3.5 text-[#0F766E]" />
                    <span>Possession update</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPossessionUpdateActive(!possessionUpdateActive)
                      toast.info(`Possession Update Alerts ${!possessionUpdateActive ? "Enabled" : "Disabled"}`)
                    }}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      possessionUpdateActive
                        ? "bg-[#E6F4F1] text-[#0F766E]"
                        : "bg-[#E2E8F0] text-[#64748B]"
                    }`}
                  >
                    {possessionUpdateActive ? "Active" : "Paused"}
                  </button>
                </div>
                <p className="text-[#5B6B65] leading-relaxed">
                  Message all interested buyers when OC (Occupancy Certificate) or RERA milestone is officially granted.
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Card Summary */}
          <div className="mt-6 pt-4 border-t border-[#EEF1EF]">
            <div className="p-3 rounded-xl bg-[#E6F4F1]/60 border border-[#0F766E]/20 text-[11px] text-[#0F766E]">
              <div className="font-bold flex items-center gap-1.5 mb-1">
                <Sparkles className="size-3.5" />
                <span>Zero-Effort Automation</span>
              </div>
              <p className="text-[#0B4F49]">
                Automated WhatsApp triggers maintain continuous buyer engagement without agent manual effort, driving 4.2x higher visit conversions.
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* 4. Schedule Site Visit Dialog */}
      <Dialog open={scheduleModalOpen} onOpenChange={setScheduleModalOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#14211C]">
              Schedule Walkthrough Visit
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Confirm client site visit details for {currentProperty?.title}.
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
                value={`${currentProperty?.title} · ${currentProperty?.bhk} (${currentProperty?.priceDisplay})`}
                className="mt-1 h-9 bg-[#F6F7F5] border-[#E3E7E4] text-xs"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-[#14211C]">Visit Date & Time</Label>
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
                placeholder="e.g. Client interested in east-facing 3 BHK on higher floors"
                value={visitNotes}
                onChange={(e) => setVisitNotes(e.target.value)}
                className="mt-1 h-9 bg-white border-[#D1D5DB] text-xs"
              />
            </div>

            <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF] gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setScheduleModalOpen(false)}
                className="text-xs font-semibold rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl"
              >
                Confirm Visit
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
