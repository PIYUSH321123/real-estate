"use client"

import * as React from "react"
import { useParams, useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Delete,
  FileText,
  Headphones,
  History,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneCall,
  PhoneForwarded,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Play,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Timer,
  User,
  UserCheck,
  Volume2,
  VolumeX,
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
import { FollowUpTask, Lead } from "@/types/real-estate"
import { evaluateComplianceGate } from "@/lib/services/compliance-gate"
import { toE164 } from "@/lib/utils/phone-normalize"
import { toast } from "sonner"

interface CallRecord {
  id: string
  callerName: string
  callerPhone: string
  time: string
  duration: string
  type: "inbound" | "outbound" | "missed"
  status: "Completed" | "Missed" | "Callback"
  outcome: string
  aiSummary: string
  hasRecording: boolean
}

export default function CallsHubPage() {
  const params = useParams()
  const router = useRouter()
  const companySlug = (Array.isArray(params.company) ? params.company[0] : params.company) || (process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG || "")

  const { followUps, leads, calls, properties, numberRoutes, store } = useCrmStore()
  const activeAgent = useActiveAgent()

  // Dialler State
  const [dialledNumber, setDialledNumber] = React.useState("")
  const [selectedLeadForCall, setSelectedLeadForCall] = React.useState<Lead | null>(null)

  React.useEffect(() => {
    if (typeof window === "undefined") return
    const qs = new URLSearchParams(window.location.search)
    const phoneParam = qs.get("phone")
    const leadIdParam = qs.get("leadId")
    if (!phoneParam && !leadIdParam) return
    const timer = window.setTimeout(() => {
      if (phoneParam) setDialledNumber(phoneParam)
      if (leadIdParam) {
        const found = leads.find((l) => l.id === leadIdParam)
        if (found) setSelectedLeadForCall(found)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [leads])

  // Active Call State
  const [callActive, setCallActive] = React.useState(false)
  const [callStatus, setCallStatus] = React.useState<"ringing" | "connected" | "ended">("ringing")
  const [callDuration, setCallDuration] = React.useState(0)
  const [isMuted, setIsMuted] = React.useState(false)
  const [isSpeakerOn, setIsSpeakerOn] = React.useState(true)

  // Call Outcome Modal State
  const [outcomeModalOpen, setOutcomeModalOpen] = React.useState(false)
  const [callOutcome, setCallOutcome] = React.useState<"Site Visit Booked" | "Interested" | "Busy / Callback" | "Not Interested">("Site Visit Booked")
  const [callNotes, setCallNotes] = React.useState("")
  const [autoScheduleVisit, setAutoScheduleVisit] = React.useState(true)

  // Audio Player State
  const [playingCallId, setPlayingCallId] = React.useState<string | null>(null)
  const [playbackProgress, setPlaybackProgress] = React.useState(0)

  // Live Call History backed by PostgreSQL
  const [localCalls, setLocalCalls] = React.useState<CallRecord[]>([])

  const callHistory: CallRecord[] = React.useMemo(() => {
    const dbRecords: CallRecord[] = calls.map((c) => ({
      id: c.id,
      callerName: c.callerName || c.callerNumber || "Caller",
      callerPhone: c.callerNumber,
      time: new Date(c.time).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }),
      duration: c.duration,
      type: c.status === "Missed" ? "missed" : "outbound",
      status: c.status === "Missed" ? "Missed" : "Completed",
      outcome: c.autoAction || c.status,
      aiSummary: c.summary || "No call summary logged yet.",
      hasRecording: Boolean(c.aiAnalyzed),
    }))
    return [...localCalls, ...dbRecords]
  }, [calls, localCalls])

  // Call Queue from Follow-Ups
  const callQueue = React.useMemo(() => {
    return followUps.filter((task) => task.taskType === "call" || task.task.toLowerCase().includes("call"))
  }, [followUps])

  // Active call duration counter
  React.useEffect(() => {
    let timer: NodeJS.Timeout
    if (callActive && callStatus === "connected") {
      timer = setInterval(() => {
        setCallDuration((prev) => prev + 1)
      }, 1000)
    }
    return () => clearInterval(timer)
  }, [callActive, callStatus])

  // Keypad Press Handler
  const handleKeypadPress = (val: string) => {
    setDialledNumber((prev) => prev + val)
  }

  // Backspace Keypad
  const handleBackspace = () => {
    setDialledNumber((prev) => prev.slice(0, -1))
  }

  // Start Call Handler
  const handleStartCall = (phone?: string, lead?: Lead) => {
    const targetPhone = phone || dialledNumber
    if (!targetPhone) {
      toast.error("Please enter a phone number to dial")
      return
    }

    // Evaluate TRAI TCCCPR & DPDP Compliance Gatekeeper
    const cleanDigits = targetPhone.replace(/[^0-9]/g, "")
    const e164 = cleanDigits.startsWith("91") && cleanDigits.length > 10
      ? `+${cleanDigits}`
      : `+91${cleanDigits.slice(-10)}`

    const targetLead =
      lead || leads.find((l) => toE164(l.mobile) === e164 || l.mobile.includes(cleanDigits.slice(-8)));

    const dndSummary = targetLead?.complianceSummary?.dnd;
    const compliance = evaluateComplianceGate({
      channel: "voice",
      purpose: "service",
      phoneNumber: e164,
      tenantId: store.currentUser?.companyId || "workspace",
      leadId: targetLead?.id,
      dndResult: dndSummary
        ? {
            isDnd: dndSummary.dndStatus === "Listed",
            lookupFailed: dndSummary.dndStatus === "Unknown",
            source: dndSummary.source || "internal_db",
            reason: dndSummary.reason,
            externalChecked: dndSummary.ndncRegistryState !== "Not checked",
          }
        : undefined,
    })

    if (compliance.decision === "blocked") {
      toast.error("Call Blocked by Compliance Gatekeeper", {
        description: `${compliance.reason} (TRAI TCCCPR Enforcement). Gate audit log recorded.`,
      })
      return
    }

    if (compliance.decision === "deferred") {
      toast.warning("Call Deferred by Compliance Gatekeeper", {
        description: `${compliance.reason}. Permitted calling window is 09:00 - 21:00 IST.`,
      })
      return
    }

    setDialledNumber(targetPhone)
    if (lead) {
      setSelectedLeadForCall(lead)
    } else {
      const match = leads.find((l) => l.mobile.includes(targetPhone.slice(-8)))
      setSelectedLeadForCall(match || null)
    }

    setCallActive(true)
    setCallStatus("ringing")
    setCallDuration(0)
    setIsMuted(false)

    // Simulate ring -> connect after 2 seconds
    setTimeout(() => {
      setCallStatus("connected")
      toast.success("Call Connected via Cloud PBX", {
        description: `Connected to ${lead?.name || targetPhone} on compliant 140-series route (${compliance.routeSeries || "140XXXX"}).`,
      })
    }, 2000)
  }

  // End Call Handler
  const handleEndCall = () => {
    setCallStatus("ended")
    setCallActive(false)

    // Open outcome logging dialog
    setOutcomeModalOpen(true)
  }

  // Save Call Outcome
  const handleSaveOutcome = async (e: React.FormEvent) => {
    e.preventDefault()

    const clientTitle = selectedLeadForCall?.name || dialledNumber || "Client"
    const durationStr = `${Math.floor(callDuration / 60)}m ${callDuration % 60}s`

    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: selectedLeadForCall?.id,
          phone: dialledNumber,
          outcome: callOutcome,
          notes: callNotes,
          duration: durationStr,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error("Failed to log call outcome", { description: payload.error || "Please try again." })
        return
      }
      await store.syncFromServer(true)

      if (selectedLeadForCall && autoScheduleVisit && callOutcome === "Site Visit Booked" && properties[0]) {
        const defaultProp = properties[0]
        await store.moveLeadStage(selectedLeadForCall.id, "Site visit scheduled", activeAgent.name)
        await store.createSiteVisit({
          leadId: selectedLeadForCall.id,
          leadName: selectedLeadForCall.name,
          leadMobile: selectedLeadForCall.mobile,
          propertyId: defaultProp.id,
          propertyTitle: defaultProp.title,
          locality: selectedLeadForCall.locality || defaultProp.locality,
          date: new Date().toISOString().split("T")[0],
          time: "11:30 AM",
          status: "Confirmed",
          agentName: activeAgent.name || "Unassigned",
        })
      }

      setOutcomeModalOpen(false)
      setCallNotes("")
      setCallDuration(0)
      setSelectedLeadForCall(null)

      toast.success("Call Outcome Logged", {
        description: `Logged outcome "${callOutcome}" and updated CRM history.`,
      })
    } catch {
      toast.error("Network error while logging call")
    }
  }

  // Simulate audio recording playback
  const handleTogglePlayback = (callId: string) => {
    if (playingCallId === callId) {
      setPlayingCallId(null)
      setPlaybackProgress(0)
      return
    }

    setPlayingCallId(callId)
    setPlaybackProgress(10)
    const interval = setInterval(() => {
      setPlaybackProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval)
          setPlayingCallId(null)
          return 0
        }
        return prev + 15
      })
    }, 600)
  }

  // Format seconds to mm:ss
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              Calls &amp; Cloud Telephony Dialler
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
              <span className="size-2 rounded-full bg-[#10B981] animate-pulse" />
              PBX Line Active
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            1-tap browser click-to-call, automated call recording, AI conversation summarization, and missed-call WhatsApp triggers.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Button
            variant="outline"
            onClick={() => router.push(`/ai-voice`)}
            className="border-[#0F766E] text-[#0F766E] hover:bg-[#E3F2EF] text-xs font-bold rounded-xl h-11 px-3 flex items-center gap-1.5 shadow-2xs"
          >
            <Sparkles className="size-4" />
            <span>AI Voice Agent &amp; Scripts</span>
          </Button>

          {/* Assigned Virtual Number Card */}
          <div className="px-3.5 py-2 rounded-xl bg-white border border-[#E3E7E4] shadow-2xs flex items-center gap-3">
            <div className="size-8 rounded-lg bg-[#0F766E] text-white flex items-center justify-center font-bold text-xs">
              <PhoneCall className="size-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5B6B65] block">
                Cloud Tracking Line
              </span>
              <span className="text-xs font-black text-[#14211C]">
                {numberRoutes[0]?.displayNumber || numberRoutes[0]?.number || "No active line"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Telecalling Performance KPI Scorecards (Computed from DB) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Calls Logged</span>
            <PhoneOutgoing className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#14211C] mt-2">
            {callHistory.length} Calls
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Agent: {activeAgent.name || "All"}
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Connected Rate</span>
            <UserCheck className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#0F766E] mt-2">
            {callHistory.length > 0
              ? `${Math.round((callHistory.filter((c) => c.status === "Completed").length / callHistory.length) * 100)}%`
              : "—"}
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            {callHistory.filter((c) => c.status === "Completed").length} Connected discussions
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Missed Calls</span>
            <Timer className="size-4 text-[#D97706]" />
          </div>
          <div className="text-2xl font-black text-[#D97706] mt-2">
            {callHistory.filter((c) => c.status === "Missed").length}
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Follow-up queue tracked
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Visits Converted</span>
            <Calendar className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#14211C] mt-2">
            {callHistory.filter((c) => c.outcome.toLowerCase().includes("visit")).length} Bookings
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Agreed during phone call
          </span>
        </Card>
      </div>

      {/* 3. Floating Active Call State Bar (When call is in progress) */}
      {callActive && (
        <Card className="p-4 bg-gradient-to-r from-[#0F2F2A] to-[#17564D] text-white border-0 rounded-2xl shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in-50 duration-200">
          <div className="flex items-center gap-3.5">
            <div className="size-11 rounded-xl bg-[#0F766E] text-white flex items-center justify-center font-bold text-sm ring-4 ring-white/10 animate-pulse">
              <PhoneCall className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-white">
                  {selectedLeadForCall?.name || dialledNumber}
                </span>
                <span className="text-xs text-[#99C7BE]">({dialledNumber})</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.2 rounded-full ${
                    callStatus === "connected"
                      ? "bg-[#10B981] text-white"
                      : "bg-[#F59E0B] text-black"
                  }`}
                >
                  {callStatus === "connected" ? `In-Call · ${formatTime(callDuration)}` : "Ringing..."}
                </span>
              </div>
              <p className="text-xs text-[#CFE3DE] mt-0.5">
                {selectedLeadForCall
                  ? `Inquiring for ${selectedLeadForCall.bhk} in ${selectedLeadForCall.locality} (Budget: ${selectedLeadForCall.budgetDisplay})`
                  : "Direct PBX Cloud Call"}
              </p>
            </div>
          </div>

          {/* In-Call Controls */}
          <div className="flex items-center gap-2.5 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => setIsMuted(!isMuted)}
              title={isMuted ? "Unmute" : "Mute"}
              className={`size-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isMuted ? "bg-red-500 text-white" : "bg-white/10 hover:bg-white/20 text-white"
              }`}
            >
              {isMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>

            <button
              type="button"
              onClick={() => setIsSpeakerOn(!isSpeakerOn)}
              title={isSpeakerOn ? "Speaker Off" : "Speaker On"}
              className={`size-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isSpeakerOn ? "bg-white/20 text-white" : "bg-white/10 text-white/70"
              }`}
            >
              {isSpeakerOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </button>

            <Button
              onClick={handleEndCall}
              className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs h-9 px-4 rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <PhoneOff className="size-4" />
              <span>End Call</span>
            </Button>
          </div>
        </Card>
      )}

      {/* 4. Main Grid: Virtual Dialler & Queue (Left) + Call History & AI Transcripts (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN (4 cols): Virtual Dialpad + Priority Call Queue */}
        <div className="lg:col-span-4 space-y-6">
          {/* Virtual Dialpad Keypad */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#EEF1EF]">
              <h3 className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
                <Smartphone className="size-4 text-[#0F766E]" />
                <span>Virtual Dialpad</span>
              </h3>
              <span className="text-[10px] font-bold text-[#0F766E] bg-[#E6F4F1] px-2 py-0.5 rounded-full">
                HD Audio
              </span>
            </div>

            {/* Dialled Number Display */}
            <div className="relative">
              <Input
                value={dialledNumber}
                onChange={(e) => setDialledNumber(e.target.value)}
                placeholder="+91 Phone number..."
                className="h-11 px-3 text-sm font-bold bg-[#F6F7F5] border-[#D1D5DB] text-[#14211C] tracking-wide placeholder:text-[#64748B] placeholder:opacity-100"
              />
              {dialledNumber && (
                <button
                  type="button"
                  onClick={handleBackspace}
                  className="absolute right-3 top-3 text-[#5B6B65] hover:text-[#14211C] cursor-pointer"
                >
                  <Delete className="size-4" />
                </button>
              )}
            </div>

            {/* Numeric Keypad Grid */}
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { num: "1", sub: "" },
                { num: "2", sub: "ABC" },
                { num: "3", sub: "DEF" },
                { num: "4", sub: "GHI" },
                { num: "5", sub: "JKL" },
                { num: "6", sub: "MNO" },
                { num: "7", sub: "PQRS" },
                { num: "8", sub: "TUV" },
                { num: "9", sub: "WXYZ" },
                { num: "*", sub: "" },
                { num: "0", sub: "+" },
                { num: "#", sub: "" },
              ].map((key) => (
                <button
                  key={key.num}
                  type="button"
                  onClick={() => handleKeypadPress(key.num)}
                  className="p-2.5 rounded-xl border border-[#E3E7E4] bg-white hover:bg-[#E6F4F1] active:bg-[#0F766E] active:text-white transition-all cursor-pointer flex flex-col items-center justify-center shadow-2xs group"
                >
                  <span className="font-extrabold text-base text-[#14211C] group-active:text-white">
                    {key.num}
                  </span>
                  {key.sub && (
                    <span className="text-[9px] text-[#5B6B65] group-active:text-white/80">
                      {key.sub}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Direct Call Trigger */}
            <Button
              onClick={() => handleStartCall()}
              disabled={callActive || !dialledNumber}
              className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold h-10 rounded-xl flex items-center justify-center gap-2 shadow-xs cursor-pointer"
            >
              <Phone className="size-4" />
              <span>Dial Number Now</span>
            </Button>
          </Card>

          {/* Priority Call Queue from Tasks */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#EEF1EF]">
              <h3 className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
                <Clock className="size-4 text-[#0F766E]" />
                <span>Pending Call Queue</span>
              </h3>
              <span className="text-[10px] font-bold text-[#D97706] bg-[#FEF3C7] px-2 py-0.5 rounded-full">
                {callQueue.length} Callbacks
              </span>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {callQueue.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#5B6B65]">
                  No pending callback tasks in your queue!
                </div>
              ) : (
                callQueue.map((task) => (
                  <div
                    key={task.id}
                    className="p-3 rounded-xl border border-[#E3E7E4] bg-[#F6F7F5] hover:border-[#0F766E]/40 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#14211C] truncate">
                        {task.leadName}
                      </div>
                      <div className="text-[11px] text-[#5B6B65] truncate mt-0.5">
                        {task.task}
                      </div>
                      <span className="text-[10px] font-bold text-[#0F766E] block mt-1">
                        {task.leadMobile || "No phone on file"}
                      </span>
                    </div>

                    <Button
                      size="sm"
                      disabled={!task.leadMobile}
                      onClick={() => task.leadMobile && handleStartCall(task.leadMobile)}
                      className="bg-[#0F766E] hover:bg-[#0d655e] text-white size-8 p-0 rounded-lg shrink-0 cursor-pointer shadow-2xs"
                      title={task.leadMobile ? "Call Client" : "Phone number unavailable"}
                    >
                      <Phone className="size-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* RIGHT COLUMN (8 cols): Call History & AI Conversation Intelligence */}
        <div className="lg:col-span-8 space-y-6">
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-3 border-b border-[#EEF1EF] gap-2 mb-4">
              <div>
                <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
                  <History className="size-4 text-[#0F766E]" />
                  <span>Call History &amp; AI Intelligence</span>
                </h3>
                <p className="text-xs text-[#5B6B65] mt-0.5">
                  Virtual PBX recordings automatically transcribed and summarized with sentiment scoring.
                </p>
              </div>

              <span className="text-xs font-bold text-[#0F766E] bg-[#E6F4F1] px-3 py-1 rounded-full">
                AI Transcription V2
              </span>
            </div>

            {/* Call History List */}
            <div className="space-y-4">
              {callHistory.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-[#CBD5E1] rounded-xl bg-[#F6F7F5]">
                  <PhoneCall className="size-8 text-[#8A9993] mx-auto mb-2" />
                  <p className="text-sm font-bold text-[#14211C]">No calls logged yet</p>
                  <p className="text-xs text-[#5B6B65] mt-1">
                    Select a lead or dial a consented number on the left to place a call and record outcomes, or configure Twilio in{" "}
                    <a href="/settings/setup" className="text-[#0F766E] font-semibold underline">
                      Setup Checklist
                    </a>.
                  </p>
                </div>
              ) : null}
              {callHistory.map((call) => {
                const isPlaying = playingCallId === call.id

                return (
                  <div
                    key={call.id}
                    className="p-4 rounded-xl border border-[#E3E7E4] bg-white hover:border-[#0F766E]/40 transition-all space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                      <div className="flex items-center gap-3">
                        <div
                          className={`size-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                            call.type === "inbound"
                              ? "bg-[#E6F4F1] text-[#0F766E]"
                              : call.type === "missed"
                              ? "bg-[#FEF3C7] text-[#D97706]"
                              : "bg-[#0F2F2A] text-white"
                          }`}
                        >
                          {call.type === "inbound" ? (
                            <PhoneIncoming className="size-4" />
                          ) : call.type === "missed" ? (
                            <PhoneMissed className="size-4" />
                          ) : (
                            <PhoneOutgoing className="size-4" />
                          )}
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-[#14211C]">
                              {call.callerName}
                            </span>
                            <span className="text-xs text-[#5B6B65]">·</span>
                            <span className="text-xs text-[#5B6B65] font-medium">
                              {call.callerPhone}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#5B6B65] flex items-center gap-2 mt-0.5">
                            <span>{call.time}</span>
                            <span>·</span>
                            <span className="font-semibold text-[#14211C]">
                              Duration: {call.duration}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Outcome Pill */}
                      <span className="self-start sm:self-auto text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
                        {call.outcome}
                      </span>
                    </div>

                    {/* AI Call Summary Box */}
                    <div className="p-3 bg-[#F6F7F5] rounded-xl border border-[#E3E7E4] space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#0F766E]">
                        <span className="flex items-center gap-1">
                          <Sparkles className="size-3" />
                          AI Conversation Summary
                        </span>
                        <span className="text-[#5B6B65] font-normal text-[10px]">
                          Status: {call.status || "Logged"}
                        </span>
                      </div>
                      <p className="text-xs text-[#14211C] leading-relaxed">
                        {call.aiSummary}
                      </p>
                    </div>

                    {/* Audio Player Scrubber (If Recording Available) */}
                    {call.hasRecording && (
                      <div className="p-2.5 bg-white rounded-xl border border-[#E3E7E4] flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleTogglePlayback(call.id)}
                          className="size-8 rounded-lg bg-[#0F766E] text-white flex items-center justify-center cursor-pointer hover:bg-[#0d655e] transition-colors shrink-0 shadow-2xs"
                        >
                          {isPlaying ? (
                            <Pause className="size-3.5 fill-current" />
                          ) : (
                            <Play className="size-3.5 fill-current ml-0.5" />
                          )}
                        </button>

                        <div className="flex-1">
                          <div className="flex justify-between items-center text-[10px] text-[#5B6B65] mb-1">
                            <span>{isPlaying ? "Playing recording..." : "Call Audio Recording"}</span>
                            <span>{isPlaying ? `${playbackProgress}%` : call.duration}</span>
                          </div>
                          {/* Simulated Waveform Progress Bar */}
                          <div className="w-full bg-[#E3E7E4] h-1.5 rounded-full overflow-hidden">
                            <div
                              className="bg-[#0F766E] h-full rounded-full transition-all duration-300"
                              style={{ width: `${isPlaying ? playbackProgress : 0}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </Card>
        </div>
      </div>

      {/* 5. Call Outcome & Post-Call Action Modal */}
      <Dialog open={outcomeModalOpen} onOpenChange={setOutcomeModalOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#14211C]">
              Log Call Outcome &amp; Next Action
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Capture client reaction for {selectedLeadForCall?.name || dialledNumber} to automatically update pipeline stages.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveOutcome} className="space-y-4 text-xs mt-2">
            <div>
              <Label className="text-xs font-bold text-[#14211C] mb-1.5 block">
                Call Outcome
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCallOutcome("Site Visit Booked")}
                  className={`p-2.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                    callOutcome === "Site Visit Booked"
                      ? "bg-[#E6F4F1] border-[#0F766E] text-[#0F766E] ring-1 ring-[#0F766E]"
                      : "bg-white border-[#E3E7E4] text-[#14211C] hover:bg-[#F6F7F5]"
                  }`}
                >
                  🏡 Site Visit Booked
                  <span className="block text-[10px] font-normal text-[#5B6B65] mt-0.5">Walkthrough Confirmed</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCallOutcome("Interested")}
                  className={`p-2.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                    callOutcome === "Interested"
                      ? "bg-[#E6F4F1] border-[#0F766E] text-[#0F766E] ring-1 ring-[#0F766E]"
                      : "bg-white border-[#E3E7E4] text-[#14211C] hover:bg-[#F6F7F5]"
                  }`}
                >
                  👍 Interested Buyer
                  <span className="block text-[10px] font-normal text-[#5B6B65] mt-0.5">Send Brochure &amp; Quotes</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCallOutcome("Busy / Callback")}
                  className={`p-2.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                    callOutcome === "Busy / Callback"
                      ? "bg-[#FEF3C7] border-[#D97706] text-[#92400E] ring-1 ring-[#D97706]"
                      : "bg-white border-[#E3E7E4] text-[#14211C] hover:bg-[#F6F7F5]"
                  }`}
                >
                  ⏳ Busy / Call Later
                  <span className="block text-[10px] font-normal text-[#5B6B65] mt-0.5">Schedule Callback Task</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCallOutcome("Not Interested")}
                  className={`p-2.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                    callOutcome === "Not Interested"
                      ? "bg-[#E2E8F0] border-[#475569] text-[#475569] ring-1 ring-[#475569]"
                      : "bg-white border-[#E3E7E4] text-[#14211C] hover:bg-[#F6F7F5]"
                  }`}
                >
                  ❌ Not Interested
                  <span className="block text-[10px] font-normal text-[#5B6B65] mt-0.5">Budget / Location Mismatch</span>
                </button>
              </div>
            </div>

            <div>
              <Label className="text-xs font-bold text-[#14211C]">Call Discussion Notes</Label>
              <Input
                placeholder="e.g. Client requested 3 BHK on higher floor with 2 covered car parks"
                value={callNotes}
                onChange={(e) => setCallNotes(e.target.value)}
                className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold placeholder:text-[#64748B] placeholder:opacity-100"
              />
            </div>

            {callOutcome === "Site Visit Booked" && (
              <div className="p-3 rounded-xl bg-[#E6F4F1] border border-[#0F766E]/20 text-[11px] text-[#0B4F49]">
                <CheckCircle2 className="size-4 text-[#0F766E] inline mr-1 -mt-0.5" />
                Will automatically advance lead stage to <strong>&quot;Site visit scheduled&quot;</strong> and book inspection for Saturday 11:30 AM.
              </div>
            )}

            <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF] gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOutcomeModalOpen(false)}
                className="text-xs font-semibold rounded-xl"
              >
                Skip Notes
              </Button>
              <Button
                type="submit"
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl"
              >
                Save Outcome &amp; Sync CRM
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
