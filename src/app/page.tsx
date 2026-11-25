"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  FileCheck2,
  Key,
  LayoutDashboard,
  Lock,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { toast } from "sonner";

export default function GharsetuLandingPortal() {
  const [slug, setSlug] = useState("dashboard-realty-hub");
  const router = useRouter();

  const handlePortalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetSlug = slug.trim().toLowerCase() || "dashboard-realty-hub";
    toast.success(`Opening ${targetSlug} Agent Workspace...`);
    router.push(`/c/${targetSlug}/dashboard`);
  };

  return (
    <div className="min-h-screen bg-[#0F2F2A] text-[#CFE3DE] flex flex-col justify-between selection:bg-[#0F766E] selection:text-white overflow-hidden relative">
      {/* Background Decorative Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-[#0F766E]/20 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-[#5EEAD4]/10 rounded-full blur-[140px] pointer-events-none" />

      {/* Header */}
      <header className="border-b border-[#17564D]/60 bg-[#0F2F2A]/90 backdrop-blur-md sticky top-0 z-50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-[#0F766E] flex items-center justify-center font-bold text-white shadow-md ring-1 ring-white/20">
            <Building2 className="size-5" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-white block leading-tight">
              GHARSETU CRM
            </span>
            <span className="text-[10px] tracking-widest text-[#A7D7CD] uppercase font-semibold">
              Pune Real Estate Hub
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/c/dashboard-realty-hub/home"
            className="text-xs text-[#CFE3DE] hover:text-white hidden sm:inline-flex items-center gap-1 font-medium px-3 py-1.5 rounded-lg hover:bg-white/5 transition-colors"
          >
            <span>Public Buyer Showcase</span>
          </Link>
          <Button
            onClick={() => router.push("/c/dashboard-realty-hub/login")}
            className="bg-[#0F766E] hover:bg-[#0D655E] text-white text-xs font-semibold h-8 px-3.5 rounded-lg flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <UserCheck className="size-3.5" />
            <span>Agent Sign In</span>
          </Button>
        </div>
      </header>

      {/* Hero & Portal Access */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 md:py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        {/* Left Column: Real Estate CRM Intro */}
        <div className="space-y-6 max-w-xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#17564D]/60 text-[#5EEAD4] border border-[#5EEAD4]/20">
            <ShieldCheck className="size-3.5" />
            <span>MahaRERA Agent Reg: A52100018902 · DPDP Compliant</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.15]">
            The Real Estate Operating System for High-Performing Pune Brokerages
          </h1>

          <p className="text-[#A7D7CD] text-base sm:text-lg leading-relaxed">
            Close deals faster across Baner, Hinjewadi, Kharadi, and Wakad. Manage inbound Meta Ads leads, 50/50 co-broking MLS, accompanied site visits, and automated MahaRERA compliance in one unified workspace.
          </p>

          {/* Core Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
              <div className="p-2 rounded-lg bg-[#0F766E]/30 text-[#5EEAD4]">
                <Zap className="size-4" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs">&lt;15m Speed-to-Lead</h4>
                <p className="text-[11px] text-[#A7D7CD] mt-0.5">Instant WhatsApp outreach for Meta &amp; 99acres leads.</p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
              <div className="p-2 rounded-lg bg-[#0F766E]/30 text-[#5EEAD4]">
                <Users className="size-4" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs">50/50 Co-Broking MLS</h4>
                <p className="text-[11px] text-[#A7D7CD] mt-0.5">Network with verified Pune brokers &amp; split brokerage.</p>
              </div>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              onClick={() => router.push("/c/dashboard-realty-hub/login")}
              className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold text-xs h-10 px-5 rounded-xl flex items-center gap-2 shadow-md cursor-pointer"
            >
              <UserCheck className="size-4" />
              <span>Agent Sign In &amp; Onboarding</span>
              <ArrowRight className="size-3.5" />
            </Button>

            <Button
              variant="outline"
              onClick={() => router.push("/c/dashboard-realty-hub/dashboard")}
              className="bg-white/10 hover:bg-white/15 text-white border-white/20 text-xs font-semibold h-10 px-4 rounded-xl cursor-pointer"
            >
              <LayoutDashboard className="size-4 mr-1.5 text-[#5EEAD4]" />
              <span>Open Live Dashboard</span>
            </Button>
          </div>
        </div>

        {/* Right Column: Portal Launcher */}
        <div className="flex justify-center">
          <Card className="w-full max-w-[440px] bg-[#0F2F2A]/80 border-[#17564D] backdrop-blur-xl shadow-2xl text-[#CFE3DE]">
            <CardHeader className="pb-4">
              <div className="size-11 rounded-xl bg-[#0F766E]/20 border border-[#0F766E]/40 flex items-center justify-center text-[#5EEAD4] mb-2">
                <Building2 className="size-5" />
              </div>
              <CardTitle className="text-xl font-bold text-white">
                Agent &amp; Team Login
              </CardTitle>
              <CardDescription className="text-xs text-[#A7D7CD] mt-0.5">
                Select or type your agency tenant slug to access your workspace.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5 text-xs">
              <form onSubmit={handlePortalSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="slug" className="text-[11px] font-semibold text-[#A7D7CD] uppercase tracking-wider block mb-1">
                    Agency Tenant Slug
                  </label>
                  <div className="relative">
                    <Input
                      id="slug"
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="e.g. dashboard-realty-hub"
                      className="bg-[#0A1F1B] border-[#17564D] text-white placeholder:text-[#5B6B65] text-xs h-9 font-mono"
                      required
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold text-xs h-9 rounded-lg shadow-sm cursor-pointer"
                >
                  <span>Launch Agent CRM</span>
                  <ArrowRight className="size-3.5 ml-1.5" />
                </Button>
              </form>

              {/* Quick Preset Tiles */}
              <div className="pt-2 border-t border-[#17564D]/50 space-y-2">
                <span className="text-[10px] text-[#A7D7CD] uppercase tracking-wider font-semibold block">
                  Quick Access Shortcuts
                </span>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => router.push("/c/dashboard-realty-hub/login")}
                    className="p-2.5 rounded-lg bg-[#0A1F1B] border border-[#17564D] hover:border-[#5EEAD4]/40 hover:bg-[#0E2D27] text-left transition-colors flex items-center justify-between cursor-pointer group"
                  >
                    <div>
                      <div className="font-bold text-white text-xs group-hover:text-[#5EEAD4] flex items-center gap-1.5">
                        <UserPlus className="size-3.5 text-[#0F766E]" />
                        <span>Agent Login / New Agent Sign-up</span>
                      </div>
                      <div className="text-[10px] text-[#A7D7CD]">
                        Pre-seeded with Sameer Khan, Pooja Iyer, Anita Rao &amp; New Agent registration
                      </div>
                    </div>
                    <ArrowRight className="size-3.5 text-[#5EEAD4] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => router.push("/c/dashboard-realty-hub/dashboard")}
                    className="p-2.5 rounded-lg bg-[#0A1F1B] border border-[#17564D] hover:border-[#5EEAD4]/40 hover:bg-[#0E2D27] text-left transition-colors flex items-center justify-between cursor-pointer group"
                  >
                    <div>
                      <div className="font-bold text-white text-xs group-hover:text-[#5EEAD4] flex items-center gap-1.5">
                        <LayoutDashboard className="size-3.5 text-[#0F766E]" />
                        <span>Direct CRM Dashboard</span>
                      </div>
                      <div className="text-[10px] text-[#A7D7CD]">
                        /c/dashboard-realty-hub/dashboard
                      </div>
                    </div>
                    <ArrowRight className="size-3.5 text-[#5EEAD4] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => router.push("/c/dashboard-realty-hub/home")}
                    className="p-2.5 rounded-lg bg-[#0A1F1B] border border-[#17564D] hover:border-[#5EEAD4]/40 hover:bg-[#0E2D27] text-left transition-colors flex items-center justify-between cursor-pointer group"
                  >
                    <div>
                      <div className="font-bold text-white text-xs group-hover:text-[#5EEAD4] flex items-center gap-1.5">
                        <Compass className="size-3.5 text-[#0F766E]" />
                        <span>Public Luxury Properties Showcase</span>
                      </div>
                      <div className="text-[10px] text-[#A7D7CD]">
                        Client-facing search, filters &amp; site visit booking
                      </div>
                    </div>
                    <ArrowRight className="size-3.5 text-[#5EEAD4] shrink-0" />
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#17564D]/50 bg-[#0A1F1B] px-6 py-4 text-center text-xs text-[#A7D7CD]">
        <span>Gharsetu Realty Advisors LLP · MahaRERA Reg: A52100018902 · Baner, Pune 411045</span>
      </footer>
    </div>
  );
}
