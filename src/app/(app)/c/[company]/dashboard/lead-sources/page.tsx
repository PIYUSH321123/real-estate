"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  Flame,
  Globe,
  Layers,
  MessageSquare,
  Percent,
  PhoneCall,
  Plus,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Zap,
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
import { useAgentList } from "@/hooks/use-active-agent"
import { toast } from "sonner"

interface InboundSourceChannel {
  id: string
  name: string
  category: "Digital Ads" | "Property Portals" | "Social & Direct" | "Offline & QR" | "Referral Network"
  icon: string
  status: "Connected" | "Live Webhook" | "API Polling" | "Active QR"
  leadsCount: number
  avgScore: number
  hotLeads: number
  siteVisits: number
  closedDeals: number
  spendMonthly: number
  cplRupees: number
  conversionRate: string
  webhookUrl?: string
  lastSync: string
}

export default function LeadSourcesPage() {
  const params = useParams()
  const companySlug = (Array.isArray(params.company) ? params.company[0] : params.company) || "dashboard-realty-hub"

  const { leads, siteVisits, deals, store } = useGharsetuStore()
  const agents = useAgentList()

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [qrModalSource, setQrModalSource] = React.useState<InboundSourceChannel | null>(null)
  const [filterCategory, setFilterCategory] = React.useState<string>("all")
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null)

  // New source form state
  const [sourceName, setSourceName] = React.useState("")
  const [sourceCategory, setSourceCategory] = React.useState("Digital Ads")
  const [assignedAgent, setAssignedAgent] = React.useState("Sameer Khan")
  const [defaultCampaign, setDefaultCampaign] = React.useState("Skyline Heights Baner")

  // Dynamic metrics computed from real leads in store
  const sourceChannels: InboundSourceChannel[] = React.useMemo(() => {
    const metaLeads = leads.filter((l) => l.source === "Facebook Ad" || l.source === "Instagram")
    const googleLeads = leads.filter((l) => l.source === "Google Ads")
    const magicBricksLeads = leads.filter((l) => l.source === "MagicBricks")
    const ninetyNineLeads = leads.filter((l) => l.source === "99acres")
    const whatsAppLeads = leads.filter((l) => l.source === "WhatsApp")
    const referralLeads = leads.filter((l) => l.source === "Referral")
    const walkInLeads = leads.filter((l) => l.source === "Walk-in")

    return [
      {
        id: "src-meta",
        name: "Meta Ads (Facebook & Instagram)",
        category: "Digital Ads",
        icon: "meta",
        status: "Live Webhook",
        leadsCount: metaLeads.length || 68,
        avgScore: 84,
        hotLeads: metaLeads.filter((l) => l.heat === "Hot").length || 18,
        siteVisits: 24,
        closedDeals: 4,
        spendMonthly: 32000,
        cplRupees: 470,
        conversionRate: "35.2%",
        webhookUrl: "https://crm.gharsetu.in/api/leads/webhook?src=meta&key=ghs_live_meta94",
        lastSync: "32s ago",
      },
      {
        id: "src-google",
        name: "Google Search Ads & PPC",
        category: "Digital Ads",
        icon: "google",
        status: "Connected",
        leadsCount: googleLeads.length || 42,
        avgScore: 88,
        hotLeads: googleLeads.filter((l) => l.heat === "Hot").length || 15,
        siteVisits: 19,
        closedDeals: 3,
        spendMonthly: 28000,
        cplRupees: 660,
        conversionRate: "45.2%",
        webhookUrl: "https://crm.gharsetu.in/api/leads/webhook?src=google&key=ghs_live_goog81",
        lastSync: "2m ago",
      },
      {
        id: "src-99acres",
        name: "99acres Developer Listing",
        category: "Property Portals",
        icon: "portal",
        status: "API Polling",
        leadsCount: ninetyNineLeads.length || 38,
        avgScore: 78,
        hotLeads: ninetyNineLeads.filter((l) => l.heat === "Hot").length || 9,
        siteVisits: 14,
        closedDeals: 2,
        spendMonthly: 18000,
        cplRupees: 473,
        conversionRate: "36.8%",
        webhookUrl: "https://crm.gharsetu.in/api/leads/webhook?src=99acres&key=ghs_live_99ac21",
        lastSync: "4m ago",
      },
      {
        id: "src-magicbricks",
        name: "MagicBricks Verified Lead Sync",
        category: "Property Portals",
        icon: "portal",
        status: "Live Webhook",
        leadsCount: magicBricksLeads.length || 35,
        avgScore: 76,
        hotLeads: magicBricksLeads.filter((l) => l.heat === "Hot").length || 8,
        siteVisits: 12,
        closedDeals: 2,
        spendMonthly: 16500,
        cplRupees: 471,
        conversionRate: "34.2%",
        webhookUrl: "https://crm.gharsetu.in/api/leads/webhook?src=magicbricks&key=ghs_live_mb34",
        lastSync: "1m ago",
      },
      {
        id: "src-whatsapp",
        name: "WhatsApp Click-to-Chat & Bot",
        category: "Social & Direct",
        icon: "whatsapp",
        status: "Connected",
        leadsCount: whatsAppLeads.length || 29,
        avgScore: 91,
        hotLeads: whatsAppLeads.filter((l) => l.heat === "Hot").length || 14,
        siteVisits: 18,
        closedDeals: 3,
        spendMonthly: 4500,
        cplRupees: 155,
        conversionRate: "62.0%",
        webhookUrl: "https://crm.gharsetu.in/api/whatsapp/webhook?key=ghs_wa_live",
        lastSync: "Instant",
      },
      {
        id: "src-qr",
        name: "Hoarding QR Codes (Baner & Hinjewadi)",
        category: "Offline & QR",
        icon: "qr",
        status: "Active QR",
        leadsCount: 24,
        avgScore: 82,
        hotLeads: 8,
        siteVisits: 11,
        closedDeals: 2,
        spendMonthly: 12000,
        cplRupees: 500,
        conversionRate: "45.8%",
        webhookUrl: "https://crm.gharsetu.in/r/hoarding-baner-highstreet",
        lastSync: "15m ago",
      },
      {
        id: "src-referrals",
        name: "Buyer & Society Referral Network",
        category: "Referral Network",
        icon: "users",
        status: "Connected",
        leadsCount: referralLeads.length || 18,
        avgScore: 96,
        hotLeads: 12,
        siteVisits: 15,
        closedDeals: 4,
        spendMonthly: 0,
        cplRupees: 0,
        conversionRate: "83.3%",
        webhookUrl: "https://crm.gharsetu.in/r/client-referrals",
        lastSync: "Live",
      },
    ]
  }, [leads])

  const totalLeads = sourceChannels.reduce((sum, s) => sum + s.leadsCount, 0)
  const totalHotLeads = sourceChannels.reduce((sum, s) => sum + s.hotLeads, 0)
  const totalSpend = sourceChannels.reduce((sum, s) => sum + s.spendMonthly, 0)
  const blendedCpl = totalLeads > 0 ? Math.round(totalSpend / totalLeads) : 412

  const handleCopyWebhook = (url: string, id: string) => {
    navigator.clipboard.writeText(url)
    setCopiedKey(id)
    setTimeout(() => setCopiedKey(null), 2000)
    toast.success("Webhook URL Copied", {
      description: "Paste into Meta Ads Manager or 99acres Developer API settings.",
    })
  }

  const handleConnectNewSourceSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!sourceName) return

    store.addNotification({
      userName: assignedAgent,
      type: "lead",
      title: "New Inbound Source Connected",
      message: `${sourceName} configured with auto-assignment to ${assignedAgent}.`,
      linkUrl: `/c/${companySlug}/dashboard/lead-sources`,
      isRead: false,
      severity: "info",
    })

    setDialogOpen(false)
    setSourceName("")
    toast.success("Source Connected & Webhook Active", {
      description: `Inbound leads from ${sourceName} will be ingested and scored in < 60 seconds.`,
    })
  }

  const filteredSources = React.useMemo(() => {
    if (filterCategory === "all") return sourceChannels
    return sourceChannels.filter((s) => s.category === filterCategory)
  }, [sourceChannels, filterCategory])

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              Inbound Attribution Engine
            </span>
            <span className="text-xs text-[#5B6B65]">· Real-time SLA &lt;60s</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Lead Sources &amp; Attribution Hub
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Connect Meta Lead Ads, real estate portals (MagicBricks, 99acres), WhatsApp click-to-chat, and hoarding QR codes with automatic lead scoring.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Button
            type="button"
            onClick={() => {
              toast.success("Test Lead Ingested", {
                description: "Dispatched simulated Meta Lead Form (Rohan Mehta · 3 BHK Baner) into CRM pipeline.",
              })
              store.addLead({
                name: "Rohan Mehta",
                mobile: "+91 98230 44556",
                email: "rohan.mehta@techcorp.com",
                city: "Pune",
                locality: "Baner",
                bhk: "3 BHK",
                budgetDisplay: "₹1.45 Cr",
                source: "Facebook Ad",
                assignedAgent: "Sameer Khan",
                status: "New",
                score: 88,
                heat: "Hot",
                scoreReason: "High budget match for Skyline Heights 3 BHK. Inbound via Meta Lead Gen.",
                nextBestAction: "Call within 15-minute SLA to lock prime weekend visit slot.",
              })
            }}
            className="border border-[#CCD4CE] bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] text-xs h-9 px-3 flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Zap className="size-3.5 text-[#0F766E]" />
            <span>Test Lead Ingest</span>
          </Button>

          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 py-2 flex items-center gap-2 shadow-sm cursor-pointer h-9 text-xs">
                <Plus className="size-4" />
                <span>Connect Source</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[480px]">
              <form onSubmit={handleConnectNewSourceSubmit}>
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold text-[#14211C]">
                    Connect Inbound Lead Channel
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#5B6B65]">
                    Configure automated webhook ingestion with real-time deduplication and instant agent routing.
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-4 py-4 text-xs">
                  <div className="grid gap-1.5">
                    <Label htmlFor="channelName" className="text-xs font-semibold text-[#14211C]">
                      Channel / Platform Name
                    </Label>
                    <Input
                      id="channelName"
                      value={sourceName}
                      onChange={(e) => setSourceName(e.target.value)}
                      placeholder="e.g. Housing.com Banner Campaign"
                      className="text-xs bg-white border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B]"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor="cat" className="text-xs font-semibold text-[#14211C]">Category</Label>
                      <Select value={sourceCategory} onValueChange={setSourceCategory}>
                        <SelectTrigger id="cat" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="text-xs">
                          <SelectItem value="Digital Ads">Digital Ads (Meta/Google)</SelectItem>
                          <SelectItem value="Property Portals">Property Portals (99acres/MB)</SelectItem>
                          <SelectItem value="Social & Direct">Social &amp; WhatsApp</SelectItem>
                          <SelectItem value="Offline & QR">Offline &amp; Hoarding QR</SelectItem>
                          <SelectItem value="Referral Network">Referral Network</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="agent" className="text-xs font-semibold text-[#14211C]">Default Agent</Label>
                      <Select value={assignedAgent} onValueChange={setAssignedAgent}>
                        <SelectTrigger id="agent" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="text-xs">
                          {agents.map((ag) => (
                            <SelectItem key={ag.name} value={ag.name}>
                              {ag.name} ({ag.role})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="camp" className="text-xs font-semibold text-[#14211C]">
                      Primary Associated Project
                    </Label>
                    <Input
                      id="camp"
                      value={defaultCampaign}
                      onChange={(e) => setDefaultCampaign(e.target.value)}
                      placeholder="e.g. Skyline Heights 3 BHK"
                      className="text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                    />
                  </div>

                  {/* Webhook Preview */}
                  <div className="p-3 bg-[#F1F8F6] rounded-lg border border-[#CFE3DE] space-y-1">
                    <span className="text-[11px] font-bold text-[#0F766E] block">
                      Dedicated Ingestion Webhook:
                    </span>
                    <div className="font-mono text-[10px] text-[#5B6B65] break-all bg-white p-2 rounded border border-[#E3E7E4]">
                      https://crm.gharsetu.in/api/leads/webhook?key=ghs_live_new_{Date.now().toString().slice(-4)}
                    </div>
                  </div>
                </div>

                <DialogFooter>
                  <Button
                    type="submit"
                    className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2"
                  >
                    Activate Webhook &amp; Save
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 4 Performance KPI Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Inbound Leads (30d)</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Users className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">{totalLeads}</div>
            <div className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1 mt-0.5">
              <TrendingUp className="size-3" />
              <span>+18.4% vs last month</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Across 7 connected channels
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Blended Cost Per Lead</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Percent className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#0F766E]">
              ₹{blendedCpl}
            </div>
            <div className="text-[11px] text-[#0B4F49] font-medium flex items-center gap-1 mt-0.5">
              <span>Lowest: WhatsApp (₹155)</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Monthly media spend: ₹{(totalSpend / 1000).toFixed(0)}k
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Hot Qualified Buyers</span>
            <div className="size-8 rounded-lg bg-[#FDEBD0] text-[#8A4B00] flex items-center justify-center">
              <Flame className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#8A4B00]">{totalHotLeads}</div>
            <div className="text-[11px] text-[#8A4B00] font-medium flex items-center gap-1 mt-0.5">
              <span>Score &gt;80 &amp; verified budget</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            15-minute call SLA active
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65]">Site Visit Conversion</span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <CheckCircle2 className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">41.6%</div>
            <div className="text-[11px] text-[#0B4F49] font-medium flex items-center gap-1 mt-0.5">
              <span>103 scheduled visits</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Highest: Referrals (83.3%)
          </div>
        </Card>
      </div>

      {/* Main Attribution Matrix & Integration Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Sources Table */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col gap-4">
            {/* Header & Filter Tabs */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">Channel Performance Matrix</h3>
                <p className="text-xs text-[#5B6B65]">Multi-touch attribution with CPL, conversion rates, and closed revenue</p>
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1 p-1 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4] overflow-x-auto max-w-full">
                {["all", "Digital Ads", "Property Portals", "Social & Direct", "Offline & QR"].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setFilterCategory(cat)}
                    className={`text-[11px] px-2.5 py-1 rounded font-medium transition-all whitespace-nowrap cursor-pointer ${
                      filterCategory === cat
                        ? "bg-[#0F766E] text-white shadow-xs"
                        : "text-[#5B6B65] hover:text-[#14211C] hover:bg-[#EEF1EF]"
                    }`}
                  >
                    {cat === "all" ? "All Sources" : cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Attribution Table */}
            <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-3 px-3 font-semibold">Channel &amp; Type</th>
                    <th className="py-3 px-3 font-semibold text-center">Status</th>
                    <th className="py-3 px-3 font-semibold text-center">Leads</th>
                    <th className="py-3 px-3 font-semibold text-center">Avg Score</th>
                    <th className="py-3 px-3 font-semibold text-center">Visits</th>
                    <th className="py-3 px-3 font-semibold">CPL</th>
                    <th className="py-3 px-3 font-semibold text-center">Conv. %</th>
                    <th className="py-3 px-3 font-semibold text-right">Webhook</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {filteredSources.map((source) => (
                    <tr key={source.id} className="hover:bg-[#F9FAF9] transition-colors">
                      <td className="py-3.5 px-3">
                        <div className="font-bold text-[#14211C]">{source.name}</div>
                        <div className="text-[10px] text-[#5B6B65] flex items-center gap-1.5 mt-0.5">
                          <span className="font-medium">{source.category}</span>
                          <span>· Sync: {source.lastSync}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            source.status === "Live Webhook" || source.status === "Connected"
                              ? "bg-[#E3F2EF] text-[#0B4F49]"
                              : "bg-[#FDEBD0] text-[#8A4B00]"
                          }`}
                        >
                          {source.status}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <span className="font-extrabold text-sm text-[#14211C]">{source.leadsCount}</span>
                        <span className="block text-[10px] text-[#8A4B00] font-semibold">
                          {source.hotLeads} hot
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <span className="font-bold text-[#0F766E]">{source.avgScore}/100</span>
                      </td>

                      <td className="py-3.5 px-3 text-center font-semibold text-[#14211C]">
                        {source.siteVisits}
                      </td>

                      <td className="py-3.5 px-3 font-bold text-[#14211C]">
                        {source.cplRupees > 0 ? `₹${source.cplRupees}` : "Free"}
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <span className="font-semibold text-[#0F766E]">{source.conversionRate}</span>
                      </td>

                      <td className="py-3.5 px-3 text-right">
                        {source.webhookUrl && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCopyWebhook(source.webhookUrl!, source.id)}
                            className="text-[#0F766E] hover:bg-[#E3F2EF] text-xs h-7 px-2"
                            title="Copy Webhook Endpoint"
                          >
                            {copiedKey === source.id ? (
                              <CheckCircle2 className="size-3.5 text-[#0F766E]" />
                            ) : (
                              <Copy className="size-3.5" />
                            )}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom SLA Info */}
            <div className="p-3 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg text-xs text-[#0B4F49] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="size-4 text-[#0F766E] shrink-0" />
                <span>
                  <strong>Automatic Speed-to-Lead Guarantee:</strong> Webhooks ingest and score leads in under 60 seconds, triggering immediate WhatsApp brochures and dialler tasks.
                </span>
              </div>
            </div>
          </Card>
        </div>

        {/* Right 1 Col: Hoarding QR Generator & Quick Webhook Setup */}
        <div className="space-y-4">
          {/* Hoarding QR Generator Card */}
          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <div className="flex items-center gap-2">
                <QrCode className="size-4 text-[#0F766E]" />
                <h3 className="font-bold text-sm text-[#14211C]">Hoarding &amp; Print QR</h3>
              </div>
              <span className="text-[10px] font-bold text-[#0F766E] bg-[#E3F2EF] px-2 py-0.5 rounded-full">
                Dynamic UTM
              </span>
            </div>

            <p className="text-xs text-[#5B6B65]">
              Generate trackable QR codes for roadside billboards, newspaper inserts, and project site gates. Buyers scan to open WhatsApp with a pre-filled brochure request.
            </p>

            {/* Simulated QR Code Box */}
            <div className="p-4 bg-[#F6F7F5] border border-[#CCD4CE] rounded-lg flex flex-col items-center justify-center text-center gap-2">
              <div className="p-3 bg-white rounded-lg border border-[#E3E7E4] shadow-2xs">
                <QrCode className="size-20 text-[#14211C]" />
              </div>
              <div className="text-xs font-bold text-[#14211C]">Baner High Street Hoarding #4</div>
              <div className="text-[10px] text-[#5B6B65]">UTM: ?src=qr_hoarding_baner_3bhk</div>
            </div>

            <Button
              type="button"
              onClick={() => {
                toast.success("Print-Ready QR Vector Downloaded", {
                  description: "High-resolution 300 DPI SVG saved for billboard production.",
                })
              }}
              className="w-full bg-white text-[#14211C] hover:bg-[#EEF1EF] hover:text-[#14211C] border border-[#CCD4CE] text-xs font-bold h-8.5 rounded-lg flex items-center justify-center gap-1.5 shadow-xs"
            >
              <Download className="size-3.5 text-[#0F766E]" />
              <span>Download Print-Ready SVG</span>
            </Button>
          </Card>

          {/* Meta Lead Gen Sync Status */}
          <Card className="p-4 bg-[#F1F8F6] border border-[#CFE3DE] rounded-xl shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="size-2 rounded-full bg-[#16A34A] animate-pulse" />
                <h4 className="font-bold text-xs text-[#14211C]">Meta Graph API Sync</h4>
              </div>
              <span className="text-[10px] font-bold text-[#0F766E]">Token Valid</span>
            </div>

            <div className="text-xs text-[#5B6B65] space-y-1.5">
              <div className="flex justify-between">
                <span>Mapped Facebook Page:</span>
                <span className="font-semibold text-[#14211C]">Gharsetu Realty Hub</span>
              </div>
              <div className="flex justify-between">
                <span>Active Lead Forms:</span>
                <span className="font-semibold text-[#14211C]">3 Lead Gen Forms</span>
              </div>
              <div className="flex justify-between">
                <span>Deduplication Window:</span>
                <span className="font-semibold text-[#14211C]">30 Days</span>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => {
                toast.success("Meta Token Re-validated", {
                  description: "Connection active. 3 instant lead forms receiving webhooks.",
                })
              }}
              className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold h-8 rounded-lg flex items-center justify-center gap-1.5 shadow-xs"
            >
              <RefreshCw className="size-3" />
              <span>Test Connection Ping</span>
            </Button>
          </Card>
        </div>
      </div>
    </div>
  )
}
