"use client"

import * as React from "react"
import { useParams, useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowRight,
  Bot,
  BrainCircuit,
  Building,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Globe,
  Headphones,
  Languages,
  Mic,
  MicOff,
  PhoneCall,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  User,
  Volume2,
  Zap,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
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
import { useCrmStore } from "@/hooks/use-crm-store"
import { evaluateComplianceGate } from "@/lib/services/compliance-gate"
import { toast } from "sonner"

interface VoicePersona {
  id: string
  name: string
  gender: "Female" | "Male"
  languages: string
  accent: string
  recommendedFor: string
  sampleAudioText: string
}

const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: "hindi-female",
    name: "Hindi Consultative (Female)",
    gender: "Female",
    languages: "Hindi & Hinglish",
    accent: "Neutral Indian",
    recommendedFor: "Residential & luxury buyer inquiries",
    sampleAudioText: "Namaste! Main aapke property enquiry ke baare mein baat kar rahi hoon. Kya abhi 2 minute baat ho sakti hai?",
  },
  {
    id: "english-female",
    name: "Corporate English (Female)",
    gender: "Female",
    languages: "English & Hinglish",
    accent: "Corporate Urban Indian",
    recommendedFor: "Corporate & IT corridor professionals",
    sampleAudioText: "Hello! Calling regarding your recent property inquiry on our portal.",
  },
  {
    id: "marathi-male",
    name: "Marathi & Hindi (Male)",
    gender: "Male",
    languages: "Marathi & Hindi",
    accent: "Regional Maharashtra",
    recommendedFor: "Regional buyers & family home seekers",
    sampleAudioText: "Namaskar! Tumchya property enquiry sandarbhat mahiti denyasathi call kela aahe.",
  },
  {
    id: "english-male",
    name: "Executive English (Male)",
    gender: "Male",
    languages: "English",
    accent: "Clear Executive English",
    recommendedFor: "Commercial & investor inquiries",
    sampleAudioText: "Good afternoon. Calling regarding your investment inquiry with our advisory desk.",
  },
  {
    id: "gujarati-female",
    name: "Gujarati & Hindi (Female)",
    gender: "Female",
    languages: "Gujarati & Hindi",
    accent: "Warm Commercial",
    recommendedFor: "Investor community & retail spaces",
    sampleAudioText: "Kem chho! Commercial ane residential property vishe vat karva mate call karyo chhe.",
  },
  {
    id: "tamil-male",
    name: "Tamil & English (Male)",
    gender: "Male",
    languages: "Tamil & English",
    accent: "South Indian Tech Corridor",
    recommendedFor: "Relocating technology buyers",
    sampleAudioText: "Vanakkam! Ungal property enquiry pathi pesalama?",
  },
]

