"use client";

import React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Compass,
  LayoutDashboard,
  ShieldCheck,
  UserCheck,
  Users,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { SITE_CONFIG } from "@/config/site-config";

export default function CrmLandingPortal() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[#0F2F2A] text-[#CFE3DE] flex flex-col justify-between selection:bg-[#0F766E] selection:text-white overflow-hidden relative">
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-[#0F766E]/20 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-[#5EEAD4]/10 rounded-full blur-[140px] pointer-events-none" />

      <header className="border-b border-[#17564D]/60 bg-[#0F2F2A]/90 backdrop-blur-md sticky top-0 z-50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-[#0F766E] flex items-center justify-center font-bold text-white shadow-md ring-1 ring-white/20">
            <Building2 className="size-5" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-white block leading-tight">
              {SITE_CONFIG.brandName}
            </span>
            <span className="text-[10px] tracking-widest text-[#A7D7CD] uppercase font-semibold">
              {SITE_CONFIG.tagline}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/home"
            className="text-xs text-[#CFE3DE] hover:text-white hidden sm:inline-flex items-center gap-1 font-medium px-3 py-1.5 rounded-lg hover:bg-white/5 transition-colors"
          >
            <span>Public Property Showcase</span>
          </Link>
          <Button
            onClick={() => router.push("/login")}
            className="bg-[#0F766E] hover:bg-[#0D655E] text-white text-xs font-semibold h-8 px-3.5 rounded-lg flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <UserCheck className="size-3.5" />
            <span>Sign In</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 md:py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        <div className="space-y-6 max-w-xl">
          {SITE_CONFIG.rera.number && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#17564D]/60 text-[#5EEAD4] border border-[#5EEAD4]/20">
              <ShieldCheck className="size-3.5" />
              <span>RERA Reg: {SITE_CONFIG.rera.number}</span>
            </div>
          )}

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.15]">
            Real Estate Operating System for Modern Brokerages &amp; Developers
          </h1>

          <p className="text-[#A7D7CD] text-base sm:text-lg leading-relaxed">
            Manage inbound buyer leads, property inventory, smart buyer matching, accompanied site visits, co-broking, and TRAI/DPDP compliance in one unified workspace.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
              <div className="p-2 rounded-lg bg-[#0F766E]/30 text-[#5EEAD4]">
                <Zap className="size-4" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs">&lt;15m Speed-to-Lead</h4>
                <p className="text-[11px] text-[#A7D7CD] mt-0.5">
                  Automated SLA alerts, WhatsApp replies, and AI voice qualification.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
              <div className="p-2 rounded-lg bg-[#0F766E]/30 text-[#5EEAD4]">
                <Users className="size-4" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs">Co-Broking &amp; Matching</h4>
                <p className="text-[11px] text-[#A7D7CD] mt-0.5">
                  Deterministic property matching and transparent brokerage tracking.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              onClick={() => router.push("/login")}
              className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold text-xs h-10 px-5 rounded-xl flex items-center gap-2 shadow-md cursor-pointer"
            >
              <UserCheck className="size-4" />
              <span>Agent Sign In</span>
              <ArrowRight className="size-3.5" />
            </Button>

            <Button
              variant="outline"
              onClick={() => router.push("/dashboard")}
              className="bg-white/10 hover:bg-white/15 text-white border-white/20 text-xs font-semibold h-10 px-4 rounded-xl cursor-pointer"
            >
              <LayoutDashboard className="size-4 mr-1.5 text-[#5EEAD4]" />
              <span>Open CRM Dashboard</span>
            </Button>
          </div>
        </div>

        <div className="flex justify-center">
          <Card className="w-full max-w-[440px] bg-[#0F2F2A]/80 border-[#17564D] backdrop-blur-xl shadow-2xl text-[#CFE3DE]">
            <CardHeader className="pb-4">
              <div className="size-11 rounded-xl bg-[#0F766E]/20 border border-[#0F766E]/40 flex items-center justify-center text-[#5EEAD4] mb-2">
                <Building2 className="size-5" />
              </div>
              <CardTitle className="text-xl font-bold text-white">Workspace Portal</CardTitle>
              <CardDescription className="text-xs text-[#A7D7CD] mt-0.5">
                Access your authenticated CRM dashboard or public property showcase.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3 text-xs">
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="w-full p-3 rounded-lg bg-[#0A1F1B] border border-[#17564D] hover:border-[#5EEAD4]/40 hover:bg-[#0E2D27] text-left transition-colors flex items-center justify-between cursor-pointer group"
              >
                <div>
                  <div className="font-bold text-white text-xs group-hover:text-[#5EEAD4] flex items-center gap-1.5">
                    <UserCheck className="size-3.5 text-[#0F766E]" />
                    <span>Agent &amp; Manager Sign In</span>
                  </div>
                  <div className="text-[10px] text-[#A7D7CD]">/login</div>
                </div>
                <ArrowRight className="size-3.5 text-[#5EEAD4] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="w-full p-3 rounded-lg bg-[#0A1F1B] border border-[#17564D] hover:border-[#5EEAD4]/40 hover:bg-[#0E2D27] text-left transition-colors flex items-center justify-between cursor-pointer group"
              >
                <div>
                  <div className="font-bold text-white text-xs group-hover:text-[#5EEAD4] flex items-center gap-1.5">
                    <LayoutDashboard className="size-3.5 text-[#0F766E]" />
                    <span>CRM Workspace</span>
                  </div>
                  <div className="text-[10px] text-[#A7D7CD]">/dashboard</div>
                </div>
                <ArrowRight className="size-3.5 text-[#5EEAD4] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => router.push("/home")}
                className="w-full p-3 rounded-lg bg-[#0A1F1B] border border-[#17564D] hover:border-[#5EEAD4]/40 hover:bg-[#0E2D27] text-left transition-colors flex items-center justify-between cursor-pointer group"
              >
                <div>
                  <div className="font-bold text-white text-xs group-hover:text-[#5EEAD4] flex items-center gap-1.5">
                    <Compass className="size-3.5 text-[#0F766E]" />
                    <span>Public Properties Showcase</span>
                  </div>
                  <div className="text-[10px] text-[#A7D7CD]">/home</div>
                </div>
                <ArrowRight className="size-3.5 text-[#5EEAD4] shrink-0" />
              </button>
            </CardContent>
          </Card>
        </div>
      </main>

      <footer className="border-t border-[#17564D]/50 bg-[#0A1F1B] px-6 py-4 text-center text-xs text-[#A7D7CD]">
        <span>
          {SITE_CONFIG.legalEntityName}
          {SITE_CONFIG.rera.number ? ` · RERA Reg: ${SITE_CONFIG.rera.number}` : ""}
        </span>
      </footer>
    </div>
  );
}
