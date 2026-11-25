"use client"

import * as React from "react"
import { useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
} from "lucide-react"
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
import { toast } from "sonner"
import { gharsetuStore } from "@/lib/mock/store"
import { setActiveAgentSession, useAgentList, AgentProfile, INITIAL_AGENTS } from "@/hooks/use-active-agent"

export default function CanonicalAgentLoginPage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const companySlug =
    (Array.isArray(params.company) ? params.company[0] : params.company) || "dashboard-realty-hub"
  const redirectTarget = searchParams.get("redirect") || `/c/${companySlug}/dashboard`

  const presetAgents = useAgentList()

  const [activeTab, setActiveTab] = useState<"signin" | "signup">("signin")
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")

  // Sign In Form State
  const [signInEmail, setSignInEmail] = useState("sameer.khan@gharsetu.com")
  const [signInPassword, setSignInPassword] = useState("agent123")

  // New Agent Registration Form State
  const [signUpName, setSignUpName] = useState("")
  const [signUpEmail, setSignUpEmail] = useState("")
  const [signUpPhone, setSignUpPhone] = useState("+91 ")
  const [signUpTerritory, setSignUpTerritory] = useState("Baner & Wakad 3BHKs")
  const [signUpRole, setSignUpRole] = useState("SALES_AGENT")
  const [signUpPassword, setSignUpPassword] = useState("")

  // Set Agent Session helper
  const establishAgentSession = (agent: {
    name: string
    email: string
    role: string
    territory?: string
    phone?: string
  }) => {
    setActiveAgentSession({
      name: agent.name,
      email: agent.email,
      role: agent.role,
      territory: agent.territory || "Pune Hub",
      phone: agent.phone || "+91 98220 11223",
      avatar: `/avatars/${agent.name.toLowerCase().split(" ")[0]}.jpg`,
    })

    return {
      name: agent.name,
      email: agent.email,
      role: agent.role,
      territory: agent.territory || "Pune Hub",
    }
  }

  // 1-Tap Preset Agent Login
  const handleSelectPreset = (agent: AgentProfile) => {
    setSignInEmail(agent.email)
    setSignInPassword("agent123")
    setError("")

    establishAgentSession(agent)

    toast.success(`Authenticated as ${agent.name}`, {
      description: `${agent.role} · Accessing CRM Dashboard...`,
    })

    setTimeout(() => {
      router.push(redirectTarget)
      router.refresh()
    }, 300)
  }

  // Standard Sign In
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setIsLoading(true)

    try {
      const matched = presetAgents.find(
        (a) => a.email.toLowerCase() === signInEmail.trim().toLowerCase()
      )
      const agentName = matched
        ? matched.name
        : signInEmail.split("@")[0].replace(/\./g, " ").replace(/\b\w/g, (c) => c.toUpperCase())

      const session = establishAgentSession({
        name: agentName,
        email: signInEmail.trim(),
        role: matched ? matched.role : "Property Consultant",
        territory: matched ? matched.territory : "Pune Central",
      })

      toast.success("Agent Authentication Successful", {
        description: `Welcome back, ${session.name}! Access granted.`,
      })

      router.push(redirectTarget)
      router.refresh()
    } catch {
      setError("Authentication failed. Please verify credentials.")
    } finally {
      setIsLoading(false)
    }
  }

  // New Agent Onboarding & Registration
  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (!signUpName.trim() || !signUpEmail.trim()) {
      setError("Please provide your full name and official work email.")
      return
    }

    setIsLoading(true)

    try {
      const roleDisplay = signUpRole === "SALES_MANAGER" ? "Sales Team Lead" : "Property Consultant"

      const newAgentSession = establishAgentSession({
        name: signUpName.trim(),
        email: signUpEmail.trim(),
        phone: signUpPhone.trim(),
        territory: signUpTerritory,
        role: roleDisplay,
      })

      // Record onboarding activity in the live CRM store
      gharsetuStore.addActivity({
        leadId: "lead-1",
        type: "note",
        title: `New Agent Onboarded: ${signUpName.trim()}`,
        description: `${signUpName.trim()} registered as ${roleDisplay} for ${signUpTerritory}. Workspace provisioned with full pipeline access.`,
        createdByName: signUpName.trim(),
      })

      toast.success("New Agent Workspace Provisioned!", {
        description: `Welcome to Gharsetu, ${signUpName.trim()}! Redirecting to your active dashboard...`,
      })

      setTimeout(() => {
        router.push(redirectTarget)
        router.refresh()
      }, 400)
    } catch {
      setError("Failed to register agent. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F7F5] text-[#14211C] flex items-center justify-center p-4 sm:p-8">
      <div className="flex flex-col md:flex-row max-w-[1020px] w-full rounded-2xl overflow-hidden shadow-xl border border-[#E3E7E4] bg-white">
        {/* ================= LEFT BRANDING PANEL ================= */}
        <div className="md:w-[45%] bg-gradient-to-br from-[#0F2F2A] via-[#0D4B44] to-[#0F766E] p-8 sm:p-10 text-white flex flex-col justify-between relative overflow-hidden">
          {/* Decorative Glow */}
          <div className="absolute top-0 right-0 -mt-10 -mr-10 w-48 h-48 rounded-full bg-white/10 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-48 h-48 rounded-full bg-[#5EEAD4]/10 blur-3xl pointer-events-none" />

          <div className="relative z-10">
            {/* Logo */}
            <div className="flex items-center gap-2.5 mb-8">
              <div className="size-10 rounded-xl bg-white/15 flex items-center justify-center shadow-inner border border-white/20">
                <Building2 className="size-5 text-white" />
              </div>
              <div>
                <div className="text-xl font-bold tracking-tight text-white">GHARSETU</div>
                <div className="text-[10px] tracking-widest text-[#A7D7CD] font-semibold uppercase">
                  Real Estate CRM · Pune Hub
                </div>
              </div>
            </div>

            {/* MahaRERA Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/15 text-[#CFE3DE] border border-white/20 mb-4">
              <ShieldCheck className="size-3.5 text-[#5EEAD4]" />
              <span>MahaRERA Agent Reg: A52100018902</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold mb-3 leading-tight tracking-tight text-white">
              {activeTab === "signin" ? "Agent Authentication Portal" : "Join Pune's Top Realty Advisory"}
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CFE3DE] mb-6">
              Single unified gateway for all property consultants, team managers, and new agent onboarding.
            </p>

            {/* Platform Features */}
            <div className="space-y-3 pt-2">
              {[
                "15-Minute Speed-to-Lead WhatsApp SLA",
                "AI Smart Matches for 6 Verified Pune Projects",
                "Real-Time 50/50 Co-Broking MLS & Brokerage Split",
                "MahaRERA & DPDP Act 2023 Statutory Compliance",
              ].map((text, i) => (
                <div key={i} className="flex items-center gap-2.5 text-xs text-white/95">
                  <div className="size-5 rounded-full bg-[#5EEAD4]/20 flex items-center justify-center shrink-0 border border-[#5EEAD4]/40">
                    <CheckCircle2 className="size-3 text-[#5EEAD4]" />
                  </div>
                  <span className="font-medium">{text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Footer Address */}
          <div className="mt-8 pt-4 border-t border-white/15 text-[11px] text-[#A7D7CD] relative z-10 flex items-center gap-2">
            <MapPin className="size-3.5 text-[#5EEAD4] shrink-0" />
            <span>Unit 402, Supreme Headworks, Baner-Pashan Link Road, Pune 411045</span>
          </div>
        </div>

        {/* ================= RIGHT FORM PANEL ================= */}
        <div className="flex-1 p-6 sm:p-10 flex flex-col justify-center bg-white">
          {/* Tab Switcher */}
          <div className="flex bg-[#EEF1EF] rounded-xl p-1 mb-6 w-full max-w-sm">
            <button
              type="button"
              onClick={() => {
                setActiveTab("signin")
                setError("")
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === "signin"
                  ? "bg-white text-[#0F766E] shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              <UserCheck className="size-3.5" />
              <span>Agent Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("signup")
                setError("")
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === "signup"
                  ? "bg-white text-[#0F766E] shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              <UserPlus className="size-3.5" />
              <span>New Agent Onboarding</span>
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          {activeTab === "signin" ? (
            /* ================= SIGN IN TAB ================= */
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#14211C]">Sign in to your Agent Workspace</h2>
                <p className="text-xs text-[#5B6B65] mt-0.5">
                  Pick a 1-tap verified agent profile for instant testing or enter your email below.
                </p>
              </div>

              {/* 1-Tap Quick Profiles */}
              <div className="p-3.5 bg-[#F6F7F5] border border-[#E3E7E4] rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#14211C] flex items-center gap-1.5">
                    <Sparkles className="size-3.5 text-[#0F766E]" />
                    1-Tap Fast Agent Login (Instant Access)
                  </span>
                  <span className="text-[10px] text-[#5B6B65]">Click to authenticate</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {presetAgents.map((agent) => (
                    <button
                      key={agent.email}
                      type="button"
                      onClick={() => handleSelectPreset(agent)}
                      className="p-2 rounded-lg bg-white border border-[#CCD4CE] hover:border-[#0F766E] hover:bg-[#F1F8F6] text-left transition-all cursor-pointer flex items-center gap-2.5 group"
                    >
                      <div
                        className={`size-7 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0 ${agent.bg}`}
                      >
                        {agent.initials}
                      </div>
                      <div className="truncate">
                        <div className="font-bold text-xs text-[#14211C] group-hover:text-[#0F766E] truncate">
                          {agent.name}
                        </div>
                        <div className="text-[10px] text-[#5B6B65] truncate">{agent.role}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative my-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#EEF1EF]" />
                </div>
                <div className="relative flex justify-center text-[10px] uppercase tracking-wider text-[#5B6B65]">
                  <span className="bg-white px-2">Or enter credentials</span>
                </div>
              </div>

              {/* Form */}
              <form onSubmit={handleSignIn} className="space-y-3.5 text-xs">
                <div>
                  <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Work Email</Label>
                  <div className="relative">
                    <Mail className="size-4 text-[#5B6B65] absolute left-3 top-2.5" />
                    <Input
                      type="email"
                      value={signInEmail}
                      onChange={(e) => setSignInEmail(e.target.value)}
                      placeholder="name@gharsetu.com"
                      className="pl-9 h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Password</Label>
                  <div className="relative">
                    <Lock className="size-4 text-[#5B6B65] absolute left-3 top-2.5" />
                    <Input
                      type={showPassword ? "text" : "password"}
                      value={signInPassword}
                      onChange={(e) => setSignInPassword(e.target.value)}
                      className="pl-9 pr-9 h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-[#5B6B65] hover:text-[#14211C]"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold text-xs h-10 rounded-lg shadow-sm cursor-pointer mt-2"
                >
                  {isLoading ? "Authenticating..." : "Sign In & Access Dashboard"}
                </Button>
              </form>
            </div>
          ) : (
            /* ================= NEW AGENT ONBOARDING TAB ================= */
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#14211C]">New Agent Onboarding</h2>
                <p className="text-xs text-[#5B6B65] mt-0.5">
                  Register your personal agent profile to test with your own persona and pipeline.
                </p>
              </div>

              <form onSubmit={handleSignUp} className="space-y-3 text-xs">
                <div>
                  <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Full Name</Label>
                  <div className="relative">
                    <User className="size-4 text-[#5B6B65] absolute left-3 top-2.5" />
                    <Input
                      value={signUpName}
                      onChange={(e) => setSignUpName(e.target.value)}
                      placeholder="e.g. Rahul Patil"
                      className="pl-9 h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Work Email</Label>
                    <div className="relative">
                      <Mail className="size-4 text-[#5B6B65] absolute left-3 top-2.5" />
                      <Input
                        type="email"
                        value={signUpEmail}
                        onChange={(e) => setSignUpEmail(e.target.value)}
                        placeholder="rahul.patil@gharsetu.com"
                        className="pl-9 h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Mobile (WhatsApp)</Label>
                    <div className="relative">
                      <Phone className="size-4 text-[#5B6B65] absolute left-3 top-2.5" />
                      <Input
                        value={signUpPhone}
                        onChange={(e) => setSignUpPhone(e.target.value)}
                        placeholder="+91 98220 55443"
                        className="pl-9 h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Primary Territory</Label>
                    <Select value={signUpTerritory} onValueChange={setSignUpTerritory}>
                      <SelectTrigger className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-[#CCD4CE]">
                        <SelectItem value="Baner & Wakad 3BHKs" className="text-xs cursor-pointer">Baner &amp; Wakad 3BHKs</SelectItem>
                        <SelectItem value="Hinjewadi IT Corridor" className="text-xs cursor-pointer">Hinjewadi IT Corridor</SelectItem>
                        <SelectItem value="Kharadi Luxury Residences" className="text-xs cursor-pointer">Kharadi Luxury Residences</SelectItem>
                        <SelectItem value="Aundh & Central Pune" className="text-xs cursor-pointer">Aundh &amp; Central Pune</SelectItem>
                        <SelectItem value="Lonavala Weekend Villas" className="text-xs cursor-pointer">Lonavala Weekend Villas</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Agent Role</Label>
                    <Select value={signUpRole} onValueChange={setSignUpRole}>
                      <SelectTrigger className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-[#CCD4CE]">
                        <SelectItem value="SALES_AGENT" className="text-xs cursor-pointer">Property Consultant (Agent)</SelectItem>
                        <SelectItem value="SALES_MANAGER" className="text-xs cursor-pointer">Sales Team Lead (Manager)</SelectItem>
                        <SelectItem value="TELECALLER" className="text-xs cursor-pointer">Telecaller (Inbound Inquiries)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Set Password</Label>
                  <div className="relative">
                    <Lock className="size-4 text-[#5B6B65] absolute left-3 top-2.5" />
                    <Input
                      type={showPassword ? "text" : "password"}
                      value={signUpPassword}
                      onChange={(e) => setSignUpPassword(e.target.value)}
                      placeholder="••••••••"
                      className="pl-9 pr-9 h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-[#5B6B65] hover:text-[#14211C]"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold text-xs h-10 rounded-lg shadow-sm cursor-pointer mt-3"
                >
                  {isLoading ? "Provisioning Agent..." : "Register & Access Dashboard"}
                </Button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