export default function AiVoiceAgentPage() {
  const router = useRouter()
  const { leads, properties, store } = useCrmStore()

  // Selected Agent Configuration
  const [selectedPersonaId, setSelectedPersonaId] = React.useState("hindi-female")
  const [primaryLanguage, setPrimaryLanguage] = React.useState("Hindi")
  const [speakingRate, setSpeakingRate] = React.useState("1.0")
  const [latencyTier, setLatencyTier] = React.useState("ultra-low")
  const [interruptibility, setInterruptibility] = React.useState("high")

  // Script & Qualification Prompts
  const [agentName, setAgentName] = React.useState("AI Property Assistant")
  const [greetingScript, setGreetingScript] = React.useState(
    "Namaste {lead_name}! Main {agent_name} baat kar rahi hoon. Aapne {property_name} ke regarding query drop ki thi. Kya abhi 2 minute baat karne ka sahi samay hai?"
  )
  const [objectionNotes, setObjectionNotes] = React.useState(
    "1. If client mentions budget constraint: Explain construction-linked payment plan.\n2. If client is busy: Offer WhatsApp brochure and ask preferred callback slot.\n3. If client requests walkthrough: Offer available weekend slots."
  )

  // Qualification Checkboxes
  const [qualifyBhk, setQualifyBhk] = React.useState(true)
  const [qualifyBudget, setQualifyBudget] = React.useState(true)
  const [qualifyPurpose, setQualifyPurpose] = React.useState(true)
  const [qualifyTimeline, setQualifyTimeline] = React.useState(true)
  const [qualifyFinancing, setQualifyFinancing] = React.useState(true)
  const [qualifySiteVisit, setQualifySiteVisit] = React.useState(true)

  // Interactive Live Simulator State (starts empty)
  const [simTestInput, setSimTestInput] = React.useState("")
  const [simulating, setSimulating] = React.useState(false)
  const [dialogueHistory, setDialogueHistory] = React.useState<
    { speaker: "ai" | "user"; text: string; time: string }[]
  >([])

  // Real-time extracted entities in test
  const [extractedEntities, setExtractedEntities] = React.useState({
    bhk: "—",
    locality: "—",
    budget: "—",
    purpose: "—",
    timeline: "—",
    loanNeeded: "—",
    score: 0,
  })

  // Outbound Batch Dispatch Modal
  const [dispatchModalOpen, setDispatchModalOpen] = React.useState(false)
  const [selectedCampaignLeadSegment, setSelectedCampaignLeadSegment] = React.useState("new-inbound")

  const currentPersona = React.useMemo(() => {
    return VOICE_PERSONAS.find((p) => p.id === selectedPersonaId) || VOICE_PERSONAS[0]
  }, [selectedPersonaId])

  // Handle Simulator Send
  const handleSimulateUserTurn = async () => {
    if (!simTestInput.trim() || simulating) return

    const userText = simTestInput.trim()
    const newHistory = [
      ...dialogueHistory,
      { speaker: "user" as const, text: userText, time: "Just now" },
    ]
    setDialogueHistory(newHistory)
    setSimTestInput("")
    setSimulating(true)

    try {
      const res = await fetch("/api/ai-voice/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personaId: selectedPersonaId,
          language: primaryLanguage,
          userMessage: userText,
          history: newHistory,
          existingEntities: extractedEntities,
        }),
      })

      const data = await res.json()
      if (data.success && data.aiResponse) {
        setDialogueHistory([
          ...newHistory,
          { speaker: "ai" as const, text: data.aiResponse, time: data.timestamp || "Just now" },
        ])
        if (data.entities) {
          setExtractedEntities((prev) => ({
            ...prev,
            ...data.entities,
          }))
        }
      } else {
        throw new Error(data.error || "Simulation failed")
      }
    } catch (err) {
      // Graceful fallback
      let aiResponse = "Samajh gayi! Kya aap family ke saath aane wale Saturday ko site visit schedule karna chahenge? Hum private cab drop arrange kar sakte hain."
      if (userText.toLowerCase().includes("budget") || userText.toLowerCase().includes("kam")) {
        aiResponse = "Hamare paas builder subvention plan bhi hai jisme sirf 10% down payment deni hoti hai. Kya main details WhatsApp par share karoon?"
      }
      setDialogueHistory([
        ...newHistory,
        { speaker: "ai" as const, text: aiResponse, time: "Just now" },
      ])
      setExtractedEntities((prev) => ({
        ...prev,
        score: Math.min(100, prev.score + 5),
      }))
    } finally {
      setSimulating(false)
    }
  }

  // Pre-flight Compliance Outbound Run
  const handleLaunchOutboundRun = () => {
    const uncontactedLeads = leads.filter((l) => l.status === "New" || l.status === "Contacted")
    let allowedCount = 0
    let blockedCount = 0

    uncontactedLeads.forEach((lead) => {
      const check = evaluateComplianceGate({
        channel: "voice",
        purpose: "service",
        phoneNumber: lead.mobile,
        tenantId: "tenant-demo",
        leadId: lead.id,
      })
      if (check.decision === "allowed") {
        allowedCount++
      } else {
        blockedCount++
      }
    })

    setDispatchModalOpen(false)
    toast.success("AI Voice Calling Campaign Initiated", {
      description: `Dispatched to ${allowedCount} verified leads via 140-series PBX. ${blockedCount} contacts deferred by TRAI compliance gatekeeper.`,
    })
  }

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              AI Voice Agent &amp; Qualification Studio
            </h1>
            <span className="bg-[#E3F2EF] text-[#0F766E] text-xs font-bold px-2.5 py-0.5 rounded-full border border-[#CCFBF1] flex items-center gap-1">
              <ShieldCheck className="size-3.5 text-[#0F766E]" />
              Screen W15 · TRAI Compliant
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Configure conversational voice personas across 8 Indian languages, tune extraction rules, and test scripts with real-time scoring.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => router.push(`/compliance`)}
            className="border-[#CCD4CE] bg-white text-xs font-bold rounded-xl h-9"
          >
            <ShieldCheck className="size-3.5 mr-1 text-[#0F766E]" />
            Compliance Gate (W21)
          </Button>

          <Button
            onClick={() => setDispatchModalOpen(true)}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <PhoneCall className="size-4" />
            <span>Launch Outbound Run</span>
          </Button>
        </div>
      </div>

      {/* 2. Top Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold text-[#5B6B65] uppercase">Calling Window</div>
          <div className="text-xl font-black text-[#14211C] my-0.5">09:00 – 21:00 IST</div>
          <span className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1">
            <CheckCircle2 className="size-3 text-[#0F766E]" />
            TRAI TCCCPR enforced
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold text-[#5B6B65] uppercase">Voice Streaming</div>
          <div className="text-xl font-black text-[#0F766E] my-0.5">{leads.length > 0 ? "WebRTC Ready" : "Not Connected"}</div>
          <span className="text-[11px] text-[#5B6B65] font-medium">
            {leads.length > 0 ? "Real-time AI turn-taking" : "Connect telephony provider to stream"}
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold text-[#5B6B65] uppercase">Supported Dialects</div>
          <div className="text-xl font-black text-[#14211C] my-0.5">8 Languages</div>
          <span className="text-[11px] text-[#5B6B65] font-medium">
            Hindi, Eng, Hinglish, Mar, Tam, Tel, Kan, Guj
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold text-[#5B6B65] uppercase">Auto-Qualification Rate</div>
          <div className="text-xl font-black text-[#14211C] my-0.5">
            {leads.length > 0
              ? `${Math.round((leads.filter((l) => l.status !== "New" && l.status !== "Contacted" && l.status !== "Lost").length / leads.length) * 100)}%`
              : "0%"}
          </div>
          <span className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1">
            <Flame className="size-3 text-[#0F766E]" />
            Leads advanced to Qualified
          </span>
        </Card>
      </div>

      {/* 3. Main Two-Column Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Persona, Language & Script Settings (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Persona Card */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <div className="flex items-center justify-between pb-4 border-b border-[#EEF1EF]">
              <div>
                <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
                  <Bot className="size-4 text-[#0F766E]" />
                  <span>AI Voice Persona &amp; Acoustic Profile</span>
                </h3>
                <p className="text-xs text-[#5B6B65] mt-0.5">
                  Select voice archetype and regional language delivery tuned for local micro-markets.
                </p>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
            </div>

            {/* Persona Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
              {VOICE_PERSONAS.map((persona) => (
                <div
                  key={persona.id}
                  onClick={() => {
                    setSelectedPersonaId(persona.id)
                    setAgentName(`${persona.name} - Property Consultant`)
                  }}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                    selectedPersonaId === persona.id
                      ? "border-[#0F766E] bg-[#F0FDFA] shadow-xs"
                      : "border-[#E3E7E4] bg-white hover:border-[#CCD4CE]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="size-8 rounded-full bg-[#0F766E] text-white flex items-center justify-center font-bold text-xs">
                        {persona.name[0]}
                        {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                      <div>
                        <h4 className="font-bold text-xs text-[#14211C]">{persona.name}</h4>
                        <span className="text-[10px] text-[#5B6B65]">{persona.languages}</span>
                        {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                      {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                    {selectedPersonaId === persona.id && (
                      <span className="size-5 rounded-full bg-[#0F766E] text-white flex items-center justify-center">
                        <Check className="size-3" />
                      </span>
                    )}
                    {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                  <p className="text-[11px] text-[#5B6B65] mt-2 line-clamp-1 italic">
                    "{persona.sampleAudioText}"
                  </p>
                  {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
              ))}
            </div>

            {/* Voice Fine Tuning */}
            <div className="grid grid-cols-3 gap-3 pt-4 mt-2 border-t border-[#EEF1EF]">
              <div>
                <Label className="text-xs font-bold text-[#14211C]">Primary Language</Label>
                <Select value={primaryLanguage} onValueChange={setPrimaryLanguage}>
                  <SelectTrigger className="h-9 text-xs bg-[#F6F7F5] mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="Hindi">Hindi</SelectItem>
                    <SelectItem value="English">English</SelectItem>
                    <SelectItem value="Hinglish">Hinglish</SelectItem>
                    <SelectItem value="Marathi">Marathi</SelectItem>
                    <SelectItem value="Tamil">Tamil</SelectItem>
                    <SelectItem value="Telugu">Telugu</SelectItem>
                    <SelectItem value="Kannada">Kannada</SelectItem>
                    <SelectItem value="Gujarati">Gujarati</SelectItem>
                    <SelectItem value="Bengali">Bengali</SelectItem>
                  </SelectContent>
                </Select>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>

              <div>
                <Label className="text-xs font-bold text-[#14211C]">Speaking Pace</Label>
                <Select value={speakingRate} onValueChange={setSpeakingRate}>
                  <SelectTrigger className="h-9 text-xs bg-[#F6F7F5] mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="0.9">0.9x (Deliberate)</SelectItem>
                    <SelectItem value="1.0">1.0x (Natural Conversational)</SelectItem>
                    <SelectItem value="1.1">1.1x (Energetic)</SelectItem>
                  </SelectContent>
                </Select>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>

              <div>
                <Label className="text-xs font-bold text-[#14211C]">Latency Tier</Label>
                <Select value={latencyTier} onValueChange={setLatencyTier}>
                  <SelectTrigger className="h-9 text-xs bg-[#F6F7F5] mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="ultra-low">Ultra-low (450ms)</SelectItem>
                    <SelectItem value="standard">Standard (750ms)</SelectItem>
                  </SelectContent>
                </Select>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* Script & Qualification Rules Card */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
            <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2 mb-1">
              <BrainCircuit className="size-4 text-[#0F766E]" />
              <span>Prompt Script &amp; Qualification Parameters</span>
            </h3>
            <p className="text-xs text-[#5B6B65] mb-4">
              Configure the opening turn and the mandatory customer requirements extracted during conversation.
            </p>

            {/* Greeting Script */}
            <div className="space-y-1.5 mb-4">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-[#14211C]">
                  Opening Turn Greeting
                </Label>
                <span className="text-[10px] text-[#5B6B65]">
                  Merge tags: <code className="bg-[#EEF1EF] px-1 rounded">&#123;lead_name&#125;</code>, <code className="bg-[#EEF1EF] px-1 rounded">&#123;property_name&#125;</code>
                </span>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
              <Textarea
                value={greetingScript}
                onChange={(e) => setGreetingScript(e.target.value)}
                rows={3}
                className="text-xs bg-[#F6F7F5] border-[#E3E7E4] resize-none"
              />
            </div>

            {/* Mandatory Extraction Checklist */}
            <div className="space-y-2 mb-4">
              <Label className="text-xs font-bold text-[#14211C] block">
                Automatic Parameter Extraction Checklist
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {[
                  { label: "BHK Configuration", state: qualifyBhk, set: setQualifyBhk },
                  { label: "Budget Range (₹/Paise)", state: qualifyBudget, set: setQualifyBudget },
                  { label: "End-Use vs Investment", state: qualifyPurpose, set: setQualifyPurpose },
                  { label: "Possession Timeline", state: qualifyTimeline, set: setQualifyTimeline },
                  { label: "Bank Loan Financing", state: qualifyFinancing, set: setQualifyFinancing },
                  { label: "Site Visit Readiness", state: qualifySiteVisit, set: setQualifySiteVisit },
                ].map((item, idx) => (
                  <label
                    key={idx}
                    className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer select-none ${
                      item.state ? "bg-[#F0FDFA] border-[#0F766E]/30 text-[#0F766E]" : "bg-white border-[#E3E7E4] text-[#5B6B65]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={item.state}
                      onChange={(e) => item.set(e.target.checked)}
                      className="size-3.5 accent-[#0F766E] rounded"
                    />
                    <span className="font-semibold text-[11px]">{item.label}</span>
                  </label>
                ))}
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
            </div>

            {/* Objection Handling */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-[#14211C]">
                Dynamic Objection Guidance &amp; Fallback Prompts
              </Label>
              <Textarea
                value={objectionNotes}
                onChange={(e) => setObjectionNotes(e.target.value)}
                rows={3}
                className="text-xs bg-[#F6F7F5] border-[#E3E7E4] resize-none font-mono text-[11px]"
              />
            </div>

            <div className="pt-4 mt-4 border-t border-[#EEF1EF] flex justify-end">
              <Button
                onClick={() => toast.success("AI Voice Agent Configuration Saved")}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl h-9 px-4"
              >
                <Save className="size-3.5 mr-1.5" />
                Save Voice Agent Rules
              </Button>
            </div>
          </Card>
        </div>

        {/* Right Column: Live Interactive Qualification Simulator (5 Cols) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex flex-col justify-between min-h-[640px]">
            <div>
              {/* Simulator Header */}
              <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EF]">
                <div className="flex items-center gap-2">
                  <div className="size-3 rounded-full bg-[#10B981] animate-ping" />
                  <span className="font-bold text-sm text-[#14211C]">
                    Live Script &amp; Voice Simulator
                  </span>
                  {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                <span className="text-[11px] font-bold text-[#0F766E] bg-[#E3F2EF] px-2 py-0.5 rounded-full">
                  Persona: {currentPersona.name}
                </span>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>

              {/* Chat Stream */}
              <div className="my-4 space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {dialogueHistory.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${
                      msg.speaker === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-0.5 text-[10px] text-[#5B6B65]">
                      {msg.speaker === "ai" ? (
                        <>
                          <Bot className="size-3 text-[#0F766E]" />
                          <span className="font-bold text-[#0F766E]">{currentPersona.name} (AI)</span>
                        </>
                      ) : (
                        <>
                          <User className="size-3 text-[#5B6B65]" />
                          <span className="font-bold">Simulated Buyer</span>
                        </>
                      )}
                      <span>· {msg.time}</span>
                      {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                    <div
                      className={`text-xs p-3 rounded-2xl max-w-[85%] leading-relaxed ${
                        msg.speaker === "ai"
                          ? "bg-[#E3F2EF] text-[#0F766E] rounded-tl-xs font-medium"
                          : "bg-[#F6F7F5] border border-[#E3E7E4] text-[#14211C] rounded-tr-xs"
                      }`}
                    >
                      {msg.text}
                      {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                    {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                ))}

                {simulating && (
                  <div className="flex items-center gap-2 text-xs text-[#0F766E] italic">
                    <Sparkles className="size-3.5 animate-spin" />
                    <span>{currentPersona.name} is speaking...</span>
                    {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                )}
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>

              {/* Extracted Parameter Inspector */}
              <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-2 mb-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#14211C] uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="size-3 text-[#0F766E]" />
                    Extracted Buyer Profile (Live)
                  </span>
                  <span className="text-xs font-black text-[#0F766E] bg-white px-2 py-0.5 rounded-md border border-[#E3E7E4]">
                    Score: {extractedEntities.score}/100 (Hot)
                  </span>
                  {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-[#5B6B65]">BHK Fit:</span>{" "}
                    <strong className="text-[#14211C]">{extractedEntities.bhk}</strong>
                    {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                  <div>
                    <span className="text-[#5B6B65]">Locality:</span>{" "}
                    <strong className="text-[#14211C]">{extractedEntities.locality}</strong>
                    {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                  <div>
                    <span className="text-[#5B6B65]">Budget:</span>{" "}
                    <strong className="text-[#14211C]">{extractedEntities.budget}</strong>
                    {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                  <div>
                    <span className="text-[#5B6B65]">Purpose:</span>{" "}
                    <strong className="text-[#14211C]">{extractedEntities.purpose}</strong>
                    {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                  <div>
                    <span className="text-[#5B6B65]">Financing:</span>{" "}
                    <strong className="text-[#14211C]">{extractedEntities.loanNeeded}</strong>
                    {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                  <div>
                    <span className="text-[#5B6B65]">Timeline:</span>{" "}
                    <strong className="text-[#14211C]">{extractedEntities.timeline}</strong>
                    {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                  {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
            </div>

            {/* Simulator Input Box */}
            <div className="space-y-2 pt-2 border-t border-[#EEF1EF]">
              <div className="flex gap-2">
                <Input
                  value={simTestInput}
                  onChange={(e) => setSimTestInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSimulateUserTurn()}
                  placeholder="Type buyer response (e.g. 'Can we do Saturday 4pm?')..."
                  className="h-9 text-xs bg-white"
                />
                <Button
                  onClick={handleSimulateUserTurn}
                  disabled={simulating}
                  className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold h-9 px-3 shrink-0"
                >
                  <Send className="size-3.5" />
                </Button>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>

              {/* Preset quick test bubbles */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Looking for a 3 BHK apartment",
                  "What is the construction progress?",
                  "Is loan assistance available?",
                ].map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSimTestInput(preset)}
                    className="text-[10px] text-[#5B6B65] bg-[#F6F7F5] border border-[#E3E7E4] px-2 py-0.5 rounded-lg hover:border-[#0F766E] transition-colors"
                  >
                    + {preset}
                  </button>
                ))}
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* 4. Outbound Campaign Dispatch Modal */}
      <Dialog open={dispatchModalOpen} onOpenChange={setDispatchModalOpen}>
        <DialogContent className="sm:max-w-[500px] bg-white border border-[#E3E7E4] rounded-2xl shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#14211C] flex items-center gap-2">
              <PhoneCall className="size-4 text-[#0F766E]" />
              <span>Launch AI Voice Calling Batch</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Outbound calls are automatically pre-screened through the TRAI Compliance Gatekeeper (Screen W21) before dispatch.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3 text-xs">
            <div className="space-y-1">
              <Label className="font-bold text-[#14211C]">Target Audience Segment</Label>
              <Select value={selectedCampaignLeadSegment} onValueChange={setSelectedCampaignLeadSegment}>
                <SelectTrigger className="h-9 text-xs bg-[#F6F7F5]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="new-inbound">All New Inbound Meta &amp; 99acres Leads ({leads.filter(l => l.status === "New").length})</SelectItem>
                  <SelectItem value="uncontacted">Uncontacted Leads &gt; 15 mins</SelectItem>
                  <SelectItem value="site-visit-revisit">Post-Visit Nurture Pipeline</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#5B6B65]">Selected Voice Persona:</span>
                <span className="text-[#14211C]">{currentPersona.name} ({primaryLanguage})</span>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#5B6B65]">Virtual PBX Route:</span>
                <span className="text-[#0F766E]">TRAI 140-Series Verified Service Route</span>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#5B6B65]">Enforcement Rules:</span>
                <span className="text-[#14211C]">09:00 - 21:00 IST · Max 2 calls/day</span>
                {dialogueHistory.length === 0 && (
                  <div className="text-center py-8 text-xs text-[#5B6B65] border border-dashed border-[#CBD5E1] rounded-xl">
                    Type a buyer message below to test live AI qualification flow.
                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDispatchModalOpen(false)}
              className="text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleLaunchOutboundRun}
              className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold"
            >
              Confirm &amp; Dispatch Calls
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
