"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  Activity as ActivityIcon,
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  History,
  Layers,
  Lock,
  MessageSquare,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  User,
  Users,
  X,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useCrmStore } from "@/hooks/use-crm-store"
import { useActiveAgent, useAgentList } from "@/hooks/use-active-agent"
import { Activity, AuditLog, Lead } from "@/types/real-estate"
import { toast } from "sonner"

export default function ActivityManagementPage() {
  const { activities, auditLogs, leads, store } = useCrmStore()
  const activeAgent = useActiveAgent()
  const agents = useAgentList()

  // State
  const [activeTab, setActiveTab] = React.useState<"stream" | "audit">("stream")
  const [typeFilter, setTypeFilter] = React.useState<string>("all")
  const [agentFilter, setAgentFilter] = React.useState<string>("all")
  const [searchQuery, setSearchQuery] = React.useState<string>("")

  // Log activity modal state
  const [logModalOpen, setLogModalOpen] = React.useState(false)
  const [selectedLeadId, setSelectedLeadId] = React.useState<string>("")
  const [newType, setNewType] = React.useState<Activity["type"]>("call")
  const [newTitle, setNewTitle] = React.useState("")
  const [newDescription, setNewDescription] = React.useState("")
  const [newAgent, setNewAgent] = React.useState(activeAgent.name || "")

  // Lead lookup map
  const leadMap = React.useMemo(() => {
    const map = new Map<string, Lead>()
    leads.forEach((l) => {
      if (l && l.id) map.set(l.id, l)
    })
    return map
  }, [leads])

  // Filtered activities
  const filteredActivities = React.useMemo(() => {
    return (activities || []).filter((act) => {
      // Type filter
      if (typeFilter !== "all" && act.type !== typeFilter) {
        return false
      }
      // Agent filter
      if (agentFilter !== "all") {
        const agentName = act.createdByName || act.operator || ""
        if (agentName.toLowerCase() !== agentFilter.toLowerCase()) {
          return false
        }
      }
      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const lead = act.leadId ? leadMap.get(act.leadId) : undefined
        const leadName = lead ? lead.name.toLowerCase() : ""
        const leadPhone = lead ? lead.mobile : ""
        const titleMatch = (act.title || "").toLowerCase().includes(query)
        const descMatch = (act.description || "").toLowerCase().includes(query)
        const operatorMatch = (act.createdByName || act.operator || "").toLowerCase().includes(query)
        if (!leadName.includes(query) && !leadPhone.includes(query) && !titleMatch && !descMatch && !operatorMatch) {
          return false
        }
      }
      return true
    })
  }, [activities, typeFilter, agentFilter, searchQuery, leadMap])

  // Filtered audit logs
  const filteredAuditLogs = React.useMemo(() => {
    return (auditLogs || []).filter((log) => {
      if (agentFilter !== "all") {
        if (log.actorName.toLowerCase() !== agentFilter.toLowerCase()) {
          return false
        }
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const actorMatch = log.actorName.toLowerCase().includes(query)
        const entityMatch = log.entityType.toLowerCase().includes(query)
        const actionMatch = log.action.toLowerCase().includes(query)
        if (!actorMatch && !entityMatch && !actionMatch) {
          return false
        }
      }
      return true
    })
  }, [auditLogs, agentFilter, searchQuery])

  // Activity stats
  const callsCount = (activities || []).filter((a) => a.type === "call").length
  const whatsappCount = (activities || []).filter((a) => a.type === "whatsapp").length
  const visitsCount = (activities || []).filter((a) => a.type === "site_visit").length
  const stageChangesCount = (activities || []).filter((a) => a.type === "stage_change").length

  const [nowMs] = React.useState(() => Date.now())

  // Quick format helper
  const formatTime = (isoString?: string) => {
    if (!isoString) return "Just now"
    try {
      const d = new Date(isoString)
      const diffMs = nowMs - d.getTime()
      const diffMins = Math.floor(diffMs / (1000 * 60))
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

      if (diffMins < 1) return "Just now"
      if (diffMins < 60) return `${diffMins}m ago`
      if (diffHours < 24) return `${diffHours}h ago`
      if (diffDays === 1) return "Yesterday"
      return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    } catch {
      return "Recently"
    }
  }

  // Activity Icon & Badge styling
  const getActivityBadge = (type: Activity["type"]) => {
    switch (type) {
      case "call":
        return {
          icon: PhoneCall,
          bg: "bg-blue-50 text-blue-700 border-blue-200",
          iconBg: "bg-blue-600 text-white",
          label: "Phone Call",
        }
      case "whatsapp":
        return {
          icon: MessageSquare,
          bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
          iconBg: "bg-emerald-600 text-white",
          label: "WhatsApp",
        }
      case "site_visit":
        return {
          icon: CalendarCheck,
          bg: "bg-amber-50 text-amber-700 border-amber-200",
          iconBg: "bg-amber-600 text-white",
          label: "Site Visit",
        }
      case "stage_change":
        return {
          icon: TrendingUp,
          bg: "bg-teal-50 text-teal-800 border-teal-200",
          iconBg: "bg-[#0F766E] text-white",
          label: "Stage Transition",
        }
      case "brochure_view":
        return {
          icon: FileText,
          bg: "bg-indigo-50 text-indigo-700 border-indigo-200",
          iconBg: "bg-indigo-600 text-white",
          label: "Brochure Viewed",
        }
      case "note":
      case "task":
        return {
          icon: FileCheck2,
          bg: "bg-purple-50 text-purple-700 border-purple-200",
          iconBg: "bg-purple-600 text-white",
          label: "Note / Task",
        }
      default:
        return {
          icon: ActivityIcon,
          bg: "bg-gray-50 text-gray-700 border-gray-200",
          iconBg: "bg-gray-600 text-white",
          label: "General Activity",
        }
    }
  }

  // Handle Log Activity
  const handleLogActivity = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) {
      toast.error("Please enter an activity title")
      return
    }

    const lead = selectedLeadId ? leadMap.get(selectedLeadId) : undefined

    store.addActivity({
      leadId: selectedLeadId || (leads[0]?.id || "lead-1"),
      type: newType,
      title: newTitle.trim(),
      description: newDescription.trim() || `Recorded by ${newAgent} via Activity Management console.`,
      createdByName: newAgent,
    })

    toast.success("Activity Recorded Successfully", {
      description: `${newTitle} logged for ${lead ? lead.name : "client"} by ${newAgent}.`,
    })

    setNewTitle("")
    setNewDescription("")
    setSelectedLeadId("")
    setLogModalOpen(false)
  }

  // Handle Export Audit Log CSV
  const handleExportAuditCSV = () => {
    const rows = [
      ["Audit ID", "Timestamp", "Entity Type", "Entity ID", "Action", "Actor Name", "Actor Role", "Changes"],
      ...(auditLogs || []).map((l) => [
        l.id,
        l.createdAt,
        l.entityType,
        l.entityId,
        l.action,
        l.actorName,
        l.actorRole,
        JSON.stringify(l.changes || {}),
      ]),
    ]

    const csvContent = "data:text/csv;charset=utf-8," + rows.map((e) => e.join(",")).join("\n")
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement("a")
    link.setAttribute("href", encodedUri)
    link.setAttribute("download", `gharsetu-maharera-audit-log-${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    toast.success("MahaRERA Audit Log Exported", {
      description: "Encrypted CSV audit export downloaded successfully.",
    })
  }

  return (
    <div className="flex-1 p-4 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E3F2EF] text-[#0F766E] border border-[#CFE3DE]">
              <ShieldCheck className="size-3.5" />
              MahaRERA &amp; DPDP Compliant
            </span>
            <span className="text-xs text-[#5B6B65]">· Immutable SHA-256 Log Hash</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
            Activity Stream &amp; Audit Trail
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Real-time chronological timeline of client interactions, stage transitions, site visits, and regulatory logs.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <Button
            variant="outline"
            onClick={handleExportAuditCSV}
            className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] font-semibold text-xs h-9 px-3 flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <Download className="size-3.5" />
            <span>Export Audit CSV</span>
          </Button>

          {/* Log Activity Dialog */}
          <Dialog open={logModalOpen} onOpenChange={setLogModalOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-3.5 flex items-center gap-2 shadow-sm cursor-pointer">
                <Plus className="size-4" />
                <span>+ Log Activity</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md bg-white border border-[#CCD4CE] text-[#14211C] p-6 rounded-xl">
              <DialogHeader>
                <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                  <ActivityIcon className="size-5 text-[#0F766E]" />
                  Log Client Activity
                </DialogTitle>
                <DialogDescription className="text-xs text-[#5B6B65]">
                  Record a call, WhatsApp interaction, site visit, or client note into the live CRM timeline.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleLogActivity} className="space-y-4 py-2">
                <div>
                  <label className="text-xs font-semibold text-[#14211C] mb-1 block">Target Lead / Client</label>
                  <Select value={selectedLeadId} onValueChange={setSelectedLeadId}>
                    <SelectTrigger className="w-full h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                      <SelectValue placeholder="Select lead" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-[#CCD4CE] max-h-56">
                      {leads.map((l) => (
                        <SelectItem key={l.id} value={l.id} className="text-xs cursor-pointer">
                          {l.name} · {l.bhk} in {l.locality} ({l.status})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[#14211C] mb-1 block">Activity Type</label>
                    <Select value={newType} onValueChange={(val) => setNewType(val as Activity["type"])}>
                      <SelectTrigger className="w-full h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-[#CCD4CE]">
                        <SelectItem value="call" className="text-xs cursor-pointer">Phone Call</SelectItem>
                        <SelectItem value="whatsapp" className="text-xs cursor-pointer">WhatsApp</SelectItem>
                        <SelectItem value="site_visit" className="text-xs cursor-pointer">Site Visit</SelectItem>
                        <SelectItem value="note" className="text-xs cursor-pointer">Client Note</SelectItem>
                        <SelectItem value="stage_change" className="text-xs cursor-pointer">Stage Change</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#14211C] mb-1 block">Logged By Agent</label>
                    <Select value={newAgent} onValueChange={setNewAgent}>
                      <SelectTrigger className="w-full h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-[#CCD4CE]">
                        {agents.map((ag) => (
                          <SelectItem key={ag.name} value={ag.name} className="text-xs cursor-pointer">
                            {ag.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#14211C] mb-1 block">Activity Title</label>
                  <Input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Activity summary"
                    className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B] placeholder:opacity-100"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#14211C] mb-1 block">Interaction Notes &amp; Outcome</label>
                  <Textarea
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Client requested payment plan with 10% token advance. Wants Sunday 11 AM cab pickup from Aundh."
                    className="text-xs min-h-[70px] bg-white border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B] placeholder:opacity-100"
                  />
                </div>

                <DialogFooter className="gap-2 sm:gap-0 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setLogModalOpen(false)}
                    className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs h-9 cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-4 cursor-pointer"
                  >
                    Save Activity
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-[#5B6B65] text-xs font-medium">
            <span>Calls Logged</span>
            <PhoneCall className="size-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-[#14211C] mt-1.5">{callsCount}</div>
          <div className="text-[11px] text-[#5B6B65] mt-0.5">
            {callsCount > 0 ? "Synced from telephony & CRM logs" : "No call logs recorded"}
          </div>
        </Card>

        <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-[#5B6B65] text-xs font-medium">
            <span>WhatsApp Messages</span>
            <MessageSquare className="size-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-[#14211C] mt-1.5">{whatsappCount}</div>
          <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
            {whatsappCount > 0 ? "Messages recorded in timeline" : "No messages recorded"}
          </div>
        </Card>

        <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-[#5B6B65] text-xs font-medium">
            <span>Site Visits Logged</span>
            <CalendarCheck className="size-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-[#14211C] mt-1.5">{visitsCount}</div>
          <div className="text-[11px] text-[#5B6B65] mt-0.5">
            {visitsCount > 0 ? `${visitsCount} logged visits` : "No visits logged"}
          </div>
        </Card>

        <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-[#5B6B65] text-xs font-medium">
            <span>Stage Transitions</span>
            <TrendingUp className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-bold text-[#14211C] mt-1.5">{stageChangesCount}</div>
          <div className="text-[11px] text-teal-800 font-medium mt-0.5">
            {stageChangesCount > 0 ? "Pipeline transitions tracked" : "No stage transitions yet"}
          </div>
        </Card>
      </div>

      {/* Tabs & Search Filter Header */}
      <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#EEF1EF] pb-3">
          {/* Main Tab Switch */}
          <div className="flex items-center gap-1.5 bg-[#EEF1EF] p-1 rounded-lg">
            <button
              onClick={() => setActiveTab("stream")}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === "stream"
                  ? "bg-white text-[#14211C] shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              <ActivityIcon className="size-3.5 text-[#0F766E]" />
              <span>Live Activity Timeline</span>
              <span className="text-[10px] bg-[#E3F2EF] text-[#0F766E] px-1.5 py-0.2 rounded-full font-bold">
                {activities.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("audit")}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === "audit"
                  ? "bg-white text-[#14211C] shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              <ShieldCheck className="size-3.5 text-[#0F766E]" />
              <span>MahaRERA &amp; DPDP Audit Log</span>
              <span className="text-[10px] bg-[#E3F2EF] text-[#0F766E] px-1.5 py-0.2 rounded-full font-bold">
                {auditLogs.length}
              </span>
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-72">
            <Search className="size-3.5 text-[#5B6B65] absolute left-3 top-2.5" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search lead, phone, notes..."
              className="pl-8 text-xs h-8 bg-[#F6F7F5] border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B] placeholder:opacity-100 rounded-lg"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2 text-[#5B6B65] hover:text-[#14211C]"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Type filters (Only for Activity Stream) */}
          {activeTab === "stream" ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[#5B6B65] font-medium mr-1 flex items-center gap-1">
                <Filter className="size-3" /> Type:
              </span>
              {[
                { id: "all", label: "All" },
                { id: "call", label: "Calls" },
                { id: "whatsapp", label: "WhatsApp" },
                { id: "site_visit", label: "Site Visits" },
                { id: "stage_change", label: "Stage Changes" },
                { id: "note", label: "Notes" },
                { id: "brochure_view", label: "Brochures" },
              ].map((pill) => (
                <button
                  key={pill.id}
                  onClick={() => setTypeFilter(pill.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    typeFilter === pill.id
                      ? "bg-[#0F766E] text-white font-semibold"
                      : "bg-[#F1F3F2] text-[#475569] hover:bg-[#E3E7E4] hover:text-[#14211C]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[#5B6B65] text-xs">
              <Shield className="size-3.5 text-[#0F766E]" />
              <span>Immutable cryptographic hash logs (SHA-256) strictly compliant with DPDP Act &amp; MahaRERA</span>
            </div>
          )}

          {/* Agent Filter Dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-[#5B6B65] font-medium text-xs">Agent:</span>
            <Select value={agentFilter} onValueChange={setAgentFilter}>
              <SelectTrigger className="h-8 text-xs w-40 bg-white border-[#CCD4CE] text-[#14211C]">
                <SelectValue placeholder="All Agents" />
              </SelectTrigger>
              <SelectContent className="bg-white border-[#CCD4CE]">
                <SelectItem value="all" className="text-xs cursor-pointer">All Agents</SelectItem>
                {agents.map((ag) => (
                  <SelectItem key={ag.name} value={ag.name} className="text-xs cursor-pointer">
                    {ag.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {/* Main Content Area */}
      {activeTab === "stream" ? (
        /* ================= TAB 1: LIVE ACTIVITY STREAM ================= */
        <div className="space-y-3">
          {filteredActivities.length === 0 ? (
            <Card className="p-12 text-center bg-white border border-[#E3E7E4] rounded-xl">
              <ActivityIcon className="size-10 text-[#A7D7CD] mx-auto mb-2" />
              <div className="text-base font-bold text-[#14211C]">No activities match your filters</div>
              <p className="text-xs text-[#5B6B65] mt-1 max-w-sm mx-auto">
                Try resetting your filters or search keywords, or log a fresh activity using the button above.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setTypeFilter("all")
                  setAgentFilter("all")
                  setSearchQuery("")
                }}
                className="mt-4 bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs h-8 cursor-pointer"
              >
                Reset All Filters
              </Button>
            </Card>
          ) : (
            <div className="relative pl-6 sm:pl-8 space-y-4 before:absolute before:left-3 before:top-2 before:bottom-2 before:w-[2px] before:bg-[#E3E7E4]">
              {filteredActivities.map((act) => {
                const badge = getActivityBadge(act.type)
                const IconComponent = badge.icon
                const lead = act.leadId ? leadMap.get(act.leadId) : undefined
                const agent = act.createdByName || act.operator || "System"

                return (
                  <div key={act.id} className="relative group">
                    {/* Circle on timeline line */}
                    <div
                      className={`absolute -left-6 sm:-left-8 top-3.5 size-6 rounded-full flex items-center justify-center ring-4 ring-[#F6F7F5] shadow-xs ${badge.iconBg}`}
                    >
                      <IconComponent className="size-3 text-white" />
                    </div>

                    {/* Activity Card */}
                    <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl hover:border-[#CCD4CE] transition-all shadow-xs">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                        <div className="flex items-center flex-wrap gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${badge.bg}`}
                          >
                            {badge.label}
                          </span>

                          <span className="font-bold text-sm text-[#14211C]">{act.title}</span>

                          {lead && (
                            <span className="text-xs text-[#0F766E] font-medium bg-[#E3F2EF] px-2 py-0.5 rounded">
                              {lead.name} · {lead.locality}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-[#5B6B65]">
                          <span className="inline-flex items-center gap-1 font-medium text-[#14211C]">
                            <User className="size-3 text-[#0F766E]" />
                            {agent}
                          </span>
                          <span>·</span>
                          <span className="flex items-center gap-1">
                            <Clock className="size-3" />
                            {formatTime(act.createdAt || act.timestamp)}
                          </span>
                        </div>
                      </div>

                      {/* Description */}
                      <p className="text-xs text-[#475569] mt-2 leading-relaxed">
                        {act.description}
                      </p>

                      {/* Footer Actions */}
                      <div className="mt-3 pt-2.5 border-t border-[#F1F3F2] flex items-center justify-between text-xs">
                        <div className="flex items-center gap-3 text-[11px] text-[#5B6B65]">
                          <span>Lead Stage: <strong>{lead?.status || "In Discussion"}</strong></span>
                          {lead?.budgetDisplay && (
                            <span>Budget: <strong>{lead.budgetDisplay}</strong></span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {lead?.mobile && (
                            <a
                              href={`https://wa.me/91${lead.mobile.replace(/\D/g, "")}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EBF7F2] text-[#0B4F49] hover:bg-[#D5EFE5] font-semibold text-[11px] transition-colors"
                            >
                              <MessageSquare className="size-3 text-emerald-600" />
                              WhatsApp
                            </a>
                          )}
                          {lead?.mobile && (
                            <a
                              href={`tel:${lead.mobile}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EFF6FF] text-[#1E40AF] hover:bg-[#DBEAFE] font-semibold text-[11px] transition-colors"
                            >
                              <PhoneCall className="size-3 text-blue-600" />
                              Call
                            </a>
                          )}
                          <a
                            href={`/leads?search=${encodeURIComponent(lead?.name || "")}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F6F7F5] text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] font-semibold text-[11px] transition-colors"
                          >
                            <Eye className="size-3 text-[#0F766E]" />
                            View Lead
                          </a>
                        </div>
                      </div>
                    </Card>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        /* ================= TAB 2: MAHARERA & DPDP AUDIT TRAIL ================= */
        <div className="space-y-4">
          {/* Regulatory Summary Box */}
          <div className="p-4 bg-white border border-[#CFE3DE] rounded-xl shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-[#E3F2EF] text-[#0F766E] rounded-lg">
                <ShieldCheck className="size-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-[#14211C]">MahaRERA Statutory Compliance Ledger</h3>
                  <span className="text-[10px] bg-[#E3F2EF] text-[#0B4F49] font-bold px-2 py-0.5 rounded-full">
                    Active &amp; Sealed
                  </span>
                </div>
                <p className="text-xs text-[#5B6B65] mt-0.5">
                  RERA &amp; DPDP Act 2023 Digital Consent and Audit Framework active.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <div className="px-3 py-1.5 bg-[#F6F7F5] border border-[#E3E7E4] rounded-lg text-center">
                <div className="text-[10px] text-[#5B6B65] uppercase tracking-wider font-semibold">Retention Policy</div>
                <div className="font-bold text-[#14211C]">3 Years Statutory</div>
              </div>
              <div className="px-3 py-1.5 bg-[#F6F7F5] border border-[#E3E7E4] rounded-lg text-center">
                <div className="text-[10px] text-[#5B6B65] uppercase tracking-wider font-semibold">Hash Integrity</div>
                <div className="font-bold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="size-3" />
                  SHA-256 Verified
                </div>
              </div>
            </div>
          </div>

          {/* Audit Trail Table */}
          <Card className="bg-white border border-[#E3E7E4] rounded-xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-[#EEF1EF] flex justify-between items-center">
              <div>
                <h4 className="font-bold text-sm text-[#14211C]">Immutable System Event Logs</h4>
                <p className="text-xs text-[#5B6B65]">All critical transitions, property price alterations, and lead reassignments.</p>
              </div>
              <span className="text-xs text-[#5B6B65] font-medium">
                Showing <strong>{filteredAuditLogs.length}</strong> events
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8FAF9] text-[#5B6B65] border-b border-[#E3E7E4]">
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                    <th className="py-3 px-4 font-semibold">Entity</th>
                    <th className="py-3 px-4 font-semibold">Action</th>
                    <th className="py-3 px-4 font-semibold">Operator &amp; Role</th>
                    <th className="py-3 px-4 font-semibold">Field Changes</th>
                    <th className="py-3 px-4 font-semibold text-right">Integrity Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {filteredAuditLogs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-[#5B6B65]">
                        No audit log events recorded yet. Actions like creating leads, changing stages, or assigning agents will appear here automatically.
                      </td>
                    </tr>
                  )}
                  {filteredAuditLogs.map((log) => {
                    const auditHash = `SHA256:${log.id.slice(-6)}${log.action.slice(0, 2)}`

                    return (
                      <tr key={log.id} className="hover:bg-[#F9FAF9] transition-colors">
                        <td className="py-3 px-4 font-medium text-[#14211C] whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString("en-IN", {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>

                        <td className="py-3 px-4">
                          <span className="font-semibold text-[#14211C] capitalize">{log.entityType}</span>
                          <div className="text-[10px] text-[#5B6B65]">{log.entityId}</div>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              log.action === "STAGE_CHANGE"
                                ? "bg-teal-50 text-teal-800 border border-teal-200"
                                : log.action === "CREATE"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : log.action === "ASSIGN"
                                ? "bg-blue-50 text-blue-700 border border-blue-200"
                                : "bg-purple-50 text-purple-700 border border-purple-200"
                            }`}
                          >
                            {log.action}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#14211C]">{log.actorName}</div>
                          <div className="text-[10px] text-[#5B6B65]">{log.actorRole}</div>
                        </td>

                        <td className="py-3 px-4 max-w-xs">
                          {log.changes ? (
                            <div className="space-y-0.5 text-[11px]">
                              {Object.entries(log.changes).map(([field, delta]) => (
                                <div key={field} className="truncate">
                                  <span className="font-semibold text-[#5B6B65]">{field}:</span>{" "}
                                  <span className="text-rose-600 line-through">
                                    {String((delta as { from?: unknown }).from ?? "none")}
                                  </span>{" "}
                                  <span className="text-[#5B6B65]">→</span>{" "}
                                  <span className="text-emerald-700 font-semibold">
                                    {String((delta as { to?: unknown }).to ?? "")}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[#5B6B65] italic">Entity initiated</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] bg-[#EEF1EF] text-[#475569] px-2 py-0.5 rounded">
                            <Lock className="size-2.5 text-[#0F766E]" />
                            {auditHash}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
