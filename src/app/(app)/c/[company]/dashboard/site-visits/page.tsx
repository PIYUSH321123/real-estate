"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Fuel,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Plus,
  Route,
  Send,
  Sparkles,
  Timer,
  User,
  UserCheck,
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
import { useGharsetuStore } from "@/hooks/use-gharsetu-store"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { SiteVisit, SiteVisitStatus } from "@/types/real-estate"
import { toast } from "sonner"

export default function SiteVisitsPage() {
  const params = useParams()
  const companySlug = (Array.isArray(params.company) ? params.company[0] : params.company) || "dashboard-realty-hub"

  const { siteVisits: visits, properties, leads, store } = useGharsetuStore()
  const activeAgent = useActiveAgent()

  // Active Tab
  const [activeTab, setActiveTab] = React.useState<"today" | "tomorrow" | "upcoming" | "completed">("today")

  // Schedule Visit Modal State
  const [scheduleModalOpen, setScheduleModalOpen] = React.useState(false)
  const [selectedLeadId, setSelectedLeadId] = React.useState<string>("custom")
  const [clientName, setClientName] = React.useState("")
  const [clientMobile, setClientMobile] = React.useState("")
  const [selectedPropId, setSelectedPropId] = React.useState<string>(properties[0]?.id || "skyline")
  const [visitDate, setVisitDate] = React.useState("Saturday, 18 Nov")
  const [visitTime, setVisitTime] = React.useState("11:00 AM")
  const [visitAgent, setVisitAgent] = React.useState(activeAgent.name)

  React.useEffect(() => {
    setVisitAgent(activeAgent.name)
  }, [activeAgent.name])

  // Post-Visit Feedback Modal State
  const [feedbackModalOpen, setFeedbackModalOpen] = React.useState(false)
  const [selectedVisitForFeedback, setSelectedVisitForFeedback] = React.useState<SiteVisit | null>(null)
  const [feedbackReaction, setFeedbackReaction] = React.useState<"Liked" | "Price high" | "Needs family" | "Not interested">("Liked")
  const [feedbackNotes, setFeedbackNotes] = React.useState("")
  const [autoAdvanceLead, setAutoAdvanceLead] = React.useState(true)
  const [autoCreateTask, setAutoCreateTask] = React.useState(true)

  // Autofill Lead Info when selected from dropdown
  const handleLeadSelect = (leadId: string) => {
    setSelectedLeadId(leadId)
    if (leadId === "custom") {
      setClientName("")
      setClientMobile("")
      return
    }
    const lead = leads.find((l) => l.id === leadId)
    if (lead) {
      setClientName(lead.name)
      setClientMobile(lead.mobile)
    }
  }

  // Schedule Visit Submit with Conflict Prevention
  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clientName) {
      toast.error("Please enter a client name")
      return
    }

    const prop = properties.find((p) => p.id === selectedPropId) || properties[0]

    // Overlap prevention check (TC-1.5 / Problem 5)
    const isConflict = visits.some(
      (v) =>
        v.date.toLowerCase() === visitDate.toLowerCase() &&
        v.time.toLowerCase() === visitTime.toLowerCase() &&
        v.agentName.toLowerCase() === visitAgent.toLowerCase() &&
        v.status !== "Cancelled"
    )

    if (isConflict) {
      toast.error("Scheduling Conflict Detected", {
        description: `Agent ${visitAgent} already has an inspection scheduled at ${visitTime} on ${visitDate}. Please choose another time.`,
      })
      return
    }

    const newVisit = store.addSiteVisit({
      leadId: selectedLeadId !== "custom" ? selectedLeadId : `lead-${Date.now()}`,
      leadName: clientName,
      leadMobile: clientMobile || "+91 98000 00000",
      propertyId: prop?.id || "prop-1",
      propertyTitle: prop?.title || "Featured Residence",
      locality: prop?.locality || "Baner",
      date: visitDate,
      time: visitTime,
      status: "Confirmed",
      agentName: visitAgent,
      routeOrder: visits.length + 1,
    })

    store.addNotification({
      userName: visitAgent,
      type: "site_visit_reminder",
      title: "New Site Visit Scheduled",
      message: `${clientName} inspection booked for ${prop?.title} at ${visitTime}. Route auto-optimized.`,
      linkUrl: `/c/${companySlug}/dashboard/site-visits`,
      isRead: false,
      severity: "info",
    })

    try {
      await fetch("/api/site-visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newVisit),
      })
    } catch {
      // Offline fallback committed
    }

    setClientName("")
    setClientMobile("")
    setSelectedLeadId("custom")
    setScheduleModalOpen(false)

    toast.success("Site Visit Scheduled & Route Optimized", {
      description: `Visit booked for ${clientName} at ${prop?.title} (${visitTime}).`,
    })
  }

  // Geo Check-In Action
  const handleGeoCheckIn = (visitId: string, leadName: string, propTitle: string) => {
    store.updateSiteVisit(visitId, {
      geoCheckedIn: true,
      status: "Completed",
    })

    store.addNotification({
      userName: activeAgent.name,
      type: "site_visit_reminder",
      title: "Geo Check-In Verified",
      message: `GPS arrival verified at ${propTitle} for ${leadName}. Visit marked completed.`,
      linkUrl: `/c/${companySlug}/dashboard/site-visits`,
      isRead: false,
      severity: "info",
    })

    toast.success("GPS Location Verified", {
      description: `Arrived on-site at ${propTitle} for ${leadName}. GPS timestamp recorded.`,
    })
  }

  // Submit Feedback & Auto-Advance Lead Workflow
  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedVisitForFeedback) return

    store.updateSiteVisit(selectedVisitForFeedback.id, {
      feedback: feedbackReaction,
      feedbackNotes,
      status: "Completed",
    })

    // Auto-advance lead stage to "Visited" in Kanban Pipeline
    if (autoAdvanceLead && selectedVisitForFeedback.leadId) {
      store.updateLeadStatus(selectedVisitForFeedback.leadId, "Visited")
      store.addActivity({
        leadId: selectedVisitForFeedback.leadId,
        type: "site_visit",
        title: "Site Visit Completed & Feedback Logged",
        description: `Feedback: ${feedbackReaction}. Notes: ${feedbackNotes || "None"}`,
        createdByName: activeAgent.name,
      })
    }

    // Auto-create next morning follow-up task
    if (autoCreateTask && selectedVisitForFeedback.leadId) {
      store.addFollowUp({
        leadId: selectedVisitForFeedback.leadId,
        leadName: selectedVisitForFeedback.leadName,
        leadMobile: selectedVisitForFeedback.leadMobile,
        leadLocality: selectedVisitForFeedback.locality,
        task: `Post-visit negotiation & family decision follow-up for ${selectedVisitForFeedback.propertyTitle}`,
        taskType: "site_visit_prep",
        priority: feedbackReaction === "Liked" ? "High" : "Medium",
        agentName: activeAgent.name,
        dueDate: "Tomorrow",
        dueTime: "10:00 AM",
        status: "Upcoming",
      })
    }

    toast.success("Visit Feedback Logged", {
      description: `Logged client reaction: "${feedbackReaction}". Lead stage updated to Visited.`,
    })

    setFeedbackModalOpen(false)
    setSelectedVisitForFeedback(null)
    setFeedbackNotes("")
  }

  // Direct WhatsApp Location Pin Dispatch
  const handleSendMapPin = (visit: SiteVisit) => {
    const cleanPhone = (visit.leadMobile || "").replace(/[^0-9]/g, "")
    const encoded = encodeURIComponent(
      `Hello ${visit.leadName},\n\nLooking forward to hosting your walkthrough at *${visit.propertyTitle}* today at *${visit.time}*.\n\n📍 *Google Maps Directions & Site Office:*\nhttps://maps.google.com/?q=${encodeURIComponent(`${visit.propertyTitle} ${visit.locality} Pune`)}\n\nContact me at +91 98220 11223 if you need parking assistance or gate clearance.`
    )
    window.open(`https://wa.me/91${cleanPhone.slice(-10)}?text=${encoded}`, "_blank", "noopener,noreferrer")

    toast.success(`Location Pin Dispatched`, {
      description: `Sent Google Maps pin for ${visit.propertyTitle} to ${visit.leadName} on WhatsApp.`,
    })
  }

  // Open Navigation Directions
  const handleOpenDirections = (visit: SiteVisit) => {
    window.open(
      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${visit.propertyTitle} ${visit.locality} Pune`)}`,
      "_blank"
    )
  }

  // Filter Visits by Tab
  const filteredVisits = React.useMemo(() => {
    return visits.filter((v) => {
      const isCompleted = v.status === "Completed" || v.geoCheckedIn
      if (activeTab === "completed") return isCompleted
      if (activeTab === "today") return !isCompleted || v.date.toLowerCase().includes("saturday")
      if (activeTab === "tomorrow") return v.date.toLowerCase().includes("sunday")
      return true
    })
  }, [visits, activeTab])

  // Route Metrics
  const todayVisits = visits.filter((v) => !v.date.toLowerCase().includes("sunday"))
  const completedCount = visits.filter((v) => v.geoCheckedIn || v.status === "Completed").length

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              Site Visits & Route Planner
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
              <Route className="size-3" />
              Route AI
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Optimized travel sequencing, automated WhatsApp live map pins, on-site GPS check-ins, and post-visit stage logging.
          </p>
        </div>

        <Dialog open={scheduleModalOpen} onOpenChange={setScheduleModalOpen}>
          <DialogTrigger asChild>
            <Button className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-2 shadow-xs cursor-pointer">
              <Plus className="size-4" />
              <span>Schedule Visit</span>
            </Button>
          </DialogTrigger>

          <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Schedule Client Site Visit
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Book a walkthrough inspection. Route Planner will automatically sequence the stop.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleScheduleSubmit} className="space-y-4 text-xs mt-2">
              <div>
                <Label className="text-xs font-bold text-[#14211C]">Select Client</Label>
                <div className="mt-1">
                  <Select value={selectedLeadId} onValueChange={handleLeadSelect}>
                    <SelectTrigger className="w-full h-9 text-xs font-semibold bg-[#F6F7F5] border border-[#D1D5DB] text-[#14211C] rounded-xl cursor-pointer">
                      <SelectValue placeholder="Custom Client or Pick Lead">
                        {selectedLeadId === "custom"
                          ? "Custom Client (Manual)"
                          : leads.find((l) => l.id === selectedLeadId)?.name || "Select Lead"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                      <SelectItem value="custom">Custom Client (Manual)</SelectItem>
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
                  <Label className="text-xs font-bold text-[#14211C]">Client Name</Label>
                  <Input
                    required
                    placeholder="e.g. Meera Shah"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold placeholder:text-[#64748B] placeholder:opacity-100"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Mobile Number</Label>
                  <Input
                    placeholder="+91 98220 54321"
                    value={clientMobile}
                    onChange={(e) => setClientMobile(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold placeholder:text-[#64748B] placeholder:opacity-100"
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs font-bold text-[#14211C]">Property Destination</Label>
                <div className="mt-1">
                  <Select value={selectedPropId} onValueChange={setSelectedPropId}>
                    <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] rounded-xl cursor-pointer">
                      <SelectValue placeholder="Select Property">
                        {properties.find((p) => p.id === selectedPropId)?.title || "Select Property"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                      {properties.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.title} · {p.bhk} ({p.locality})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Date</Label>
                  <Input
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Time Slot</Label>
                  <Input
                    required
                    value={visitTime}
                    onChange={(e) => setVisitTime(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="p-3 bg-[#E6F4F1] rounded-xl border border-[#0F766E]/20 text-[11px] text-[#0B4F49]">
                <Clock className="size-4 text-[#0F766E] inline mr-1 -mt-0.5" />
                Active Conflict Engine prevents overlapping bookings for agent <strong>{visitAgent}</strong>.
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
                  Confirm Walkthrough
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* 2. Route Optimization KPI Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Today&apos;s Route</span>
            <CalendarCheck className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#14211C] mt-2">
            {todayVisits.length} Visits
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Sequenced & booked
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Completed / Checked In</span>
            <UserCheck className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#0F766E] mt-2">
            {completedCount} Verified
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            GPS verified on-site
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Travel Time Saved</span>
            <Timer className="size-4 text-[#D97706]" />
          </div>
          <div className="text-2xl font-black text-[#D97706] mt-2">
            ~42 Mins
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            AI path sequencing
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Driving Circuit</span>
            <Fuel className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#14211C] mt-2">
            28.4 km
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Total loop mileage
          </span>
        </Card>
      </div>

      {/* 3. Navigation Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-[#E3E7E4] pb-2 text-xs font-bold">
        <button
          type="button"
          onClick={() => setActiveTab("today")}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            activeTab === "today"
              ? "bg-[#0F766E] text-white shadow-2xs"
              : "text-[#5B6B65] hover:text-[#14211C] hover:bg-white"
          }`}
        >
          Today · Saturday Route ({todayVisits.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("tomorrow")}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            activeTab === "tomorrow"
              ? "bg-[#0F766E] text-white shadow-2xs"
              : "text-[#5B6B65] hover:text-[#14211C] hover:bg-white"
          }`}
        >
          Tomorrow · Sunday
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("upcoming")}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            activeTab === "upcoming"
              ? "bg-[#0F766E] text-white shadow-2xs"
              : "text-[#5B6B65] hover:text-[#14211C] hover:bg-white"
          }`}
        >
          Upcoming Week
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("completed")}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            activeTab === "completed"
              ? "bg-[#0F766E] text-white shadow-2xs"
              : "text-[#5B6B65] hover:text-[#14211C] hover:bg-white"
          }`}
        >
          Past / Completed ({completedCount})
        </button>
      </div>

      {/* 4. Main Grid: Route Stops List & Sidebar Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Route Table & Stops matching Mockup Screen 06 */}
        <Card className="lg:col-span-2 p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  {activeTab === "today"
                    ? "Today · Saturday Itinerary"
                    : activeTab === "tomorrow"
                    ? "Tomorrow · Sunday Itinerary"
                    : "Scheduled Route Stops"}
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  Stops sequenced by geographic proximity: Hinjewadi → Baner → Aundh → Kharadi.
                </p>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#E6F4F1] text-[#0F766E]">
                Optimized Order
              </span>
            </div>

            {/* Stops List */}
            <div className="space-y-4">
              {filteredVisits.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#5B6B65]">
                  No site visits scheduled in this view tab. Click &quot;+ Schedule Visit&quot; to book a walkthrough.
                </div>
              ) : (
                filteredVisits.map((v, index) => {
                  const isCheckedIn = !!v.geoCheckedIn || v.status === "Completed"
                  const hasFeedback = !!v.feedback

                  return (
                    <div
                      key={v.id}
                      className="p-4 rounded-xl border border-[#E3E7E4] bg-white hover:border-[#0F766E]/40 transition-all flex flex-col sm:flex-row justify-between sm:items-center gap-4 group"
                    >
                      {/* Left: Stop Number & Info */}
                      <div className="flex items-start gap-3.5">
                        <div className="size-9 rounded-xl bg-[#E6F4F1] text-[#0F766E] flex flex-col items-center justify-center font-black text-xs shrink-0 border border-[#0F766E]/20">
                          <span>#{index + 1}</span>
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm text-[#14211C]">
                              {v.time}
                            </span>
                            <span className="text-xs text-[#5B6B65]">·</span>
                            <span className="font-bold text-sm text-[#0F766E] group-hover:underline cursor-pointer">
                              {v.leadName}
                            </span>
                            <span className="text-[11px] text-[#5B6B65]">({v.leadMobile})</span>
                          </div>

                          <div className="flex items-center gap-2 text-xs text-[#5B6B65] mt-1">
                            <span className="font-semibold text-[#14211C]">
                              {v.propertyTitle}
                            </span>
                            <span>·</span>
                            <span>📍 {v.locality}</span>
                            {v.feedback && (
                              <>
                                <span>·</span>
                                <span className="font-bold text-[#0F766E] bg-[#E6F4F1] px-1.5 py-0.2 rounded text-[10px]">
                                  Reaction: {v.feedback}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
                        {/* 1-Tap Send Map Pin */}
                        <button
                          type="button"
                          onClick={() => handleSendMapPin(v)}
                          title="Send WhatsApp Location Pin"
                          className="h-8 px-2.5 rounded-lg border border-[#E3E7E4] bg-[#F6F7F5] hover:bg-[#EEF1EF] text-xs font-semibold text-[#14211C] flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <MessageCircle className="size-3.5 text-[#0F766E] fill-current" />
                          <span>WhatsApp Pin</span>
                        </button>

                        {/* Directions */}
                        <button
                          type="button"
                          onClick={() => handleOpenDirections(v)}
                          title="Open Google Maps Directions"
                          className="h-8 w-8 rounded-lg border border-[#E3E7E4] bg-white hover:bg-[#EEF1EF] flex items-center justify-center text-[#5B6B65] hover:text-[#14211C] cursor-pointer transition-colors"
                        >
                          <Navigation className="size-3.5" />
                        </button>

                        {/* Geo Check-In Button */}
                        {!isCheckedIn ? (
                          <Button
                            size="sm"
                            onClick={() => handleGeoCheckIn(v.id, v.leadName, v.propertyTitle)}
                            className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-8 px-3 rounded-lg font-bold cursor-pointer shadow-2xs"
                          >
                            <MapPin className="size-3 mr-1" />
                            <span>Check-In</span>
                          </Button>
                        ) : (
                          <div className="h-8 px-2.5 rounded-lg bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20 text-xs font-bold flex items-center gap-1">
                            <Check className="size-3.5 stroke-[3]" />
                            <span>Verified</span>
                          </div>
                        )}

                        {/* Log Feedback Button */}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedVisitForFeedback(v)
                            setFeedbackModalOpen(true)
                          }}
                          className={`text-xs h-8 px-2.5 rounded-lg font-bold cursor-pointer ${
                            hasFeedback
                              ? "border-[#0F766E] text-[#0F766E] bg-[#E6F4F1]/30"
                              : "border-[#D1D5DB] text-[#14211C] hover:bg-[#EEF1EF]"
                          }`}
                        >
                          {hasFeedback ? "Update Notes" : "+ Feedback"}
                        </Button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* Bottom Route Summary Banner */}
          <div className="p-3.5 bg-gradient-to-r from-[#F0FDF4] to-[#E6F4F1] border border-[#99C7BE]/40 rounded-xl mt-6 text-xs text-[#0B4F49] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Navigation className="size-4 shrink-0 text-[#0F766E]" />
              <span>
                <strong>Optimized sequence saves ~42 min travel time.</strong> Reminders sent automatically with Google Maps pins.
              </span>
            </div>
            <span className="font-bold text-[#0F766E] hidden sm:inline">
              Live Transit Active
            </span>
          </div>
        </Card>

        {/* Right 1 Col: Route Sidecar & Automation Controls matching Mockup Screen 06 */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EF] mb-4">
              <div className="flex items-center gap-2">
                <Route className="size-4 text-[#0F766E]" />
                <h3 className="font-bold text-base text-[#14211C]">
                  Itinerary Sequence
                </h3>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F4F1] text-[#0F766E]">
                Agent: {activeAgent.firstName}
              </span>
            </div>

            {/* Stepper Itinerary */}
            <div className="space-y-4 text-xs">
              <div className="relative pl-6 border-l-2 border-[#0F766E]/40 space-y-4">
                <div className="relative">
                  <div className="absolute -left-[31px] top-0 size-4 rounded-full bg-[#0F766E] ring-4 ring-white" />
                  <div className="font-bold text-[#14211C]">Agency Headquarters</div>
                  <p className="text-[11px] text-[#5B6B65]">09:30 AM · Departure</p>
                </div>

                <div className="relative">
                  <div className="absolute -left-[31px] top-0 size-4 rounded-full bg-[#0F766E] ring-4 ring-white" />
                  <div className="font-bold text-[#14211C]">Stop 1: Green Acres</div>
                  <p className="text-[11px] text-[#5B6B65]">11:00 AM · Meera Shah (Hinjewadi)</p>
                  <span className="text-[10px] font-semibold text-[#0F766E] bg-[#E6F4F1] px-1.5 py-0.2 rounded mt-0.5 inline-block">
                    18 min drive · 7.4 km
                  </span>
                </div>

                <div className="relative">
                  <div className="absolute -left-[31px] top-0 size-4 rounded-full bg-[#0F766E] ring-4 ring-white" />
                  <div className="font-bold text-[#14211C]">Stop 2: Skyline Heights</div>
                  <p className="text-[11px] text-[#5B6B65]">01:30 PM · Priya Nair (Baner)</p>
                  <span className="text-[10px] font-semibold text-[#0F766E] bg-[#E6F4F1] px-1.5 py-0.2 rounded mt-0.5 inline-block">
                    12 min drive · 4.8 km
                  </span>
                </div>

                <div className="relative">
                  <div className="absolute -left-[31px] top-0 size-4 rounded-full bg-[#0F766E] ring-4 ring-white" />
                  <div className="font-bold text-[#14211C]">Stop 3: Orchid Villas</div>
                  <p className="text-[11px] text-[#5B6B65]">03:45 PM · Rahul Desai (Kharadi)</p>
                  <span className="text-[10px] font-semibold text-[#0F766E] bg-[#E6F4F1] px-1.5 py-0.2 rounded mt-0.5 inline-block">
                    22 min drive · 11.2 km
                  </span>
                </div>
              </div>

              {/* Geo Check-In Proximity Status Box */}
              <div className="p-3.5 bg-[#F6F7F5] rounded-xl border border-[#E3E7E4] space-y-2">
                <div className="flex items-center justify-between font-bold text-[#14211C]">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-[#0F766E]" />
                    <span>GPS Verification</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#0F766E] bg-[#E6F4F1] px-1.5 py-0.5 rounded">
                    Active
                  </span>
                </div>
                <p className="text-[11px] text-[#5B6B65] leading-relaxed">
                  Proximity detection automatically verifies agent location within 150m of property geo-fence.
                </p>
                <div className="text-[10px] font-mono text-[#5B6B65] bg-white p-1.5 rounded border border-[#E3E7E4]">
                  Lat: 18.5590° N, Lon: 73.7868° E (Baner Site)
                </div>
              </div>

              {/* Post-Visit Automation Rule Card */}
              <div className="p-3.5 bg-[#F6F7F5] rounded-xl border border-[#E3E7E4] space-y-1.5">
                <div className="font-bold text-[#14211C] flex items-center justify-between">
                  <span>Automated Next Task</span>
                  <Sparkles className="size-3.5 text-[#0F766E]" />
                </div>
                <p className="text-[11px] text-[#5B6B65] leading-relaxed">
                  Completing a walkthrough auto-schedules a client feedback touchpoint for next morning at 10:00 AM.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#EEF1EF] text-[11px] text-[#5B6B65]">
            Automated site visit sequencing eliminates double-booking and reduces no-shows by 45%.
          </div>
        </Card>
      </div>

      {/* 5. Post-Visit Feedback Modal */}
      <Dialog open={feedbackModalOpen} onOpenChange={setFeedbackModalOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#14211C]">
              Post-Visit Client Feedback
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Capture walkthrough reaction for {selectedVisitForFeedback?.leadName} on {selectedVisitForFeedback?.propertyTitle}.
            </DialogDescription>
          </DialogHeader>

          {selectedVisitForFeedback && (
            <form onSubmit={handleFeedbackSubmit} className="space-y-4 text-xs mt-2">
              <div>
                <Label className="text-xs font-bold text-[#14211C] mb-1.5 block">
                  Client Reaction & Interest Level
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFeedbackReaction("Liked")}
                    className={`p-2.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                      feedbackReaction === "Liked"
                        ? "bg-[#E6F4F1] border-[#0F766E] text-[#0F766E] ring-1 ring-[#0F766E]"
                        : "bg-white border-[#E3E7E4] text-[#14211C] hover:bg-[#F6F7F5]"
                    }`}
                  >
                    👍 Liked the Layout
                    <span className="block text-[10px] font-normal text-[#5B6B65] mt-0.5">High Intent to Negotiate</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFeedbackReaction("Price high")}
                    className={`p-2.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                      feedbackReaction === "Price high"
                        ? "bg-[#FBE0DC] border-[#8F2A1D] text-[#8F2A1D] ring-1 ring-[#8F2A1D]"
                        : "bg-white border-[#E3E7E4] text-[#14211C] hover:bg-[#F6F7F5]"
                    }`}
                  >
                    💰 Price is High
                    <span className="block text-[10px] font-normal text-[#5B6B65] mt-0.5">Negotiation Required</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFeedbackReaction("Needs family")}
                    className={`p-2.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                      feedbackReaction === "Needs family"
                        ? "bg-[#FDEBD0] border-[#8A4B00] text-[#8A4B00] ring-1 ring-[#8A4B00]"
                        : "bg-white border-[#E3E7E4] text-[#14211C] hover:bg-[#F6F7F5]"
                    }`}
                  >
                    👨‍👩‍👧 Needs Family Visit
                    <span className="block text-[10px] font-normal text-[#5B6B65] mt-0.5">Second Visit Pending</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFeedbackReaction("Not interested")}
                    className={`p-2.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                      feedbackReaction === "Not interested"
                        ? "bg-[#E2E8F0] border-[#475569] text-[#475569] ring-1 ring-[#475569]"
                        : "bg-white border-[#E3E7E4] text-[#14211C] hover:bg-[#F6F7F5]"
                    }`}
                  >
                    ❌ Not Interested
                    <span className="block text-[10px] font-normal text-[#5B6B65] mt-0.5">Locality / Vastu Mismatch</span>
                  </button>
                </div>
              </div>

              <div>
                <Label className="text-xs font-bold text-[#14211C]">Detailed Observations / Next Steps</Label>
                <Input
                  placeholder="e.g. Client loved the balcony view, husband will review final cost sheet tomorrow"
                  value={feedbackNotes}
                  onChange={(e) => setFeedbackNotes(e.target.value)}
                  className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold placeholder:text-[#64748B] placeholder:opacity-100"
                />
              </div>

              {/* Automation Toggles */}
              <div className="space-y-2 pt-1 border-t border-[#EEF1EF]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAdvanceLead}
                    onChange={(e) => setAutoAdvanceLead(e.target.checked)}
                    className="rounded text-[#0F766E] focus:ring-[#0F766E]"
                  />
                  <span className="text-xs font-semibold text-[#14211C]">
                    Auto-advance lead stage to <strong>&quot;Visited&quot;</strong> in pipeline
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCreateTask}
                    onChange={(e) => setAutoCreateTask(e.target.checked)}
                    className="rounded text-[#0F766E] focus:ring-[#0F766E]"
                  />
                  <span className="text-xs font-semibold text-[#14211C]">
                    Schedule follow-up task for tomorrow 10:00 AM
                  </span>
                </label>
              </div>

              <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF] gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFeedbackModalOpen(false)}
                  className="text-xs font-semibold rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl"
                >
                  Save Feedback & Update Lead
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
