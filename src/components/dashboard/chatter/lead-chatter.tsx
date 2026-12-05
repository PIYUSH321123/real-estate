"use client"

import * as React from "react"
import {
  AtSign,
  CheckCircle2,
  Clock,
  Filter,
  Lock,
  Mail,
  MessageSquare,
  Paperclip,
  Phone,
  Send,
  Sparkles,
  User,
  Zap,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { ChatterMessage, Lead } from "@/types/real-estate"
import { useAgentList } from "@/hooks/use-active-agent"

interface LeadChatterProps {
  lead: Lead
  messages: ChatterMessage[]
  onMessageSent: () => void
  currentAgentName: string
}

export function LeadChatter({
  lead,
  messages,
  onMessageSent,
  currentAgentName,
}: LeadChatterProps) {
  const agents = useAgentList()

  // Tab State
  const [activeTab, setActiveTab] = React.useState<"note" | "message">("note")

  // Internal Note State & @mentions
  const [noteContent, setNoteContent] = React.useState("")
  const [showMentionMenu, setShowMentionMenu] = React.useState(false)
  const [mentionQuery, setMentionQuery] = React.useState("")
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  // Send Message State
  const [msgChannel, setMsgChannel] = React.useState<"whatsapp" | "email">("whatsapp")
  const [msgContent, setMsgContent] = React.useState("")

  // Feed Filter State
  const [filterType, setFilterType] = React.useState<"all" | "internal_note" | "message" | "system_log">("all")

  // Handle @mentions popup
  const handleNoteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value
    setNoteContent(value)

    const cursorPos = e.target.selectionStart || 0
    const textBeforeCursor = value.slice(0, cursorPos)
    const lastAtSymbolIndex = textBeforeCursor.lastIndexOf("@")

    if (lastAtSymbolIndex !== -1) {
      const charBeforeAt = lastAtSymbolIndex > 0 ? textBeforeCursor[lastAtSymbolIndex - 1] : " "
      if (charBeforeAt === " " || charBeforeAt === "\n") {
        const query = textBeforeCursor.slice(lastAtSymbolIndex + 1)
        if (!query.includes(" ") || query.length < 15) {
          setMentionQuery(query.toLowerCase())
          setShowMentionMenu(true)
          return
        }
      }
    }

    setShowMentionMenu(false)
  }

  const handleSelectMention = (agentName: string) => {
    if (!textareaRef.current) return
    const cursorPos = textareaRef.current.selectionStart || 0
    const textBeforeCursor = noteContent.slice(0, cursorPos)
    const lastAtSymbolIndex = textBeforeCursor.lastIndexOf("@")
    const textAfterCursor = noteContent.slice(cursorPos)

    const newText =
      noteContent.slice(0, lastAtSymbolIndex) +
      `@${agentName} ` +
      textAfterCursor

    setNoteContent(newText)
    setShowMentionMenu(false)
    setTimeout(() => {
      textareaRef.current?.focus()
    }, 50)
  }

  const filteredMentionAgents = agents.filter(
    (a) => !mentionQuery || a.name.toLowerCase().includes(mentionQuery)
  )

  // Post Internal Note
  const handlePostNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!noteContent.trim()) return

    try {
      const res = await fetch(`/api/leads/${lead.id}/chatter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "internal_note",
          channel: "internal",
          content: noteContent.trim(),
          authorName: currentAgentName,
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to post note")

      toast.success("Internal note posted", {
        description: "Visible only to agency team members.",
      })

      setNoteContent("")
      setShowMentionMenu(false)
      onMessageSent()
    } catch (err: any) {
      toast.error(err.message || "Failed to post note")
    }
  }

  // Send Message (WhatsApp / Email simulation)
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!msgContent.trim()) return

    try {
      const res = await fetch(`/api/leads/${lead.id}/chatter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "message",
          channel: msgChannel,
          content: msgContent.trim(),
          authorName: currentAgentName,
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to send message")

      if (msgChannel === "whatsapp") {
        toast.success("WhatsApp message dispatched", {
          description: `Message logged and sent to ${lead.name} (${lead.mobile}).`,
        })
      } else {
        toast.success("Client email sent", {
          description: `Email dispatched to ${lead.email || lead.name}.`,
        })
      }

      setMsgContent("")
      onMessageSent()
    } catch (err: any) {
      toast.error(err.message || "Failed to send message")
    }
  }

  // Pre-filled Message Templates
  const applyTemplate = (templateType: "brochure" | "visit" | "followup") => {
    if (templateType === "brochure") {
      setMsgContent(
        `Hello ${lead.name}! Here is the verified brochure & floor plans for ${lead.locality} projects matching your ${lead.bhk} preference: ${process.env.NEXT_PUBLIC_APP_URL || ""}/properties/${lead.locality.toLowerCase()}-brochure. Let us know when you would like to schedule a walkthrough!`
      )
    } else if (templateType === "visit") {
      setMsgContent(
        `Dear ${lead.name}, confirming your complimentary AC cab pickup for this weekend site visit walkthrough. Our property advisor ${currentAgentName} will receive you on-site. Looking forward to hosting you!`
      )
    } else if (templateType === "followup") {
      setMsgContent(
        `Hi ${lead.name}, touching base regarding your property requirement in ${lead.locality}. We just received 2 fresh units under your ${lead.budgetDisplay} budget target. Are you free for a quick 2-minute call today?`
      )
    }
  }

  // Filter messages
  const filteredMessages = messages.filter((m) => {
    if (filterType === "all") return true
    return m.type === filterType
  })

  return (
    <div className="space-y-4">
      {/* Chatter Action Tabs */}
      <div className="flex border-b border-[#E3E7E4] gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("note")}
          className={`pb-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
            activeTab === "note"
              ? "border-[#D97706] text-[#B45309]"
              : "border-transparent text-[#5B6B65] hover:text-[#14211C]"
          }`}
        >
          <Lock className="size-3.5" />
          <span>Log Internal Note</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("message")}
          className={`pb-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
            activeTab === "message"
              ? "border-[#0F766E] text-[#0F766E]"
              : "border-transparent text-[#5B6B65] hover:text-[#14211C]"
          }`}
        >
          <Send className="size-3.5" />
          <span>Send Message</span>
        </button>
      </div>

      {/* Tab 1: Internal Note (Distinct Yellow Box + @Mentions) */}
      {activeTab === "note" && (
        <form onSubmit={handlePostNote} className="space-y-2">
          <div className="relative rounded-xl border border-[#FDE047] bg-[#FEFCE8] p-3 shadow-xs">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#854D0E] mb-1.5">
              <span className="flex items-center gap-1">
                <Lock className="size-3 text-[#B45309]" />
                Internal Team Note (Private — client will not see this)
              </span>
              <span className="text-[10px] text-[#A16207]">Type @ to mention team</span>
            </div>

            <Textarea
              ref={textareaRef}
              value={noteContent}
              onChange={handleNoteChange}
              placeholder="Record private buyer notes, builder negotiation limits, or @mention an agent..."
              className="bg-transparent border-none p-0 text-xs text-[#713F12] placeholder:text-[#A16207]/70 focus-visible:ring-0 min-h-[70px] resize-none"
            />

            {/* Mention Dropdown Menu */}
            {showMentionMenu && (
              <div className="absolute left-3 bottom-12 z-50 w-56 rounded-xl border border-[#CCD4CE] bg-white p-1 shadow-lg max-h-48 overflow-y-auto">
                <div className="px-2 py-1 text-[10px] font-bold text-[#8A9993] uppercase">
                  Mention Team Member
                </div>
                {filteredMentionAgents.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-[#5B6B65]">No agent matches</div>
                ) : (
                  filteredMentionAgents.map((ag) => (
                    <button
                      key={ag.name}
                      type="button"
                      onClick={() => handleSelectMention(ag.name)}
                      className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-[#F1F8F6] flex items-center justify-between group cursor-pointer"
                    >
                      <span className="font-semibold text-[#14211C] group-hover:text-[#0F766E]">
                        {ag.name}
                      </span>
                      <span className="text-[10px] text-[#8A9993]">{ag.role.split(" ")[0]}</span>
                    </button>
                  ))
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[#FEF08A]">
              <div className="flex items-center gap-1.5 text-[11px] text-[#854D0E]">
                <AtSign className="size-3.5 text-[#B45309]" />
                <span>Mentions trigger instant in-app alerts</span>
              </div>

              <Button
                type="submit"
                size="sm"
                className="bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-bold h-7 px-3 rounded-md cursor-pointer"
              >
                Log Note
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Tab 2: Send Message (WhatsApp / Email Simulator) */}
      {activeTab === "message" && (
        <form onSubmit={handleSendMessage} className="space-y-3">
          <div className="rounded-xl border border-[#CCD4CE] bg-white p-3 shadow-xs space-y-2.5">
            {/* Channel Switcher */}
            <div className="flex items-center justify-between">
              <div className="flex bg-[#F1F3F0] rounded-lg p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMsgChannel("whatsapp")}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 cursor-pointer transition-all ${
                    msgChannel === "whatsapp"
                      ? "bg-white text-[#25D366] shadow-xs font-bold"
                      : "text-[#5B6B65] hover:text-[#14211C]"
                  }`}
                >
                  <MessageSquare className="size-3.5 text-[#25D366]" />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMsgChannel("email")}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 cursor-pointer transition-all ${
                    msgChannel === "email"
                      ? "bg-white text-blue-600 shadow-xs font-bold"
                      : "text-[#5B6B65] hover:text-[#14211C]"
                  }`}
                >
                  <Mail className="size-3.5 text-blue-600" />
                  <span>Email</span>
                </button>
              </div>

              {/* Quick Template Buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => applyTemplate("brochure")}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F1F8F6] text-[#0F766E] hover:bg-[#E3F2EF] cursor-pointer"
                >
                  + Brochure
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate("visit")}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F1F8F6] text-[#0F766E] hover:bg-[#E3F2EF] cursor-pointer"
                >
                  + Cab Pickup
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate("followup")}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F1F8F6] text-[#0F766E] hover:bg-[#E3F2EF] cursor-pointer"
                >
                  + Nudge
                </button>
              </div>
            </div>

            <Textarea
              value={msgContent}
              onChange={(e) => setMsgContent(e.target.value)}
              placeholder={`Type a ${msgChannel === "whatsapp" ? "WhatsApp message" : "formal email"} to ${lead.name}...`}
              className="text-xs min-h-[75px] resize-none border-[#E3E7E4]"
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[#5B6B65]">
                Recipient: <span className="font-semibold text-[#14211C]">{lead.mobile}</span>
              </span>

              <Button
                type="submit"
                size="sm"
                className={`text-white text-xs font-bold h-7 px-3 rounded-md cursor-pointer ${
                  msgChannel === "whatsapp"
                    ? "bg-[#25D366] hover:bg-[#20ba5a]"
                    : "bg-[#0F766E] hover:bg-[#0d655e]"
                }`}
              >
                <Send className="size-3 mr-1" />
                {msgChannel === "whatsapp" ? "Send WhatsApp" : "Send Email"}
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Chronological Stream Header & Filter */}
      <div className="flex items-center justify-between pt-2 border-t border-[#EEF1EF]">
        <span className="text-xs font-bold text-[#14211C] uppercase tracking-wider flex items-center gap-1.5">
          <span>Customer Activity &amp; Communication Stream</span>
        </span>

        {/* Filter Pills */}
        <div className="flex items-center gap-1 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => setFilterType("all")}
            className={`px-2 py-0.5 rounded-full cursor-pointer transition-all ${
              filterType === "all"
                ? "bg-[#14211C] text-white"
                : "bg-[#EEF1EF] text-[#5B6B65] hover:text-[#14211C]"
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilterType("internal_note")}
            className={`px-2 py-0.5 rounded-full cursor-pointer transition-all ${
              filterType === "internal_note"
                ? "bg-[#D97706] text-white"
                : "bg-[#EEF1EF] text-[#5B6B65] hover:text-[#14211C]"
            }`}
          >
            Notes
          </button>
          <button
            type="button"
            onClick={() => setFilterType("message")}
            className={`px-2 py-0.5 rounded-full cursor-pointer transition-all ${
              filterType === "message"
                ? "bg-[#0F766E] text-white"
                : "bg-[#EEF1EF] text-[#5B6B65] hover:text-[#14211C]"
            }`}
          >
            Messages
          </button>
        </div>
      </div>

      {/* Feed Stream */}
      <div className="space-y-3">
        {filteredMessages.length === 0 ? (
          <div className="text-center py-6 text-xs text-[#8A9993]">
            No communication logged yet for this lead.
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const timeFormatted = new Date(msg.createdAt).toLocaleDateString("en-IN", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })

            // 1. Internal Note
            if (msg.type === "internal_note") {
              return (
                <div
                  key={msg.id}
                  className="p-3 rounded-xl bg-[#FEFCE8] border border-[#FEF08A] text-xs shadow-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] text-[#A16207]">
                    <span className="font-bold text-[#854D0E] flex items-center gap-1.5">
                      <Lock className="size-3 text-[#B45309]" />
                      {msg.authorName}{" "}
                      <span className="font-normal text-[#A16207]">· Internal Note</span>
                    </span>
                    <span className="text-[10px] text-[#A16207]/80">{timeFormatted}</span>
                  </div>

                  <p className="text-[#713F12] leading-relaxed font-medium">
                    {msg.content}
                  </p>

                  {msg.mentions && msg.mentions.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {msg.mentions.map((m) => (
                        <span
                          key={m}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF08A] text-[#854D0E] border border-[#FDE047]"
                        >
                          <AtSign className="size-2.5" />
                          {m}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )
            }

            // 2. Client Message (WhatsApp or Email)
            if (msg.type === "message") {
              const isWhatsApp = msg.channel === "whatsapp"
              return (
                <div
                  key={msg.id}
                  className={`p-3 rounded-xl text-xs shadow-xs space-y-1.5 ${
                    isWhatsApp
                      ? "bg-[#F0FDF4] border border-[#BBF7D0]"
                      : "bg-[#EFF6FF] border border-[#BFDBFE]"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={`font-bold flex items-center gap-1.5 ${
                        isWhatsApp ? "text-[#166534]" : "text-[#1E40AF]"
                      }`}
                    >
                      {isWhatsApp ? (
                        <MessageSquare className="size-3 text-[#25D366]" />
                      ) : (
                        <Mail className="size-3 text-blue-600" />
                      )}
                      <span>
                        Sent via {isWhatsApp ? "WhatsApp" : "Email"} by {msg.authorName}
                      </span>
                    </span>
                    <span className="text-[10px] text-[#64748B]">{timeFormatted}</span>
                  </div>

                  <p
                    className={`leading-relaxed whitespace-pre-wrap ${
                      isWhatsApp ? "text-[#14532D]" : "text-[#1E3A8A]"
                    }`}
                  >
                    {msg.content}
                  </p>
                </div>
              )
            }

            // 3. Automated System Log / Audit
            return (
              <div
                key={msg.id}
                className="flex items-start gap-2.5 p-2 rounded-lg bg-[#FAFBF9] border border-[#EEF1EF] text-[11px] text-[#5B6B65]"
              >
                <div className="size-5 rounded-full bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center shrink-0 mt-0.5">
                  <Zap className="size-3" />
                </div>
                <div className="flex-1">
                  <span className="text-[#14211C] font-medium leading-relaxed">
                    {msg.content}
                  </span>
                  <span className="text-[10px] text-[#8A9993] block mt-0.5">
                    {timeFormatted}
                  </span>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
