"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  ArrowDown,
  Building,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Filter,
  Flame,
  Forward,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  Paperclip,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  User,
  UserCheck,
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
import { useGharsetuStore } from "@/hooks/use-gharsetu-store"
import { Lead, LeadStage, Property } from "@/types/real-estate"
import { evaluateComplianceGate } from "@/lib/services/compliance-gate"
import { toast } from "sonner"

interface ChatMessage {
  id: string
  sender: "agent" | "client" | "system"
  text: string
  time: string
  status?: "sent" | "delivered" | "read"
  attachmentType?: "property" | "brochure" | "map"
  attachmentData?: {
    title: string
    locality?: string
    priceDisplay?: string
    bhk?: string
    linkUrl?: string
  }
}

export default function WhatsAppBusinessHubPage() {
  const params = useParams()
  const companySlug = (Array.isArray(params.company) ? params.company[0] : params.company) || "dashboard-realty-hub"

  const { leads, properties, store } = useGharsetuStore()

  // Active View: "chats" (Multi-chat workspace) vs "drips" (Automation sequences)
  const [activeView, setActiveView] = React.useState<"chats" | "drips">("chats")

  // Chat Filter
  const [threadFilter, setThreadFilter] = React.useState<"all" | "unread" | "hot">("all")
  const [searchQuery, setSearchQuery] = React.useState("")

  // Active Selected Thread (Lead)
  const [selectedLeadId, setSelectedLeadId] = React.useState<string>(() => {
    return leads[0]?.id || "lead-1"
  })

  const currentLead = React.useMemo(() => {
    return leads.find((l) => l.id === selectedLeadId) || leads[0]
  }, [leads, selectedLeadId])

  // Mock conversation history per lead
  const [conversations, setConversations] = React.useState<Record<string, ChatMessage[]>>({
    "lead-1": [
      {
        id: "m-1",
        sender: "client",
        text: "Hi, I saw your Skyline Heights 3 BHK listing on Facebook. Is it ready for possession?",
        time: "10:14 AM",
      },
      {
        id: "m-2",
        sender: "agent",
        text: "Hello Amit! Yes, Tower A is ready to move with Occupancy Certificate received. Here are the approved floor plans and pricing:",
        time: "10:16 AM",
        status: "read",
        attachmentType: "property",
        attachmentData: {
          title: "Skyline Heights Luxury Residence",
          locality: "Baner",
          priceDisplay: "₹1.45 Cr",
          bhk: "3 BHK",
          linkUrl: "https://gharsetu.com/p/skyline-heights",
        },
      },
      {
        id: "m-3",
        sender: "client",
        text: "Looks great. Can we schedule a site visit this Saturday at 11:30 AM?",
        time: "10:22 AM",
      },
      {
        id: "m-4",
        sender: "agent",
        text: "Certainly! I have booked your slot for Saturday 11:30 AM. Here is the exact GPS site office location pin:",
        time: "10:24 AM",
        status: "read",
        attachmentType: "map",
        attachmentData: {
          title: "Skyline Heights Site Office & Experience Centre",
          locality: "Main Baner Road, Pune",
          linkUrl: "https://maps.google.com/?q=Skyline+Heights+Baner",
        },
      },
    ],
    "lead-2": [
      {
        id: "m-21",
        sender: "client",
        text: "Hi, looking for a 2 BHK in Wakad under ₹90 Lakhs. Any ready inventory?",
        time: "Yesterday",
      },
      {
        id: "m-22",
        sender: "agent",
        text: "Hello Sneha! Metro Square has exclusive 2 BHK units at ₹85 L with zero stamp duty offer this month.",
        time: "Yesterday",
        status: "read",
        attachmentType: "property",
        attachmentData: {
          title: "Metro Square Central",
          locality: "Wakad",
          priceDisplay: "₹85 L",
          bhk: "2 BHK",
          linkUrl: "https://gharsetu.com/p/metro-square",
        },
      },
    ],
    "lead-3": [
      {
        id: "m-31",
        sender: "client",
        text: "Can you send the draft agreement for Green Acres 3 BHK?",
        time: "09:30 AM",
      },
      {
        id: "m-32",
        sender: "agent",
        text: "Hi Priya, sharing the legal agreement draft and payment milestone schedule below:",
        time: "09:35 AM",
        status: "delivered",
        attachmentType: "brochure",
        attachmentData: {
          title: "Green Acres - Verified Sale Agreement Draft.pdf",
          locality: "Hinjewadi Phase 1",
          priceDisplay: "₹1.25 Cr",
          linkUrl: "https://gharsetu.com/docs/agreement-draft.pdf",
        },
      },
    ],
  })

  // Composer message state
  const [inputText, setInputText] = React.useState("")
  const [attachModalOpen, setAttachModalOpen] = React.useState(false)

  // Filtered Leads
  const filteredThreads = React.useMemo(() => {
    return leads.filter((lead) => {
      const q = searchQuery.toLowerCase().trim()
      const matchSearch =
        !q ||
        lead.name.toLowerCase().includes(q) ||
        lead.mobile.includes(q) ||
        lead.locality.toLowerCase().includes(q)

      if (threadFilter === "hot") return matchSearch && lead.heat === "Hot"
      if (threadFilter === "unread") return matchSearch && (lead.score >= 60 || lead.id === "lead-1")
      return matchSearch
    })
  }, [leads, searchQuery, threadFilter])

  // Active messages list for currently selected lead
  const activeMessages = conversations[selectedLeadId] || [
    {
      id: "init-1",
      sender: "system",
      text: `Chat thread opened with ${currentLead?.name}. Official WhatsApp Cloud API connected.`,
      time: "Today",
    },
    {
      id: "init-2",
      sender: "client",
      text: `Hi Sameer, I am interested in ${currentLead?.bhk || "2 BHK"} properties in ${currentLead?.locality || "Pune"}. Please share options.`,
      time: "11:00 AM",
    },
  ]

  // Send Message Action
  const handleSendMessage = (customText?: string, attachment?: ChatMessage["attachmentData"], attachType?: ChatMessage["attachmentType"]) => {
    const textToSend = customText || inputText
    if (!textToSend.trim() && !attachment) return

    // Pre-flight Compliance Gate Check (DPDP Act & TRAI Opt-Out)
    if (currentLead) {
      const compliance = evaluateComplianceGate({
        channel: "whatsapp",
        purpose: "service",
        phoneNumber: currentLead.mobile,
        tenantId: "tenant-demo",
        leadId: currentLead.id,
      })

      if (compliance.decision === "blocked") {
        toast.error("WhatsApp Blocked by Compliance Gatekeeper", {
          description: `${compliance.reason} (DPDP Act / Opt-Out revoked).`,
        })
        return
      }
    }

    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    const newMsg: ChatMessage = {
      id: `m-${Date.now()}`,
      sender: "agent",
      text: textToSend,
      time: now,
      status: "delivered",
      attachmentType: attachType,
      attachmentData: attachment,
    }

    setConversations((prev) => ({
      ...prev,
      [selectedLeadId]: [...(prev[selectedLeadId] || activeMessages), newMsg],
    }))

    store.addActivity({
      leadId: selectedLeadId,
      type: "whatsapp",
      title: "WhatsApp Message Sent",
      description: textToSend.slice(0, 100),
      createdByName: "Sameer Khan",
    })

    setInputText("")
    toast.success("WhatsApp Message Delivered", {
      description: `Sent to ${currentLead?.name} (${currentLead?.mobile}).`,
    })
  }

  // Quick Template Inserter
  const handleInsertTemplate = (templateType: "brochure" | "visit" | "pricedrop" | "checkin") => {
    if (!currentLead) return

    if (templateType === "brochure") {
      const prop = properties[0]
      handleSendMessage(
        `Hello ${currentLead.name}! Based on your requirement for ${currentLead.bhk} in ${currentLead.locality}, here is our verified brochure:`,
        {
          title: prop?.title || "Skyline Heights Luxury Residence",
          locality: prop?.locality || "Baner",
          priceDisplay: prop?.priceDisplay || "₹1.45 Cr",
          bhk: prop?.bhk || "3 BHK",
          linkUrl: `https://gharsetu.com/p/${prop?.slug || "property"}`,
        },
        "property"
      )
    } else if (templateType === "visit") {
      handleSendMessage(
        `Hi ${currentLead.name}, confirming our private inspection walkthrough for this Saturday at 11:00 AM. Here is the Google Maps site office pin:`,
        {
          title: "Skyline Heights Site Office & Experience Lounge",
          locality: `${currentLead.locality}, Pune`,
          linkUrl: "https://maps.google.com/?q=Baner+Pune",
        },
        "map"
      )
    } else if (templateType === "pricedrop") {
      handleSendMessage(
        `🚨 Exclusive Price Reduction Alert: Developer has announced a special ₹6 Lakhs festive rebate on ${currentLead.bhk} units in ${currentLead.locality}. Would you like to review the updated cost sheet today?`
      )
    } else {
      handleSendMessage(
        `Hi ${currentLead.name}, hope you are doing well! Following up on your requirement for ${currentLead.bhk} in ${currentLead.locality}. Did you have a chance to review the floor plans?`
      )
    }
  }

  // Quick Stage Advance
  const handleAdvanceStage = (newStage: LeadStage) => {
    if (!currentLead) return
    store.updateLeadStatus(currentLead.id, newStage)
    store.addActivity({
      leadId: currentLead.id,
      type: "stage_change",
      title: `Pipeline Stage Updated to ${newStage}`,
      description: `Lead advanced to ${newStage} directly from WhatsApp Workspace.`,
      createdByName: "Sameer Khan",
    })
    toast.success(`Stage Advanced to ${newStage}`)
  }

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              WhatsApp Business Hub
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
              <span className="size-2 rounded-full bg-[#10B981] animate-pulse" />
              Meta Cloud API Connected
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Omnichannel live messaging, verified property card attachments, automated drip sequences, and CRM stage synchronization.
          </p>
        </div>

        {/* View Switcher Buttons */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#E3E7E4] shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveView("chats")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeView === "chats"
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              💬 Live Chats ({leads.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveView("drips")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeView === "drips"
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              ⚡ Drip Sequences (4)
            </button>
          </div>
        </div>
      </div>

      {/* 2. Top WhatsApp KPI Scorecards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Active Threads</span>
            <MessageSquare className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#14211C] mt-2">
            {leads.length} Active
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Clients engaged on WhatsApp
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Delivered Today</span>
            <CheckCheck className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#0F766E] mt-2">
            142 Msgs
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Brochures, cards &amp; updates
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Client Reply Rate</span>
            <Zap className="size-4 text-[#D97706]" />
          </div>
          <div className="text-2xl font-black text-[#D97706] mt-2">
            94.2%
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Avg response time: 3.8 mins
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">API Verification</span>
            <ShieldCheck className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#14211C] mt-2">
            Green Tick
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Official WABA Tier 2
          </span>
        </Card>
      </div>

      {activeView === "chats" ? (
        /* 3. Multi-Pane 3-Column WhatsApp Workspace */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-280px)] min-h-[620px]">
          {/* LEFT PANE (3.5 cols): Chat Threads List */}
          <Card className="lg:col-span-4 p-3 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between overflow-hidden">
            <div className="flex flex-col h-full">
              {/* Search Bar */}
              <div className="relative mb-3">
                <Search className="absolute left-3 top-2.5 size-4 text-[#5B6B65]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search chats by name, phone..."
                  className="pl-9 h-9 text-xs bg-[#F6F7F5] border-[#E3E7E4] text-[#14211C] font-medium placeholder:text-[#64748B] placeholder:opacity-100"
                />
              </div>

              {/* Sub-Filters */}
              <div className="flex items-center gap-1.5 pb-2 mb-2 border-b border-[#EEF1EF] text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setThreadFilter("all")}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    threadFilter === "all"
                      ? "bg-[#0F766E] text-white"
                      : "text-[#5B6B65] hover:bg-[#F6F7F5]"
                  }`}
                >
                  All Chats
                </button>
                <button
                  type="button"
                  onClick={() => setThreadFilter("hot")}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    threadFilter === "hot"
                      ? "bg-[#0F766E] text-white"
                      : "text-[#5B6B65] hover:bg-[#F6F7F5]"
                  }`}
                >
                  🔥 Hot Leads
                </button>
                <button
                  type="button"
                  onClick={() => setThreadFilter("unread")}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    threadFilter === "unread"
                      ? "bg-[#0F766E] text-white"
                      : "text-[#5B6B65] hover:bg-[#F6F7F5]"
                  }`}
                >
                  Active Deals
                </button>
              </div>

              {/* Threads Scrollable List */}
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {filteredThreads.map((lead) => {
                  const isSelected = lead.id === selectedLeadId
                  const lastMsg = (conversations[lead.id] || [])[conversations[lead.id]?.length - 1]

                  return (
                    <div
                      key={lead.id}
                      onClick={() => setSelectedLeadId(lead.id)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                        isSelected
                          ? "bg-[#E6F4F1] border-[#0F766E]/50 shadow-2xs"
                          : "bg-white border-transparent hover:bg-[#F6F7F5]"
                      }`}
                    >
                      <div className="size-10 rounded-full bg-[#0F2F2A] text-white flex items-center justify-center font-bold text-xs shrink-0 ring-2 ring-[#0F766E]/20">
                        {lead.name.charAt(0)}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-[#14211C] truncate">
                            {lead.name}
                          </span>
                          <span className="text-[10px] text-[#5B6B65]">
                            {lastMsg?.time || "Today"}
                          </span>
                        </div>

                        <div className="text-[11px] text-[#5B6B65] truncate mt-0.5">
                          {lastMsg?.text || `Inquiring about ${lead.bhk} in ${lead.locality}`}
                        </div>

                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#E3E7E4] text-[#14211C]">
                            {lead.bhk}
                          </span>
                          <span className="text-[9px] font-semibold text-[#0F766E]">
                            {lead.budgetDisplay}
                          </span>
                          {lead.heat === "Hot" && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-[#FBE0DC] text-[#8F2A1D] flex items-center gap-0.5">
                              <Flame className="size-2 fill-current" />
                              Hot
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </Card>

          {/* CENTER PANE (5.5 cols): Live Chat Window */}
          <Card className="lg:col-span-5 p-0 bg-[#EFEAE2]/40 border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between overflow-hidden">
            {/* Chat Window Header */}
            <div className="p-3.5 bg-white border-b border-[#E3E7E4] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-full bg-[#0F766E] text-white flex items-center justify-center font-bold text-sm shadow-2xs">
                  {currentLead?.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-[#14211C]">
                      {currentLead?.name}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
                      {currentLead?.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5B6B65] flex items-center gap-2 mt-0.5">
                    <span>{currentLead?.mobile}</span>
                    <span>·</span>
                    <span>{currentLead?.bhk} ({currentLead?.locality})</span>
                  </div>
                </div>
              </div>

              {/* Direct Call & Visit Shortcuts */}
              <div className="flex items-center gap-2">
                <a
                  href={`tel:${currentLead?.mobile}`}
                  title="Call Client"
                  className="size-8 rounded-lg border border-[#E3E7E4] bg-[#F6F7F5] hover:bg-[#EEF1EF] text-[#14211C] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Phone className="size-3.5 text-[#0F766E]" />
                </a>
                <button
                  type="button"
                  onClick={() => handleInsertTemplate("visit")}
                  title="Send Site Visit Confirmation"
                  className="size-8 rounded-lg border border-[#E3E7E4] bg-[#F6F7F5] hover:bg-[#EEF1EF] text-[#14211C] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Calendar className="size-3.5 text-[#0F766E]" />
                </button>
              </div>
            </div>

            {/* Chat Bubble Message List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#FAF7F2]">
              {activeMessages.map((msg) => {
                const isAgent = msg.sender === "agent"
                const isSystem = msg.sender === "system"

                if (isSystem) {
                  return (
                    <div key={msg.id} className="text-center my-2">
                      <span className="text-[10px] font-bold px-3 py-1 rounded-full bg-[#E3E7E4] text-[#5B6B65] shadow-2xs">
                        🔒 {msg.text}
                      </span>
                    </div>
                  )
                }

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isAgent ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl p-3.5 shadow-2xs text-xs leading-relaxed ${
                        isAgent
                          ? "bg-[#DCF8C6] text-[#14211C] rounded-tr-xs"
                          : "bg-white text-[#14211C] rounded-tl-xs border border-[#E3E7E4]"
                      }`}
                    >
                      {/* Attached Property Card */}
                      {msg.attachmentType === "property" && msg.attachmentData && (
                        <div className="mb-2.5 p-3 rounded-xl bg-white border border-[#0F766E]/20 shadow-2xs space-y-1.5">
                          <div className="flex items-center justify-between text-[#0F766E] font-bold text-[10px] uppercase">
                            <span>Verified Inventory Unit</span>
                            <span className="bg-[#E6F4F1] px-1.5 py-0.2 rounded">RERA Active</span>
                          </div>
                          <div className="font-extrabold text-xs text-[#14211C]">
                            {msg.attachmentData.title}
                          </div>
                          <div className="text-[11px] text-[#5B6B65] flex items-center justify-between">
                            <span>📍 {msg.attachmentData.locality} · {msg.attachmentData.bhk}</span>
                            <span className="font-black text-[#0F766E] text-xs">
                              {msg.attachmentData.priceDisplay}
                            </span>
                          </div>
                          <a
                            href={msg.attachmentData.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-center mt-1 py-1 px-2 rounded-lg bg-[#0F766E] text-white font-bold text-[10px] hover:bg-[#0d655e]"
                          >
                            View Floor Plans &amp; Cost Sheet →
                          </a>
                        </div>
                      )}

                      {/* Attached Map Pin Card */}
                      {msg.attachmentType === "map" && msg.attachmentData && (
                        <div className="mb-2.5 p-3 rounded-xl bg-white border border-[#E3E7E4] shadow-2xs space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-[#0F766E] text-xs">
                            <MapPin className="size-3.5 text-[#0F766E]" />
                            <span>{msg.attachmentData.title}</span>
                          </div>
                          <p className="text-[11px] text-[#5B6B65]">
                            {msg.attachmentData.locality}
                          </p>
                          <a
                            href={msg.attachmentData.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F766E] underline mt-1"
                          >
                            <span>Open in Google Maps</span>
                            <ExternalLink className="size-3" />
                          </a>
                        </div>
                      )}

                      {/* Message Body */}
                      <p className="whitespace-pre-line">{msg.text}</p>

                      {/* Timestamp & Status Checkmark */}
                      <div className="flex items-center justify-end gap-1 text-[10px] text-[#5B6B65] mt-1">
                        <span>{msg.time}</span>
                        {isAgent && (
                          <CheckCheck className="size-3 text-[#34B7F1]" />
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Quick Templates Bar */}
            <div className="px-3 py-2 bg-white border-t border-[#EEF1EF] flex items-center gap-1.5 overflow-x-auto text-[11px]">
              <span className="font-bold text-[#5B6B65] whitespace-nowrap text-[10px] uppercase">
                Templates:
              </span>
              <button
                type="button"
                onClick={() => handleInsertTemplate("brochure")}
                className="px-2 py-1 rounded-lg bg-[#F6F7F5] hover:bg-[#E6F4F1] text-[#0F766E] font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                📄 Send Brochure
              </button>
              <button
                type="button"
                onClick={() => handleInsertTemplate("visit")}
                className="px-2 py-1 rounded-lg bg-[#F6F7F5] hover:bg-[#E6F4F1] text-[#0F766E] font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                📍 Visit + Map Pin
              </button>
              <button
                type="button"
                onClick={() => handleInsertTemplate("pricedrop")}
                className="px-2 py-1 rounded-lg bg-[#F6F7F5] hover:bg-[#E6F4F1] text-[#0F766E] font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                💰 Price Drop Alert
              </button>
              <button
                type="button"
                onClick={() => handleInsertTemplate("checkin")}
                className="px-2 py-1 rounded-lg bg-[#F6F7F5] hover:bg-[#E6F4F1] text-[#0F766E] font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                👋 Follow-up
              </button>
            </div>

            {/* Composer Input Box */}
            <div className="p-3 bg-white border-t border-[#E3E7E4] flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAttachModalOpen(true)}
                title="Attach Property Card from Inventory"
                className="size-9 rounded-xl border border-[#D1D5DB] hover:bg-[#F6F7F5] flex items-center justify-center text-[#5B6B65] hover:text-[#14211C] cursor-pointer shrink-0"
              >
                <Paperclip className="size-4" />
              </button>

              <Input
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault()
                    handleSendMessage()
                  }
                }}
                placeholder="Type a message or select a template above..."
                className="flex-1 h-9 bg-[#F6F7F5] border-[#D1D5DB] text-xs text-[#14211C] font-semibold placeholder:text-[#64748B] placeholder:opacity-100"
              />

              <Button
                onClick={() => handleSendMessage()}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white size-9 rounded-xl p-0 flex items-center justify-center shadow-xs cursor-pointer shrink-0"
              >
                <Send className="size-4" />
              </Button>
            </div>
          </Card>

          {/* RIGHT PANE (2.5 cols): Client Intelligence & Fast Stage Action */}
          <Card className="lg:col-span-3 p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="pb-3 border-b border-[#EEF1EF] mb-4">
                <h3 className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
                  <User className="size-4 text-[#0F766E]" />
                  <span>Client Intelligence</span>
                </h3>
                <span className="text-[11px] text-[#5B6B65]">Synced live with CRM</span>
              </div>

              {currentLead && (
                <div className="space-y-4 text-xs">
                  {/* Lead Summary Attributes */}
                  <div className="p-3 bg-[#F6F7F5] rounded-xl border border-[#E3E7E4] space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-[#5B6B65]">Preferred Locality:</span>
                      <span className="font-bold text-[#14211C]">{currentLead.locality}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[#5B6B65]">Configuration:</span>
                      <span className="font-bold text-[#14211C]">{currentLead.bhk}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[#5B6B65]">Budget Ceiling:</span>
                      <span className="font-black text-[#0F766E]">{currentLead.budgetDisplay}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[#5B6B65]">Lead Heat:</span>
                      <span className="font-bold text-[#8F2A1D] bg-[#FBE0DC] px-2 py-0.2 rounded-full text-[10px]">
                        🔥 {currentLead.heat}
                      </span>
                    </div>
                  </div>

                  {/* Fast Stage Advance Dropdown */}
                  <div>
                    <Label className="text-xs font-bold text-[#14211C] mb-1.5 block">
                      Advance Lead Stage
                    </Label>
                    <Select
                      value={currentLead.status}
                      onValueChange={(val) => handleAdvanceStage(val as LeadStage)}
                    >
                      <SelectTrigger className="w-full h-9 text-xs font-bold bg-[#E6F4F1] border border-[#0F766E]/40 text-[#0F766E] rounded-xl cursor-pointer">
                        <SelectValue placeholder="Advance Stage">
                          {currentLead.status} →
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                        <SelectItem value="Contacted">Contacted</SelectItem>
                        <SelectItem value="Qualified">Qualified</SelectItem>
                        <SelectItem value="Site visit scheduled">Site visit scheduled</SelectItem>
                        <SelectItem value="Visited">Visited</SelectItem>
                        <SelectItem value="Negotiation">Negotiation</SelectItem>
                        <SelectItem value="Booking">Booking</SelectItem>
                        <SelectItem value="Won">Won</SelectItem>
                        <SelectItem value="Lost">Lost</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Shortlisted Properties */}
                  <div>
                    <Label className="text-xs font-bold text-[#14211C] mb-1.5 block">
                      Matched Inventory (Live)
                    </Label>
                    <div className="space-y-2">
                      {properties.slice(0, 2).map((p) => (
                        <div
                          key={p.id}
                          className="p-2.5 rounded-xl border border-[#E3E7E4] bg-white hover:border-[#0F766E]/40 transition-colors"
                        >
                          <div className="font-bold text-[#14211C] text-[11px] truncate">
                            {p.title}
                          </div>
                          <div className="text-[10px] text-[#5B6B65] flex items-center justify-between mt-0.5">
                            <span>{p.bhk} · {p.locality}</span>
                            <span className="font-bold text-[#0F766E]">{p.priceDisplay}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              handleSendMessage(
                                `Hi ${currentLead.name}, here are details for ${p.title} (${p.bhk}) in ${p.locality}:`,
                                {
                                  title: p.title,
                                  locality: p.locality,
                                  priceDisplay: p.priceDisplay,
                                  bhk: p.bhk,
                                  linkUrl: `https://gharsetu.com/p/${p.slug || "property"}`,
                                },
                                "property"
                              )
                            }}
                            className="mt-1.5 w-full py-1 text-[10px] font-bold rounded bg-[#F6F7F5] hover:bg-[#E6F4F1] text-[#0F766E] transition-colors cursor-pointer"
                          >
                            + Send to Chat
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-[#EEF1EF] text-[11px] text-[#5B6B65]">
              Actions logged here update the client profile and audit logs immediately.
            </div>
          </Card>
        </div>
      ) : (
        /* 4. Automated Drip Sequences Tab (Preserves Flow Architecture from Screen 04) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-4 p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-3">
            <h3 className="font-bold text-sm text-[#14211C] pb-2 border-b border-[#EEF1EF]">
              Active Drip Sequences
            </h3>
            <div className="p-3.5 rounded-xl bg-[#E6F4F1] border border-[#0F766E]/40 space-y-1">
              <div className="flex justify-between items-center font-bold text-xs text-[#0F766E]">
                <span>New Lead Welcome</span>
                <span className="text-[10px] bg-[#0F766E] text-white px-2 py-0.2 rounded-full">Active</span>
              </div>
              <p className="text-[11px] text-[#5B6B65]">
                Immediate WhatsApp greeting + brochure dispatch within 60s of lead capture.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-1">
              <div className="flex justify-between items-center font-bold text-xs text-[#14211C]">
                <span>Site Visit Confirmation</span>
                <span className="text-[10px] bg-[#E3E7E4] text-[#5B6B65] px-2 py-0.2 rounded-full">Active</span>
              </div>
              <p className="text-[11px] text-[#5B6B65]">
                Sends Google Maps pin + site office coordinates 2h before inspection slot.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-1">
              <div className="flex justify-between items-center font-bold text-xs text-[#14211C]">
                <span>Dormant Buyer Revival</span>
                <span className="text-[10px] bg-[#E3E7E4] text-[#5B6B65] px-2 py-0.2 rounded-full">Active</span>
              </div>
              <p className="text-[11px] text-[#5B6B65]">
                Re-engages leads with 30+ days of inactivity with fresh price drop announcements.
              </p>
            </div>
          </Card>

          <Card className="lg:col-span-8 p-6 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-6">
            <div>
              <h3 className="font-bold text-base text-[#14211C]">
                Sequence Workflow: New Lead Welcome Drip
              </h3>
              <p className="text-xs text-[#5B6B65] mt-0.5">
                Automated 4-step sequence triggered immediately on Meta Ads or portal lead capture.
              </p>
            </div>

            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-[#0F766E]/30 bg-[#F0FDF4] flex items-start gap-3">
                <div className="size-8 rounded-lg bg-[#0F766E] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  1
                </div>
                <div>
                  <div className="font-bold text-xs text-[#14211C]">Trigger: Inbound Lead Received</div>
                  <p className="text-[11px] text-[#5B6B65] mt-0.5">
                    Facebook Lead Ad or 99acres portal sync. Deduped &amp; assigned to Sameer Khan.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#E3E7E4] bg-[#F6F7F5] flex items-start gap-3">
                <div className="size-8 rounded-lg bg-[#0F2F2A] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  2
                </div>
                <div>
                  <div className="font-bold text-xs text-[#14211C]">T + 1 min: Automated WhatsApp Welcome</div>
                  <p className="text-[11px] text-[#5B6B65] mt-0.5">
                    Sends project PDF brochure &amp; 3 BHK floor plans interactive card directly on WhatsApp.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#E3E7E4] bg-[#F6F7F5] flex items-start gap-3">
                <div className="size-8 rounded-lg bg-[#0F2F2A] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  3
                </div>
                <div>
                  <div className="font-bold text-xs text-[#14211C]">T + 15 min: Agent Callback Task</div>
                  <p className="text-[11px] text-[#5B6B65] mt-0.5">
                    Escalates high-priority call task into agent dialler queue if client reviews brochure.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#E3E7E4] bg-[#F6F7F5] flex items-start gap-3">
                <div className="size-8 rounded-lg bg-[#0F2F2A] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  4
                </div>
                <div>
                  <div className="font-bold text-xs text-[#14211C]">T + 24 hrs: Site Visit Invitation</div>
                  <p className="text-[11px] text-[#5B6B65] mt-0.5">
                    Interactive buttons offering Saturday 11:00 AM or Sunday 03:00 PM private slots.
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 5. Inventory Attachment Dialog */}
      <Dialog open={attachModalOpen} onOpenChange={setAttachModalOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#14211C]">
              Attach Inventory Property
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Select a property card to deliver directly to {currentLead?.name} on WhatsApp.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 mt-2 max-h-80 overflow-y-auto">
            {properties.map((prop) => (
              <div
                key={prop.id}
                onClick={() => {
                  handleSendMessage(
                    `Hello ${currentLead?.name}, here are details for ${prop.title} (${prop.bhk}) in ${prop.locality}:`,
                    {
                      title: prop.title,
                      locality: prop.locality,
                      priceDisplay: prop.priceDisplay,
                      bhk: prop.bhk,
                      linkUrl: `https://gharsetu.com/p/${prop.slug || "property"}`,
                    },
                    "property"
                  )
                  setAttachModalOpen(false)
                }}
                className="p-3 rounded-xl border border-[#E3E7E4] hover:border-[#0F766E] hover:bg-[#E6F4F1]/30 transition-all cursor-pointer flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-xs text-[#14211C]">{prop.title}</div>
                  <div className="text-[11px] text-[#5B6B65]">
                    {prop.bhk} · {prop.locality}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-black text-xs text-[#0F766E]">{prop.priceDisplay}</div>
                  <span className="text-[10px] font-bold text-[#0F766E] underline">Select →</span>
                </div>
              </div>
            ))}
          </div>

          <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAttachModalOpen(false)}
              className="text-xs font-semibold rounded-xl"
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
