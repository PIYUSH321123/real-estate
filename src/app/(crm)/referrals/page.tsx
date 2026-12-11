"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  Banknote,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  Plus,
  QrCode,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  User,
  Users,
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
import { useActiveAgent } from "@/hooks/use-active-agent"
import { Referral } from "@/types/real-estate"
import { toast } from "sonner"

export default function ReferralsPage() {
  const { referrals: storeReferrals, store } = useCrmStore()
  const activeAgent = useActiveAgent()

  const [referrals, setReferrals] = React.useState<Referral[]>(storeReferrals)
  const [isLoading, setIsLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [selectedReferrerPayout, setSelectedReferrerPayout] = React.useState<Referral | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  // Form states
  const [referrerName, setReferrerName] = React.useState("")
  const [relation, setRelation] = React.useState("Past Buyer")
  const [mobile, setMobile] = React.useState("")
  const [rewardAmount, setRewardAmount] = React.useState("")

  React.useEffect(() => {
    let active = true
    fetch("/api/referrals?limit=100", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || "Failed to load referrals")
        if (active && Array.isArray(data.referrals)) {
          store.referrals = data.referrals
          setReferrals(data.referrals)
          setLoadError(null)
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : "Failed to load referrals")
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [store])

  React.useEffect(() => {
    setReferrals(storeReferrals)
  }, [storeReferrals])

  // Statistics computed from DB records
  const totalReferredLeads = referrals.reduce((sum, r) => sum + r.leadsSent, 0)
  const totalClosedDeals = referrals.reduce((sum, r) => sum + r.closedDeals, 0)
  const conversionPct =
    totalReferredLeads > 0 ? Math.round((totalClosedDeals / totalReferredLeads) * 100) : 0
  const totalRewardsDue = referrals
    .filter((r) => r.rewardStatus === "Due")
    .reduce((sum, r) => sum + (parseFloat(r.rewardAmount.replace(/[^0-9.]/g, "")) || 0), 0)

  const handlePayReward = async (referrer: Referral) => {
    setIsSubmitting(true)
    const ok = await store.payReferralReward(referrer.id)
    setIsSubmitting(false)
    if (!ok) return

    setSelectedReferrerPayout(null)
    toast.success("Reward Payout Dispatched", {
      description: `Marked ${referrer.rewardAmount} payout settled for ${referrer.referrerName}.`,
    })
  }

  const handleAddReferrerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!referrerName.trim()) return

    setIsSubmitting(true)
    const created = await store.createReferral({
      referrerName: referrerName.trim(),
      relation,
      rewardAmount: rewardAmount || "₹0",
      rewardStatus: "No reward yet",
    })
    setIsSubmitting(false)
    if (!created) return

    setReferrerName("")
    setRewardAmount("")
    setDialogOpen(false)

    toast.success("Referrer Enrolled & Link Created", {
      description: `Generated unique referral link for ${created.referrerName}.`,
    })
  }

  const handleSendInvite = (refItem: Referral) => {
    const cleanPhone = mobile.replace(/\D/g, "")
    const refLink = `${process.env.NEXT_PUBLIC_APP_URL || ""}/r/${encodeURIComponent(refItem.referrerName.toLowerCase().replace(/[^a-z0-9]/g, "-"))}`
    const message = encodeURIComponent(
      `Hello ${refItem.referrerName}!\n\nHere is your personal referral link:\n\n👉 ${refLink}`
    )

    window.open(cleanPhone ? `https://wa.me/91${cleanPhone.slice(-10)}?text=${message}` : `https://wa.me/?text=${message}`, "_blank", "noopener,noreferrer")

    toast.success("Referral Invite Dispatched", {
      description: `Dispatched personalized WhatsApp sharing link to ${refItem.referrerName}.`,
    })
  }

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              Advocate Network
            </span>
            <span className="text-xs text-[#5B6B65]">
              · {isLoading ? "Loading..." : loadError ? "Sync error" : `${conversionPct}% Closure Conversion`}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Client &amp; Society Referrals
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Turn past buyers, society chairpersons, and financial advisors into continuous deal referral channels with automatic UPI incentives.
          </p>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 py-2 flex items-center gap-2 shadow-sm cursor-pointer h-9 text-xs">
              <Plus className="size-4" />
              <span>Enroll Referrer</span>
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[460px]">
            <form onSubmit={handleAddReferrerSubmit}>
              <DialogHeader>
                <DialogTitle className="text-lg font-bold text-[#14211C]">
                  Enroll New Referrer Partner
                </DialogTitle>
                <DialogDescription className="text-xs text-[#5B6B65]">
                  Issue a dedicated tracking link, digital business card QR, and milestone reward structure.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4 py-4 text-xs">
                <div className="grid gap-1.5">
                  <Label htmlFor="rName" className="text-xs font-semibold text-[#14211C]">
                    Referrer Full Name
                  </Label>
                  <Input
                    id="rName"
                    value={referrerName}
                    onChange={(e) => setReferrerName(e.target.value)}
                    placeholder="Referrer full name"
                    className="text-xs bg-white border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B]"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="rel" className="text-xs font-semibold text-[#14211C]">Relationship / Group</Label>
                    <Select value={relation} onValueChange={setRelation}>
                      <SelectTrigger id="rel" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="text-xs">
                        <SelectItem value="Past Buyer">Past Buyer</SelectItem>
                        <SelectItem value="Society Chairman">Society Chairman</SelectItem>
                        <SelectItem value="Chartered Accountant">Chartered Accountant (CA)</SelectItem>
                        <SelectItem value="Interior Designer Partner">Interior Designer Partner</SelectItem>
                        <SelectItem value="Corporate HR Lead">Corporate HR Lead</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="rMob" className="text-xs font-semibold text-[#14211C]">Mobile (WhatsApp)</Label>
                    <Input
                      id="rMob"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 98220..."
                      className="text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                    />
                  </div>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="rew" className="text-xs font-semibold text-[#14211C]">
                    Incentive Reward per Closed Booking
                  </Label>
                  <Select value={rewardAmount} onValueChange={setRewardAmount}>
                    <SelectTrigger id="rew" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="text-xs">
                      <SelectItem value="₹10,000">₹10,000 Flat UPI Payout (Standard)</SelectItem>
                      <SelectItem value="₹20,000">₹20,000 Flat UPI Payout (Premium/Society)</SelectItem>
                      <SelectItem value="₹25,000">₹25,000 Flat UPI Payout (Luxury Segment)</SelectItem>
                      <SelectItem value="10% Commission">10% of Brokerage Commission</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="submit"
                  className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2"
                >
                  Generate Referral Link &amp; QR
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* 3 KPI Cards matching Mockup Screen 19 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Referred Buyer Leads</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Users className="size-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#14211C] my-2">{totalReferredLeads}</div>
          <span className="text-xs text-[#0F766E] font-medium flex items-center gap-1">
            <TrendingUp className="size-3" />
            <span>Highest conversion intent of all channels</span>
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Closed Bookings from Referrals</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <CheckCircle2 className="size-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#0F766E] my-2">{totalClosedDeals}</div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
            {totalReferredLeads > 0 ? Math.round((totalClosedDeals / totalReferredLeads) * 100) : 0}% closure rate
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Rewards Due for Settlement</span>
            <div className="size-8 rounded-lg bg-[#FDEBD0] text-[#8A4B00] flex items-center justify-center">
              <Gift className="size-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#8A4B00] my-2">
            ₹{totalRewardsDue.toLocaleString("en-IN")}
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#FDEBD0] text-[#8A4B00]">
            {referrals.filter((r) => r.rewardStatus === "Due").length} payout pending approval
          </span>
        </Card>
      </div>

      {/* Main Grid: Referrers Ledger & Incentive Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Referrers Table */}
        <Card className="lg:col-span-2 p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="font-semibold text-base text-[#14211C]">Registered Referral Partners</h3>
                <p className="text-xs text-[#5B6B65]">Lead attribution and automatic reward settlement</p>
              </div>
              <span className="text-xs text-[#5B6B65]">{referrals.length} active partners</span>
            </div>

            <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-2.5 px-3 font-semibold">Referrer Advocate</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Leads Sent</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Closed Deals</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Reward Status</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {referrals.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-xs text-[#5B6B65]">
                        No referral partners enrolled yet. Click &quot;Enroll Referrer&quot; to add one.
                      </td>
                    </tr>
                  )}
                  {referrals.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F9FAF9] transition-colors">
                      <td className="py-3.5 px-3">
                        <div className="font-bold text-[#14211C]">{r.referrerName}</div>
                        <div className="text-[11px] text-[#5B6B65] mt-0.5">{r.relation}</div>
                      </td>

                      <td className="py-3.5 px-3 text-center text-[#14211C] font-semibold text-sm">
                        {r.leadsSent}
                      </td>

                      <td className="py-3.5 px-3 text-center text-[#0F766E] font-extrabold text-sm">
                        {r.closedDeals}
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            r.rewardStatus === "Paid"
                              ? "bg-[#E3F2EF] text-[#0B4F49]"
                              : r.rewardStatus === "Due"
                              ? "bg-[#FDEBD0] text-[#8A4B00]"
                              : "bg-[#F6F7F5] text-[#5B6B65]"
                          }`}
                        >
                          {r.rewardStatus === "Paid"
                            ? `Paid ${r.rewardAmount}`
                            : r.rewardStatus === "Due"
                            ? `Due ${r.rewardAmount}`
                            : "No reward yet"}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* If reward is Due: Pay Reward button */}
                          {r.rewardStatus === "Due" && (
                            <Button
                              size="sm"
                              onClick={() => handlePayReward(r)}
                              className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-7 px-2.5 font-semibold"
                            >
                              <Banknote className="size-3 mr-1" />
                              <span>Pay {r.rewardAmount}</span>
                            </Button>
                          )}

                          {/* WhatsApp Invite link */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSendInvite(r)}
                            className="text-[#0F766E] hover:bg-[#E3F2EF] text-xs h-7 px-2"
                            title="Share Link via WhatsApp"
                          >
                            <Send className="size-3 mr-1" />
                            <span>Share</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="text-xs text-[#5B6B65] mt-6 pt-3 border-t border-[#EEF1EF] flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-[#0F766E]" />
              <span>Referrers receive automatic WhatsApp notifications when their lead visits or books.</span>
            </div>
            <span className="font-semibold text-[#0F766E]">UPI Instant Payouts Active</span>
          </div>
        </Card>

        {/* Right 1 Col: Reward Rule matching Mockup Screen 19 */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="font-semibold text-base text-[#14211C] border-b border-[#EEF1EF] pb-3 mb-4">
              Referral Program Guidelines
            </h3>

            <div className="flex flex-col gap-3 text-xs">
              <div className="p-3 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg">
                <div className="font-bold text-[#0F766E] mb-1">Standard Incentive</div>
                <p className="text-[#14211C] leading-relaxed">
                  Fixed <strong>₹10,000 to ₹25,000 per closed deal</strong>, credited instantly via UPI upon developer booking token receipt.
                </p>
              </div>

              <div className="p-3 bg-[#F6F7F5] border border-[#E3E7E4] rounded-lg">
                <div className="font-bold text-[#14211C] mb-1">Personal QR &amp; Trackable Link</div>
                <p className="text-[#5B6B65] leading-relaxed">
                  Each partner receives a personalized link (`/r/...`). Any leads visiting via their link are permanently tagged to their profile.
                </p>
              </div>

              <div className="p-3 bg-[#F6F7F5] border border-[#E3E7E4] rounded-lg">
                <div className="font-bold text-[#14211C] mb-1">Society Chairman Program</div>
                <p className="text-[#5B6B65] leading-relaxed">
                  Housing societies receive complimentary club maintenance sponsorship when members refer 3+ closed sales per quarter.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-3 border-t border-[#EEF1EF]">
            <Button
              type="button"
              disabled={isSubmitting || isLoading}
              onClick={async () => {
                const dueItem = referrals.find((r) => r.rewardStatus === "Due")
                if (dueItem) {
                  await handlePayReward(dueItem)
                } else {
                  toast.info("All pending rewards are already settled!")
                }
              }}
              className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-semibold py-2 rounded-lg cursor-pointer shadow-xs"
            >
              <Banknote className="size-3.5 mr-1.5" />
              <span>Settle All Pending Rewards</span>
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}
