"use client"

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { handleSmartCall } from "@/lib/utils/contact-actions"
import {
  ArrowLeft,
  LayoutDashboard,
  Mic,
  Phone,
  Radio,
  Settings,
  Sparkles,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useCrmStore } from "@/hooks/use-crm-store"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { toast } from "sonner"

export default function MobileAgentAppPage() {
  const router = useRouter()
  const { leads, followUps, siteVisits } = useCrmStore()
  const activeAgent = useActiveAgent()

  const dueTodayCount = followUps.filter((t) => t.status === "Due today" || t.status === "Overdue").length
  const overdueCount = followUps.filter((t) => t.status === "Overdue").length
  const hotLeadsCount = leads.filter((l) => l.heat === "Hot").length

  const [viewState, setViewState] = React.useState<"app" | "recording" | "review">("app")
  const [recordSeconds, setRecordSeconds] = React.useState(0)

  const handleStartVoiceNote = () => {
    setRecordSeconds(0)
    setViewState("recording")
  }

  // Timer simulation during voice note recording
  React.useEffect(() => {
    let interval: NodeJS.Timeout
    if (viewState === "recording") {
      interval = setInterval(() => {
        setRecordSeconds((s) => s + 1)
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [viewState])

  const handleStopAndSave = () => {
    setViewState("review")
  }

  const handleConfirmAll = async () => {
    if (upcomingVisit?.leadId) {
      const res = await fetch(`/api/leads/${encodeURIComponent(upcomingVisit.leadId)}/chatter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "system_log",
          channel: "internal",
          content: `Field Voice Note captured (${recordSeconds}s) by ${activeAgent.name || "Agent"} for site visit at ${upcomingVisit.propertyTitle}.`,
        }),
      })
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}))
        toast.error("Failed to save voice note", {
          description: payload.error || "Could not persist note to CRM.",
        })
        return
      }
      setViewState("app")
      toast.success("Voice Note Saved", {
        description: "Field voice note activity persisted to CRM lead chatter.",
      })
      return
    }
    setViewState("app")
    toast.info("Voice Note Recorded Locally", {
      description: "Schedule a site visit linked to a lead to attach voice notes to the CRM timeline.",
    })
  }

  const upcomingVisit = siteVisits[0] || null

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#ECEFED] min-h-screen text-[#14211C] flex flex-col items-center justify-center gap-6">
      {/* Shared Workspace Quick Links */}
      <div className="w-full max-w-2xl flex items-center justify-between text-xs text-[#5B6B65]">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E] hover:underline"
        >
          <LayoutDashboard className="size-3.5" />
          Dashboard
        </Link>
        <Link
          href="/settings"
          className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E] hover:underline"
        >
          <Settings className="size-3.5" />
          Settings
        </Link>
      </div>

      {/* Description header */}
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-bold text-[#14211C]">
          Agent Mobile App &amp; Field Voice Notes
        </h1>
        <p className="text-xs text-[#5B6B65] mt-1">
          Live field agent companion backed by PostgreSQL workspace records.
        </p>
      </div>

      {/* iPhone Device Frame Container (390 x 844 px) */}
      <div className="w-[390px] h-[820px] bg-white rounded-[44px] border-[10px] border-[#1F2937] shadow-2xl overflow-hidden flex flex-col relative">
        {/* Dynamic Island / Speaker Notch */}
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-28 h-4 bg-black rounded-full z-50 flex items-center justify-center">
          <div className="size-2 rounded-full bg-zinc-800 ml-auto mr-3" />
        </div>

        {/* SCREEN 1: AGENT APP */}
        {viewState === "app" && (
          <div className="flex-1 bg-[#F6F7F5] flex flex-col justify-between pt-10 pb-6 px-5 overflow-y-auto">
            <div>
              {/* Header */}
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#14211C]">
                    Good morning{activeAgent.firstName ? `, ${activeAgent.firstName}` : ""}
                  </h2>
                  <p className="text-xs text-[#5B6B65]">Field Sales Companion</p>
                </div>
                <div className="size-9 rounded-full bg-[#0F766E] text-white flex items-center justify-center font-bold text-xs">
                  {activeAgent.initials || "AG"}
                </div>
              </div>

              {/* 2 Top KPIs from PostgreSQL */}
              <div className="grid grid-cols-2 gap-3 mb-5">
                <div className="p-3.5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
                  <div className="text-xs text-[#5B6B65] font-medium">Due today</div>
                  <div className="text-2xl font-black text-[#14211C] my-0.5">{dueTodayCount}</div>
                  <span className="text-[10px] font-semibold text-[#8F2A1D] bg-[#FBE0DC] px-2 py-0.5 rounded-full">
                    {overdueCount} overdue
                  </span>
                </div>
                <div className="p-3.5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
                  <div className="text-xs text-[#5B6B65] font-medium">Hot leads</div>
                  <div className="text-2xl font-black text-[#0F766E] my-0.5">{hotLeadsCount}</div>
                  <span className="text-[10px] font-semibold text-[#0B4F49] bg-[#E3F2EF] px-2 py-0.5 rounded-full">
                    Active pipeline
                  </span>
                </div>
              </div>

              {/* Today's Schedule Cards */}
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#14211C] uppercase tracking-wide">
                  Field Schedule
                </span>
                <span className="text-[11px] text-[#0F766E] font-semibold">{siteVisits.length} visit(s)</span>
              </div>

              <div className="flex flex-col gap-3">
                {siteVisits.length === 0 ? (
                  <div className="p-5 bg-white border border-dashed border-[#CBD5E1] rounded-2xl text-center text-xs text-[#5B6B65]">
                    No site visits scheduled yet. Visits booked in CRM will appear here automatically.
                  </div>
                ) : (
                  siteVisits.slice(0, 3).map((v) => (
                    <div key={v.id} className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-bold text-sm text-[#14211C]">{v.leadName}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
                          {v.time}
                        </span>
                      </div>
                      <div className="text-xs text-[#5B6B65] mb-3">
                        {v.locality || "Locality"} · {v.propertyTitle}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            v.leadMobile &&
                            handleSmartCall({
                              phone: v.leadMobile,
                              leadId: v.leadId,
                              navigate: (path) => router.push(path),
                            })
                          }
                          className="flex-1 bg-[#F6F7F5] hover:bg-[#EEF1EF] text-[#14211C] text-xs h-8 border border-[#E3E7E4]"
                        >
                          <Phone className="size-3.5 mr-1 text-[#0F766E]" />
                          Call now
                        </Button>
                        <Button
                          size="sm"
                          onClick={handleStartVoiceNote}
                          className="flex-1 bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-8 shadow-xs"
                        >
                          <Mic className="size-3.5 mr-1" />
                          Voice note
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Floating Action Button simulation */}
            <div className="pt-3">
              <Button
                onClick={handleStartVoiceNote}
                className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold py-3 rounded-2xl shadow-md flex items-center justify-center gap-2"
              >
                <Mic className="size-4" />
                <span>Record Post-Visit Voice Note</span>
              </Button>
            </div>
          </div>
        )}

        {/* SCREEN 2: VOICE NOTE RECORDER (Mockup Screen 22) */}
        {viewState === "recording" && (
          <div className="flex-1 bg-[#FAF9F5] flex flex-col justify-between pt-12 pb-8 px-6 text-center">
            <div>
              <div className="flex items-center justify-between mb-6">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setViewState("app")}
                  className="text-xs text-[#5B6B65]"
                >
                  <ArrowLeft className="size-4 mr-1" />
                  Back
                </Button>
                <span className="text-xs font-bold text-[#0F766E] bg-[#E3F2EF] px-2.5 py-1 rounded-full flex items-center gap-1.5">
                  <Radio className="size-3 animate-pulse text-[#0F766E]" />
                  Hindi detected
                </span>
              </div>

              <h2 className="text-xl font-black text-[#14211C]">Voice note</h2>
              <p className="text-xs font-semibold text-[#5B6B65] mt-1">
                {upcomingVisit ? `Post-visit note for ${upcomingVisit.leadName}` : "Record post-visit summary"}
              </p>
              <p className="text-[11px] text-[#0F766E] mt-0.5">
                Speak in Hindi, Marathi or English
              </p>

              {/* Big Waveform Pulse animation & Timer */}
              <div className="my-10 flex flex-col items-center justify-center">
                <div className="size-28 rounded-full bg-[#E3F2EF] border-4 border-[#0F766E] flex items-center justify-center shadow-lg relative">
                  <div className="absolute inset-0 rounded-full border-4 border-[#0F766E] animate-ping opacity-30" />
                  <Mic className="size-12 text-[#0F766E]" />
                </div>
                <div className="text-4xl font-black text-[#14211C] mt-6 tracking-tight">
                  0:{recordSeconds < 10 ? `0${recordSeconds}` : recordSeconds}
                </div>
              </div>

              <div className="p-3.5 bg-white border border-[#E3E7E4] rounded-2xl text-xs text-[#5B6B65] leading-relaxed shadow-xs text-left">
                💡 <strong>Voice guidance:</strong> Mention client budget, preferred area, upcoming visit date, and any specific concerns.
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                onClick={() => setViewState("app")}
                className="flex-1 border-[#E3E7E4] text-[#14211C] text-xs h-12 rounded-2xl"
              >
                Cancel
              </Button>
              <Button
                onClick={handleStopAndSave}
                className="flex-1 bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold text-xs h-12 rounded-2xl shadow-sm"
              >
                Stop and save
              </Button>
            </div>
          </div>
        )}

        {/* SCREEN 3: VOICE REVIEW & CONFIRM (Mockup Screen 23) */}
        {viewState === "review" && (
          <div className="flex-1 bg-[#F6F7F5] flex flex-col justify-between pt-10 pb-6 px-5 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between mb-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setViewState("app")}
                  className="text-xs text-[#5B6B65]"
                >
                  <ArrowLeft className="size-4 mr-1" />
                  Back
                </Button>
                <h2 className="text-base font-extrabold text-[#14211C]">
                  Review and confirm
                </h2>
                <div className="w-10" />
              </div>

              {/* AI Transcript Summary */}
              <div className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs mb-3">
                <div className="flex items-center gap-1.5 text-[#0F766E] font-bold text-xs mb-1.5">
                  <Sparkles className="size-3.5" />
                  AI Visit Summary
                </div>
                <p className="text-xs text-[#5B6B65] leading-relaxed">
                  Voice note captured ({recordSeconds}s). Connect your AI speech pipeline in Settings to auto-extract budget, locality preferences, and tasks.
                </p>
              </div>
            </div>

            {/* Confirm Actions */}
            <div className="flex items-center gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => setViewState("recording")}
                className="flex-1 border-[#E3E7E4] text-[#14211C] text-xs h-11 rounded-2xl"
              >
                Edit
              </Button>
              <Button
                onClick={handleConfirmAll}
                className="flex-1 bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold text-xs h-11 rounded-2xl shadow-sm"
              >
                Confirm all
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
