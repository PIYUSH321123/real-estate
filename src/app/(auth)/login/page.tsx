"use client"

import * as React from "react"
import { useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { setActiveAgentSession } from "@/hooks/use-active-agent"
import { SITE_CONFIG } from "@/config/site-config"

function resolveSafeRedirect(rawRedirect: string | null): string {
  const fallback = "/dashboard"
  if (!rawRedirect) return fallback
  const trimmed = rawRedirect.trim()
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("/login")) {
    return fallback
  }
  return trimmed
}

function CanonicalAgentLoginContent() {
  const searchParams = useSearchParams()
  const redirectTarget = resolveSafeRedirect(searchParams.get("redirect"))

  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLoading) return
    setError("")
    setIsLoading(true)

    try {
      const res = await fetch("/api/auth/agent-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success || !data.user) {
        throw new Error(data.error || "Invalid email or password.")
      }

      setActiveAgentSession({
        name: data.user.name,
        email: data.user.email,
        role: data.user.role,
        userRole: data.user.role,
      })

      toast.success("Signed in successfully", {
        description: `Welcome back, ${data.user.name}. Redirecting to workspace...`,
      })

      window.location.assign(redirectTarget)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed."
      setError(msg)
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F7F5] text-[#14211C] flex items-center justify-center p-4 sm:p-8">
      <div className="flex flex-col md:flex-row max-w-[960px] w-full rounded-2xl overflow-hidden shadow-xl border border-[#E3E7E4] bg-white">
        {/* Left Branding Panel */}
        <div className="md:w-[45%] bg-gradient-to-br from-[#0F2F2A] via-[#0D4B44] to-[#0F766E] p-8 sm:p-10 text-white flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-10 -mr-10 w-48 h-48 rounded-full bg-white/10 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-48 h-48 rounded-full bg-[#5EEAD4]/10 blur-3xl pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-center gap-2.5 mb-8">
              <div className="size-10 rounded-xl bg-white/15 flex items-center justify-center shadow-inner border border-white/20">
                <Building2 className="size-5 text-white" />
              </div>
              <div>
                <div className="text-xl font-bold tracking-tight text-white">
                  {SITE_CONFIG.brandName}
                </div>
                <div className="text-[10px] tracking-widest text-[#A7D7CD] font-semibold uppercase">
                  {SITE_CONFIG.tagline}
                </div>
              </div>
            </div>

            {SITE_CONFIG.rera.number && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/15 text-[#CFE3DE] border border-white/20 mb-4">
                <ShieldCheck className="size-3.5 text-[#5EEAD4]" />
                <span>RERA Reg: {SITE_CONFIG.rera.number}</span>
              </div>
            )}

            <h1 className="text-2xl sm:text-3xl font-extrabold mb-3 leading-tight tracking-tight text-white">
              Agent &amp; Team Sign In
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CFE3DE] mb-6">
              Sign in with your verified agency credentials to access your leads pipeline, property inventory, and site visit schedule.
            </p>

            <div className="space-y-3 pt-2">
              {[
                "Multi-Tenant Role-Based Access Control",
                "Real-Time Lead Pipeline & Activity Timeline",
                "Smart Property Matching & Co-Broking MLS",
                "TRAI TCCCPR & DPDP Act Compliance Controls",
              ].map((text) => (
                <div key={text} className="flex items-center gap-2.5 text-xs text-white/95">
                  <div className="size-5 rounded-full bg-[#5EEAD4]/20 flex items-center justify-center shrink-0 border border-[#5EEAD4]/40">
                    <CheckCircle2 className="size-3 text-[#5EEAD4]" />
                  </div>
                  <span className="font-medium">{text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="flex-1 p-6 sm:p-10 flex flex-col justify-center bg-white">
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-[#14211C]">Sign in to CRM Workspace</h2>
              <p className="text-xs text-[#5B6B65] mt-0.5">
                Enter your registered work email and password.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleSignIn} className="space-y-4 text-xs">
              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                  Work Email
                </Label>
                <div className="relative">
                  <Mail className="size-4 text-[#5B6B65] absolute left-3 top-2.5" />
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    autoComplete="email"
                    className="pl-9 h-10 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                    required
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                  Password
                </Label>
                <div className="relative">
                  <Lock className="size-4 text-[#5B6B65] absolute left-3 top-2.5" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="pl-9 pr-9 h-10 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-[#5B6B65] hover:text-[#14211C]"
                    aria-label={showPassword ? "Hide password" : "Show password"}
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
        </div>
      </div>
    </div>
  )
}

export default function CanonicalAgentLoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#0F2F2A] text-white flex items-center justify-center p-6 text-sm font-semibold">
          Loading Sign In...
        </div>
      }
    >
      <CanonicalAgentLoginContent />
    </React.Suspense>
  )
}
