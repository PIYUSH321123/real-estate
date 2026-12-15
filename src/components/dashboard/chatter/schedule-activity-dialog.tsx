"use client"

import * as React from "react"
import { Calendar, Clock, Plus, User } from "lucide-react"
import { Button } from "@/components/ui/button"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { CrmActivityType } from "@/types/real-estate"
import { useAgentList } from "@/hooks/use-active-agent"

interface ScheduleActivityDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  leadId: string
  currentAgentName: string
  onScheduled: () => void
}

export function ScheduleActivityDialog({
  open,
  onOpenChange,
  leadId,
  currentAgentName,
  onScheduled,
}: ScheduleActivityDialogProps) {
  const agents = useAgentList()

  const [type, setType] = React.useState<CrmActivityType>("Call")
  const [summary, setSummary] = React.useState("")
  const [dueDate, setNextDueDate] = React.useState(
    () => new Date(Date.now() + 24 * 3600 * 1000).toISOString().split("T")[0]
  )
  const [dueTime, setDueTime] = React.useState("11:00")
  const [assignedTo, setAssignedTo] = React.useState(currentAgentName)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setAssignedTo(currentAgentName)
      if (!summary) {
        setSummary(type === "Call" ? "Follow-up phone discussion" : `Schedule ${type}`)
      }
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!summary.trim() || summary.trim().length < 3) {
      toast.error("Please enter a summary (minimum 3 characters)")
      return
    }

    setIsSubmitting(true)

    try {
      const fullDueDate = `${dueDate}T${dueTime || "11:00"}:00.000Z`
      const res = await fetch(`/api/leads/${leadId}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          summary: summary.trim(),
          dueDate: fullDueDate,
          assignedToName: assignedTo || currentAgentName,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to schedule activity")
      }

      toast.success("Activity Scheduled", {
        description: `${type} set for ${new Date(fullDueDate).toLocaleDateString("en-IN", { month: "short", day: "numeric" })}.`,
      })

      setSummary("")
      onOpenChange(false)
      onScheduled()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to schedule activity")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[460px] bg-white border border-[#E3E7E4]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#14211C] flex items-center gap-2">
              <Clock className="size-4 text-[#0F766E]" />
              Schedule Activity
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Plan consecutive follow-ups, calls, or site visits.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-[#14211C]">Activity Type</Label>
                <Select
                  value={type}
                  onValueChange={(val) => {
                    const next = val as CrmActivityType
                    setType(next)
                    if (next === "Call") setSummary("Follow-up phone discussion")
                    else if (next === "Site Visit") setSummary("Client property walkthrough")
                    else if (next === "Send WhatsApp Brochure") setSummary("Send project brochure & price sheet")
                    else if (next === "Document Collection") setSummary("Collect KYC documents & booking form")
                  }}
                >
                  <SelectTrigger className="h-9 text-xs bg-white">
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
                <Label className="text-xs font-bold text-[#14211C]">Assign To</Label>
                <Select value={assignedTo} onValueChange={setAssignedTo}>
                  <SelectTrigger className="h-9 text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    {agents.map((ag) => (
                      <SelectItem key={ag.name} value={ag.name}>
                        {ag.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="act-summary" className="text-xs font-bold text-[#14211C]">
                Summary / Action Required *
              </Label>
              <Input
                id="act-summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="e.g. Discuss down payment terms and confirm weekend cab"
                className="h-9 text-xs"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="act-date" className="text-xs font-bold text-[#14211C]">
                  Due Date
                </Label>
                <Input
                  id="act-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="act-time" className="text-xs font-bold text-[#14211C]">
                  Target Time
                </Label>
                <Input
                  id="act-time"
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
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
              Schedule Activity
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
