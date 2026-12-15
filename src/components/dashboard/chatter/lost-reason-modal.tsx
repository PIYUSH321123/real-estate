"use client"

import * as React from "react"
import { AlertTriangle, XCircle, Info } from "lucide-react"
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
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { LostReason } from "@/types/real-estate"

interface LostReasonModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirmLost: (reasonCode: string, reasonLabel: string, feedback: string) => Promise<void>
  leadName: string
}

export function LostReasonModal({
  open,
  onOpenChange,
  onConfirmLost,
  leadName,
}: LostReasonModalProps) {
  const [reasons, setReasons] = React.useState<LostReason[]>([])
  const [selectedReason, setSelectedReason] = React.useState("")
  const [feedback, setFeedback] = React.useState("")
  const [isLoading, setIsLoading] = React.useState(false)

  // Fetch lost reasons on mount
  React.useEffect(() => {
    async function fetchReasons() {
      try {
        const res = await fetch("/api/lost-reasons")
        const data = await res.json()
        if (data.lostReasons && Array.isArray(data.lostReasons)) {
          setReasons(data.lostReasons)
          if (data.lostReasons.length > 0 && !selectedReason) {
            setSelectedReason(data.lostReasons[0].code)
          }
        }
      } catch (err) {
        console.warn("Using fallback lost reasons", err)
      }
    }
    if (open) {
      fetchReasons()
    }
  }, [open, selectedReason])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedReason) {
      toast.error("Please select a primary lost reason")
      return
    }

    if (!feedback.trim() || feedback.trim().length < 10) {
      toast.error("Detailed feedback required", {
        description: "Please provide at least 10 characters explaining why the deal was lost.",
      })
      return
    }

    setIsLoading(true)
    try {
      const matched = reasons.find((r) => r.code === selectedReason)
      const label = matched ? matched.label : selectedReason

      await onConfirmLost(selectedReason, label, feedback.trim())
      onOpenChange(false)
      setFeedback("")
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to mark deal as lost")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] bg-white border border-[#E3E7E4]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#8F2A1D] flex items-center gap-2">
              <AlertTriangle className="size-4 text-[#8F2A1D]" />
              Mark Deal as Lost: {leadName}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Mandatory pipeline audit requirement. Capturing loss reasons helps marketing optimize campaigns and budget criteria.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-[#14211C]">
                Primary Lost Reason *
              </Label>
              <Select value={selectedReason} onValueChange={setSelectedReason}>
                <SelectTrigger className="h-9 text-xs bg-white">
                  <SelectValue placeholder="Select primary reason" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {reasons.map((r) => (
                    <SelectItem key={r.code} value={r.code}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lost-feedback" className="text-xs font-bold text-[#14211C]">
                Detailed Feedback &amp; Customer Context *
              </Label>
              <Textarea
                id="lost-feedback"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="e.g. Client purchased a resale 3BHK in Aundh for ₹1.15 Cr directly from relative. Decided against new launches due to immediate possession need."
                className="min-h-[100px] text-xs"
                required
              />
              <span className="text-[10px] text-[#8A9993]">
                Minimum 10 characters required ({feedback.trim().length}/10)
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2">
              <Info className="size-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Marking as Lost will archive active SLA alerts and record this outcome to the lead timeline.
              </span>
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
              disabled={isLoading || feedback.trim().length < 10}
              className="bg-[#8F2A1D] hover:bg-[#722117] text-white text-xs font-bold cursor-pointer"
            >
              Confirm Deal Lost
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
