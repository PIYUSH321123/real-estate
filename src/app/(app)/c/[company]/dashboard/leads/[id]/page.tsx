"use client"

import * as React from "react"
import { useParams, useRouter } from "next/navigation"
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  Flame,
  Home,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Send,
  Sparkles,
  Tag,
  User,
  Users,
  XCircle,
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
import { toast } from "sonner"
import { gharsetuStore } from "@/lib/mock/store"
import {
  ALL_LEAD_STAGES,
  ChatterMessage,
  CrmActivity,
  Lead,
  LeadStage,
  Property,
} from "@/types/real-estate"
import { useActiveAgent, useAgentList } from "@/hooks/use-active-agent"
import { ActivityList } from "@/components/dashboard/chatter/activity-list"
import { ScheduleActivityDialog } from "@/components/dashboard/chatter/schedule-activity-dialog"
import { LeadChatter } from "@/components/dashboard/chatter/lead-chatter"
import { LostReasonModal } from "@/components/dashboard/chatter/lost-reason-modal"

export default function LeadDetailPage() {
  const params = useParams()
  const router = useRouter()
  const companySlug =
    (Array.isArray(params.company) ? params.company[0] : params.company) || "demo"
  const leadId = (Array.isArray(params.id) ? params.id[0] : params.id) || "lead-3"

  const activeAgent = useActiveAgent()
  const agents = useAgentList()

  // Subscribe to store updates
  const [storeTick, setStoreTick] = React.useState(0)
  React.useEffect(() => {
    return gharsetuStore.subscribe(() => {
      setStoreTick((t) => t + 1)
    })
  }, [])

  // Find lead by ID
  const lead: Lead | null = React.useMemo(() => {
    return (
      gharsetuStore.leads.find((l) => l.id === leadId) || null
    )
  }, [leadId, storeTick])

  // Chatter & Activities State
  const [activities, setActivities] = React.useState<CrmActivity[]>([])
  const [chatterMessages, setChatterMessages] = React.useState<ChatterMessage[]>([])
  const [scheduleDialogOpen, setScheduleDialogOpen] = React.useState(false)
  const [lostModalOpen, setLostModalOpen] = React.useState(false)

  // Fetch / Sync Activities & Chatter
  const refreshChatterAndActivities = React.useCallback(() => {
    if (!lead) return
    const acts = gharsetuStore.getCrmActivitiesForLead(lead.id)
    const chats = gharsetuStore.getChatterForLead(lead.id)
    setActivities([...acts])
    setChatterMessages([...chats])
  }, [lead?.id])

  React.useEffect(() => {
    refreshChatterAndActivities()
  }, [refreshChatterAndActivities, storeTick])

  // AI Next Action
  const [executedAction, setExecutedAction] = React.useState(false)
  const handleDoItForMe = () => {
    if (!lead) return
    setExecutedAction(true)
    gharsetuStore.addChatterMessage({
      leadId: lead.id,
      type: "system_log",
      channel: "system",
      content: `AI Action Executed by ${activeAgent.name}: Sent 2 loan partner options and dispatched AC cab pickup for Saturday 11:00 AM.`,
      authorName: activeAgent.name,
    })
    toast.success("AI Action Executed Successfully", {
      description: "Dispatched loan partner options and calendar invite on WhatsApp.",
    })
    refreshChatterAndActivities()
  }

  // Handle Stage Change
  const handleStageSelect = async (newStage: LeadStage) => {
    if (!lead) return
    if (newStage === lead.status) return

    if (newStage === "Lost") {
      setLostModalOpen(true)
      return
    }

    try {
      const res = await fetch(`/api/leads/${lead.id}/stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newStage,
          actorName: activeAgent.name,
          actorRole: activeAgent.role,
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to update stage")

      toast.success(`Stage Updated: ${newStage}`, {
        description: `Lead moved from ${lead.status} to ${newStage}.`,
      })
      refreshChatterAndActivities()
    } catch (err: any) {
      toast.error(err.message || "Failed to update stage")
    }
  }

  // Handle Lost Confirmation from Modal
  const handleConfirmLost = async (reasonCode: string, reasonLabel: string, feedback: string) => {
    if (!lead) return
    const res = await fetch(`/api/leads/${lead.id}/stage`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        newStage: "Lost",
        actorName: activeAgent.name,
        actorRole: activeAgent.role,
        lostReason: reasonLabel,
        lostFeedback: feedback,
      }),
    })

    const data = await res.json()
    if (!res.ok) throw new Error(data.error || "Failed to mark deal as lost")

    toast.success("Deal Marked as Lost", {
      description: `Reason recorded: ${reasonLabel}`,
    })
    refreshChatterAndActivities()
  }

  // Matched Properties for left column
  const matchedProperties = React.useMemo(() => {
    return gharsetuStore.properties.slice(0, 2)
  }, [storeTick])

  // Primary stages excluding Lost
  const pipelineStages: LeadStage[] = [
    "New",
    "Contacted",
    "Qualified",
    "Site visit scheduled",
    "Visited",
    "Negotiation",
    "Booking",
    "Won",
  ]

  if (!lead) {
    return (
      <div className="flex-1 p-6 md:p-12 bg-[#F6F7F5] min-h-screen flex flex-col items-center justify-center text-center">
        <div className="size-16 rounded-full bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center mb-4">
          <User className="size-8" />
        </div>
        <h2 className="text-xl font-bold text-[#14211C]">Lead Not Found</h2>
        <p className="text-xs text-[#5B6B65] mt-1 mb-6 max-w-sm">
          The requested lead does not exist in your pipeline or may have been cleared.
        </p>
        <Button
          onClick={() => router.push(`/c/${companySlug}/dashboard/leads`)}
          className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl px-5 py-2.5 shadow-sm cursor-pointer"
        >
          <ArrowLeft className="size-4 mr-2" />
          <span>Back to Leads Pipeline</span>
        </Button>
      </div>
    )
  }

  return (
    <div className="flex-1 p-4 sm:p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-5">
      {/* ================= TOP NAVIGATION BAR ================= */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-2xl border border-[#E3E7E4] shadow-xs">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(`/c/${companySlug}/dashboard/leads`)}
            className="text-[#5B6B65] hover:text-[#14211C] p-2 rounded-lg cursor-pointer"
          >
            <ArrowLeft className="size-4" />
          </Button>

          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#14211C]">
                {lead.name}
              </h1>
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${lead.status === "Won"
                    ? "bg-emerald-100 text-emerald-800"
                    : lead.status === "Lost"
                      ? "bg-rose-100 text-rose-800"
                      : "bg-[#E3F2EF] text-[#0B4F49]"
                  }`}
              >
                {lead.status}
              </span>
              <span className="text-xs text-[#5B6B65]">· Lead #{lead.id}</span>
            </div>
            <p className="text-xs text-[#5B6B65] mt-0.5 flex items-center gap-2">
              <span>Assigned: <strong className="text-[#14211C]">{lead.assignedAgent}</strong></span>
              <span>· Phone: <strong className="text-[#14211C]">{lead.mobile}</strong></span>
              <span>· Source: <strong>{lead.source}</strong></span>
            </p>
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setScheduleDialogOpen(true)}
            className="border-[#0F766E] text-[#0F766E] hover:bg-[#E3F2EF] text-xs font-bold h-9 px-3 rounded-lg cursor-pointer flex items-center gap-1.5"
          >
            <Plus className="size-3.5" />
            <span>Schedule Activity</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="border-[#CCD4CE] text-[#14211C] hover:bg-[#F1F3F0] text-xs font-bold h-9 px-3 rounded-lg cursor-pointer flex items-center gap-1.5"
            onClick={() => window.open(`tel:${lead.mobile}`, "_self")}
          >
            <Phone className="size-3.5 text-blue-600" />
            <span>Call</span>
          </Button>

          <Button
            size="sm"
            className="bg-[#25D366] hover:bg-[#20ba5a] text-white text-xs font-bold h-9 px-3 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
            onClick={() =>
              window.open(`https://wa.me/${lead.mobile.replace(/\D/g, "")}`, "_blank")
            }
          >
            <MessageSquare className="size-3.5" />
            <span>WhatsApp</span>
          </Button>
        </div>
      </div>

      {/* ================= INTERACTIVE STAGE PROGRESSION BAR ================= */}
      <div className="bg-white p-3 rounded-2xl border border-[#E3E7E4] shadow-xs flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 flex-1 min-w-[680px]">
          {pipelineStages.map((stg, idx) => {
            const currentIdx = pipelineStages.indexOf(lead.status as LeadStage)
            const isCompleted = currentIdx >= idx
            const isCurrent = lead.status === stg

            return (
              <button
                key={stg}
                type="button"
                onClick={() => handleStageSelect(stg)}
                className={`flex-1 py-2 px-2 text-center text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${isCurrent
                    ? "bg-[#0F766E] text-white shadow-xs"
                    : isCompleted
                      ? "bg-[#E3F2EF] text-[#0B4F49] hover:bg-[#D4EBE7]"
                      : "bg-[#F6F7F5] text-[#5B6B65] hover:bg-[#EEF1EF] hover:text-[#14211C]"
                  }`}
              >
                {isCompleted && !isCurrent && <CheckCircle2 className="size-3 text-[#0F766E]" />}
                <span className="truncate">{stg}</span>
              </button>
            )
          })}
        </div>

        {/* Dedicated Lost Stage Button */}
        <button
          type="button"
          onClick={() => handleStageSelect("Lost")}
          className={`py-2 px-3 text-xs font-bold rounded-lg transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${lead.status === "Lost"
              ? "bg-[#8F2A1D] text-white shadow-xs"
              : "border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100"
            }`}
        >
          <XCircle className="size-3.5" />
          <span>Lost</span>
        </button>
      </div>

      {/* ================= TWO-COLUMN MAIN WORKSPACE ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ================= LEFT COLUMN: 60% (7 cols on lg) ================= */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* 1. Customer Preferences & Details Card */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <h2 className="font-bold text-sm text-[#14211C] flex items-center gap-2">
                <User className="size-4 text-[#0F766E]" />
                Customer Requirement &amp; Preferences
              </h2>
              <span className="text-[11px] font-semibold text-[#5B6B65]">
                MahaRERA Verified Enquiry
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">BHK Configuration</span>
                <span className="font-bold text-[#14211C] text-sm mt-0.5 block">
                  {lead.bhk}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Budget Target</span>
                <span className="font-bold text-[#0F766E] text-sm mt-0.5 block">
                  {lead.budgetDisplay}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Preferred Locality</span>
                <span className="font-bold text-[#14211C] text-sm mt-0.5 block">
                  {lead.locality}, Pune
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Possession Horizon</span>
                <span className="font-semibold text-[#14211C] mt-0.5 block">
                  Ready Possession / 6 Mo
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Purchase Intent</span>
                <span className="font-semibold text-[#14211C] mt-0.5 block">
                  Self-Use Family Home
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Financing Method</span>
                <span className="font-semibold text-[#14211C] mt-0.5 block">
                  Bank Home Loan (HDFC)
                </span>
              </div>
            </div>

            {/* Tags Strip */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <Tag className="size-3.5 text-[#8A9993]" />
              <span className="text-[11px] font-semibold text-[#5B6B65]">Tags:</span>
              {(lead.tags && lead.tags.length > 0 ? lead.tags : ["Wakad IT Corridor", "High Intent"]).map(
                (tag) => (
                  <span
                    key={tag}
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]"
                  >
                    {tag}
                  </span>
                )
              )}
            </div>

            {/* Lost Reason Display if deal is marked Lost */}
            {lead.status === "Lost" && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-rose-800">
                  <XCircle className="size-4 text-rose-600" />
                  Deal Marked Lost: {lead.lostReason || "Unspecified Reason"}
                </div>
                {lead.lostFeedback && (
                  <p className="text-rose-700 italic pl-5">
                    &quot;{lead.lostFeedback}&quot;
                  </p>
                )}
              </div>
            )}
          </Card>

          {/* 2. Property Interests & Shortlisted Project Matches */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <h2 className="font-bold text-sm text-[#14211C] flex items-center gap-2">
                <Home className="size-4 text-[#0F766E]" />
                Property Interests &amp; Verified Inventory Matches
              </h2>
              <span className="text-[11px] font-bold text-[#0F766E]">
                {matchedProperties.length} Units Shortlisted
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {matchedProperties.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl border border-[#E3E7E4] bg-[#FAFBF9] hover:border-[#CCD4CE] transition-all flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
                        94% Match
                      </span>
                      <span className="text-xs font-extrabold text-[#0F766E]">
                        {p.priceDisplay}
                      </span>
                    </div>

                    <h3 className="font-bold text-xs text-[#14211C] mt-1.5">{p.title}</h3>
                    <p className="text-[11px] text-[#5B6B65]">
                      {p.bhk} · {p.locality} · {p.status}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#EEF1EF]">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        toast.success(`Brochure link generated for ${p.title}`, {
                          description: "Copied WhatsApp shareable link to clipboard.",
                        })
                      }
                      className="flex-1 h-7 text-[11px] font-semibold border-[#CCD4CE] hover:bg-white"
                    >
                      Share PDF
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setScheduleDialogOpen(true)}
                      className="flex-1 h-7 text-[11px] font-semibold bg-[#0F766E] text-white hover:bg-[#0d655e]"
                    >
                      Book Visit
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* 3. AI Scoring & Next Best Action */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <h2 className="font-bold text-sm text-[#14211C] flex items-center gap-2">
                <Sparkles className="size-4 text-[#0F766E]" />
                AI Lead Qualification &amp; Scoring
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FBE0DC] text-[#8F2A1D]">
                <Flame className="size-3.5 fill-current" />
                {lead.heat}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-3xl sm:text-4xl font-black text-[#14211C]">
                {lead.score}
                <span className="text-xs font-normal text-[#8A9993]">/100</span>
              </div>
              <p className="text-xs text-[#5B6B65] leading-relaxed">
                {lead.scoreReason ||
                  "High conversion propensity: Viewed brochure within 4 minutes, pre-sanctioned HDFC bank loan, and matches 3 ready inventory units in Baner."}
              </p>
            </div>

            <div className="p-3.5 bg-[#F1F8F6] rounded-xl border border-[#CCD4CE] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-[#0F766E] uppercase tracking-wider flex items-center gap-1">
                  <Zap className="size-3 text-[#0F766E]" />
                  Next Best Action
                </div>
                <p className="text-xs font-semibold text-[#14211C] mt-0.5">
                  {lead.nextBestAction || "Send 2 loan partner options and confirm Saturday 11 AM visit"}
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleDoItForMe}
                disabled={executedAction}
                className={`text-xs font-bold shrink-0 cursor-pointer ${executedAction
                    ? "bg-[#E3F2EF] text-[#0B4F49]"
                    : "bg-[#0F766E] hover:bg-[#0d655e] text-white shadow-xs"
                  }`}
              >
                {executedAction ? (
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                    Action Dispatched
                  </span>
                ) : (
                  "Do it for me"
                )}
              </Button>
            </div>
          </Card>
        </div>

        {/* ================= RIGHT COLUMN: 40% (5 cols on lg) ================= */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Activity Planning & List Panel */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
            <ActivityList
              leadId={lead.id}
              activities={activities}
              onActivityChanged={refreshChatterAndActivities}
              currentAgentName={activeAgent.name}
              onOpenScheduleDialog={() => setScheduleDialogOpen(true)}
            />
          </Card>

          {/* Unified Chatter & Customer Activity Stream */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
            <LeadChatter
              lead={lead}
              messages={chatterMessages}
              onMessageSent={refreshChatterAndActivities}
              currentAgentName={activeAgent.name}
            />
          </Card>
        </div>
      </div>

      {/* ================= MODALS ================= */}
      <ScheduleActivityDialog
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        leadId={lead.id}
        currentAgentName={activeAgent.name}
        onScheduled={refreshChatterAndActivities}
      />

      <LostReasonModal
        open={lostModalOpen}
        onOpenChange={setLostModalOpen}
        onConfirmLost={handleConfirmLost}
        leadName={lead.name}
      />
    </div>
  )
}
