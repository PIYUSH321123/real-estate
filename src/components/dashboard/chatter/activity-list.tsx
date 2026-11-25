"use client"

import * as React from "react"
import {
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  User,
  Sparkles,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { CrmActivity, CrmActivityType } from "@/types/real-estate"
import { useAgentList } from "@/hooks/use-active-agent"

interface ActivityListProps {
  leadId: string
  activities: CrmActivity[]
  onActivityChanged: () => void
  currentAgentName: string
  onOpenScheduleDialog: () => void
}

export function ActivityList({
  leadId,
  activities,
  onActivityChanged,
  currentAgentName,
  onOpenScheduleDialog,
}: ActivityListProps) {
  const agents = useAgentList()

  // Mark Done State
  const [selectedActivity, setSelectedActivity] = React.useState<CrmActivity | null>(null)
  const [markDoneOpen, setMarkDoneOpen] = React.useState(false)
  const [outcomeNotes, setOutcomeNotes] = React.useState("")
  const [scheduleNextPrompt, setScheduleNextPrompt] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  // Consecutive Activity State
  const [nextType, setNextType] = React.useState<CrmActivityType>("Call")
  const [nextSummary, setNextSummary] = React.useState("")
  const [nextDueDate, setNextDueDate] = React.useState(
    new Date(Date.now() + 24 * 3600 * 1000).toISOString().split("T")[0]
  )

  // Toggle for completed activities
  const [showCompleted, setShowCompleted] = React.useState(false)

  // Helper for SLA Color Indicator
  const getActivitySla = (dueDateStr: string, status: string) => {
    if (status === "done") {
      return {
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        label: "Done",
        dotColor: "bg-emerald-500",
        isOverdue: false,
      }
    }

    const due = new Date(dueDateStr)
    const now = new Date()
    const todayStr = now.toISOString().split("T")[0]
    const dueStr = due.toISOString().split("T")[0]

    if (dueStr < todayStr) {
      return {
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        label: "Overdue",
        dotColor: "bg-rose-600",
        isOverdue: true,
      }
    } else if (dueStr === todayStr) {
      return {
        badge: "bg-amber-50 text-amber-800 border-amber-300",
        label: "Due today",
        dotColor: "bg-amber-500",
        isOverdue: false,
      }
    } else {
      return {
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        label: "Upcoming",
        dotColor: "bg-emerald-600",
        isOverdue: false,
      }
    }
  }

  const getTypeIcon = (type: CrmActivityType) => {
    switch (type) {
      case "Call":
        return <Phone className="size-3.5 text-blue-600" />
      case "Site Visit":
        return <MapPin className="size-3.5 text-emerald-600" />
      case "Send WhatsApp Brochure":
        return <MessageSquare className="size-3.5 text-[#25D366]" />
      case "Document Collection":
        return <FileText className="size-3.5 text-purple-600" />
      default:
        return <Calendar className="size-3.5 text-[#0F766E]" />
    }
  }

  const handleOpenMarkDone = (act: CrmActivity) => {
    setSelectedActivity(act)
    setOutcomeNotes("")
    setScheduleNextPrompt(false)
    setNextType(act.type === "Call" ? "Site Visit" : "Call")
    setNextSummary(
      act.type === "Call"
        ? "Follow-up site visit walkthrough"
        : "Post-visit feedback and payment discussion"
    )
    setNextDueDate(
      new Date(Date.now() + 24 * 3600 * 1000).toISOString().split("T")[0]
    )
    setMarkDoneOpen(true)
  }

  const handleConfirmMarkDone = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedActivity) return

    if (!outcomeNotes.trim()) {
      toast.error("Outcome notes required", {
        description: "Please specify what was discussed or decided.",
      })
      return
    }

    setIsSubmitting(true)

    try {
      const scheduleNextPayload = scheduleNextPrompt
        ? {
            type: nextType,
            summary: nextSummary.trim() || `Follow-up ${nextType}`,
            dueDate: `${nextDueDate}T11:00:00.000Z`,
          }
        : undefined

      const res = await fetch(`/api/activities/${selectedActivity.id}/mark-done`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedback: outcomeNotes.trim(),
          doneByName: currentAgentName,
          scheduleNext: scheduleNextPayload,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to complete activity")
      }

      toast.success(data.message || "Activity Completed", {
        description: scheduleNextPrompt
          ? `Next ${nextType} scheduled for ${nextDueDate}.`
          : "Activity log recorded to customer history.",
      })

      setMarkDoneOpen(false)
      onActivityChanged()
    } catch (err: any) {
      toast.error(err.message || "Failed to mark done")
    } finally {
      setIsSubmitting(false)
    }
  }

  const pendingActivities = activities.filter((a) => a.status === "pending")
  const completedActivities = activities.filter((a) => a.status === "done")

  return (
    <div className="space-y-4">
      {/* Activity Planning Header */}
      <div className="flex items-center justify-between border-b border-[#E3E7E4] pb-3">
        <div className="flex items-center gap-2">
          <Clock className="size-4 text-[#0F766E]" />
          <h3 className="font-bold text-sm text-[#14211C]">Planned Activities</h3>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0F766E]">
            {pendingActivities.length}
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={onOpenScheduleDialog}
          className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold h-8 px-3 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
        >
          <Plus className="size-3.5" />
          <span>Schedule Activity</span>
        </Button>
      </div>

      {/* Pending Activities List */}
      {pendingActivities.length === 0 ? (
        <div className="p-4 rounded-xl border border-dashed border-[#CCD4CE] bg-[#F6F7F5] text-center">
          <p className="text-xs text-[#5B6B65]">No pending activities for this lead.</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onOpenScheduleDialog}
            className="text-xs text-[#0F766E] font-semibold mt-1 hover:underline cursor-pointer"
          >
            + Schedule next follow-up action
          </Button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {pendingActivities.map((act) => {
            const sla = getActivitySla(act.dueDate, act.status)
            return (
              <div
                key={act.id}
                className="p-3 bg-white border border-[#E3E7E4] rounded-xl shadow-xs hover:border-[#CCD4CE] transition-all flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="size-6 rounded-lg bg-[#F6F7F5] border border-[#E3E7E4] flex items-center justify-center shrink-0">
                      {getTypeIcon(act.type)}
                    </div>
                    <div>
                      <span className="font-bold text-xs text-[#14211C]">
                        {act.type}
                      </span>
                      <span className="text-[11px] text-[#5B6B65] ml-2">
                        · Assigned to {act.assignedToName}
                      </span>
                    </div>
                  </div>

                  {/* Color Badge Indicator */}
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${sla.badge}`}
                  >
                    <span className={`size-1.5 rounded-full ${sla.dotColor}`} />
                    {sla.label}
                  </span>
                </div>

                <p className="text-xs text-[#14211C] leading-snug pl-8 font-medium">
                  {act.summary}
                </p>

                <div className="flex items-center justify-between pt-1 border-t border-[#F1F3F0] text-[11px] text-[#5B6B65]">
                  <span className="flex items-center gap-1">
                    <Calendar className="size-3 text-[#8A9993]" />
                    Due:{" "}
                    {new Date(act.dueDate).toLocaleDateString("en-IN", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenMarkDone(act)}
                    className="h-7 text-xs border-[#0F766E] text-[#0F766E] hover:bg-[#E3F2EF] font-bold px-2.5 rounded-md cursor-pointer flex items-center gap-1"
                  >
                    <CheckCircle2 className="size-3" />
                    <span>Mark Done</span>
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Completed Activities Collapsible */}
      {completedActivities.length > 0 && (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowCompleted(!showCompleted)}
            className="flex items-center justify-between w-full text-xs font-semibold text-[#5B6B65] hover:text-[#14211C] py-1 cursor-pointer"
          >
            <span>Completed Activities ({completedActivities.length})</span>
            {showCompleted ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>

          {showCompleted && (
            <div className="space-y-2 mt-2">
              {completedActivities.map((act) => (
                <div
                  key={act.id}
                  className="p-2.5 bg-[#FAFBF9] border border-[#EEF1EF] rounded-lg text-xs opacity-85"
                >
                  <div className="flex items-center justify-between text-[11px] text-[#5B6B65]">
                    <span className="flex items-center gap-1.5 font-semibold text-[#14211C]">
                      <CheckCircle2 className="size-3.5 text-emerald-600" />
                      {act.type} · {act.summary}
                    </span>
                    <span>
                      {act.doneAt ? new Date(act.doneAt).toLocaleDateString("en-IN") : "Done"}
                    </span>
                  </div>
                  {act.feedback && (
                    <div className="text-[11px] text-[#4A5551] mt-1 pl-5 italic">
                      &quot;{act.feedback}&quot; — <span className="font-medium">{act.doneByName}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mark Done & Consecutive Activity Popover Modal */}
      <Dialog open={markDoneOpen} onOpenChange={setMarkDoneOpen}>
        <DialogContent className="sm:max-w-[460px] bg-white border border-[#E3E7E4]">
          <form onSubmit={handleConfirmMarkDone}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-[#14211C] flex items-center gap-2">
                <CheckCircle2 className="size-4 text-emerald-600" />
                Mark Activity Done: {selectedActivity?.type}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Log call outcome or meeting notes for team visibility.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-3">
              <div className="space-y-1.5">
                <Label htmlFor="outcome-notes" className="text-xs font-bold text-[#14211C]">
                  Outcome / Call Notes *
                </Label>
                <Textarea
                  id="outcome-notes"
                  value={outcomeNotes}
                  onChange={(e) => setOutcomeNotes(e.target.value)}
                  placeholder="e.g. Client confirmed budget of ₹1.4 Cr and requested Sunday 11 AM site visit for Skyline Heights."
                  className="min-h-[80px] text-xs"
                  required
                />
              </div>

              {/* Consecutive Follow-up Activity Prompt */}
              <div className="p-3 bg-[#F1F8F6] border border-[#CCD4CE] rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0F766E] flex items-center gap-1.5">
                    <Sparkles className="size-3.5" />
                    Schedule next activity?
                  </span>
                  <input
                    type="checkbox"
                    id="schedule-next-toggle"
                    checked={scheduleNextPrompt}
                    onChange={(e) => setScheduleNextPrompt(e.target.checked)}
                    className="size-4 rounded text-[#0F766E] cursor-pointer"
                  />
                </div>

                {scheduleNextPrompt && (
                  <div className="space-y-2.5 pt-2 border-t border-[#D5E5E0]">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold text-[#14211C]">Next Activity Type</Label>
                        <Select
                          value={nextType}
                          onValueChange={(val) => setNextType(val as CrmActivityType)}
                        >
                          <SelectTrigger className="h-8 text-xs bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-white">
                            <SelectItem value="Call">Call</SelectItem>
                            <SelectItem value="Site Visit">Site Visit</SelectItem>
                            <SelectItem value="Send WhatsApp Brochure">Send WhatsApp Brochure</SelectItem>
                            <SelectItem value="Document Collection">Document Collection</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold text-[#14211C]">Due Date</Label>
                        <Input
                          type="date"
                          value={nextDueDate}
                          onChange={(e) => setNextDueDate(e.target.value)}
                          className="h-8 text-xs bg-white"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-[#14211C]">Next Summary</Label>
                      <Input
                        value={nextSummary}
                        onChange={(e) => setNextSummary(e.target.value)}
                        placeholder="e.g. Conduct walkthrough at Skyline Heights"
                        className="h-8 text-xs bg-white"
                        required
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMarkDoneOpen(false)}
                className="text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold cursor-pointer"
              >
                {scheduleNextPrompt ? "Complete & Schedule Next" : "Mark as Done"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
