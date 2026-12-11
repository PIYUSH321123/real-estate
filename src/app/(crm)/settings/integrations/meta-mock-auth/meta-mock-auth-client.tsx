"use client"

import * as React from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { Lock, CheckCircle2, Info, ChevronRight, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardContent, CardTitle, CardDescription, CardFooter } from "@/components/ui/card"

export function MetaMockAuthClient() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()

  const companySlug = (Array.isArray(params.company) ? params.company[0] : params.company) || "workspace"
  const formattedCompany = companySlug.charAt(0).toUpperCase() + companySlug.slice(1)

  const handleCancel = () => {
    router.push(`/settings/integrations?error=user_cancelled_mock_auth`)
  }

  const handleConfirm = () => {
    const stateParam = searchParams.get("state") || ""
    router.push(
      `/api/integrations/meta/callback?code=mock_code_${Math.random()
        .toString(36)
        .substring(2, 9)}&state=${encodeURIComponent(stateParam)}`
    )
  }

  return (
    <div className="min-h-screen bg-[#f0f2f5] dark:bg-slate-950 flex flex-col justify-between font-sans">
      <header className="bg-[#1877f2] dark:bg-indigo-950/40 text-white px-6 py-4 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          <span className="font-bold text-lg tracking-tight">Meta for Developers</span>
        </div>
        <div className="flex items-center gap-4 text-sm font-semibold opacity-90">
          <span>Sandbox Mode</span>
          <button onClick={handleCancel} className="p-1.5 hover:bg-white/10 rounded-full transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-12">
        <Card className="w-full max-w-lg border border-slate-200 dark:border-slate-850 shadow-xl bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
          <CardHeader className="bg-slate-50 dark:bg-slate-950/20 border-b border-slate-100 dark:border-slate-800 p-6 flex flex-row items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-indigo-500/10 dark:bg-indigo-400/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-lg border border-indigo-500/20">
              SG
            </div>
            <div className="space-y-0.5">
              <CardTitle className="text-base font-bold text-slate-800 dark:text-slate-100">
                CRM Meta Integration (Dev Sandbox)
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                is requesting access to link with <span className="font-semibold text-slate-700 dark:text-slate-250">{formattedCompany}</span>
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="p-6 space-y-6">
            <div className="bg-[#e7f3ff] dark:bg-indigo-950/40 border border-[#1877f2]/20 rounded-lg p-3.5 flex gap-3 text-xs text-[#0e3b6c] dark:text-indigo-300">
              <Info className="h-4 w-4 text-[#1877f2] shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Local Developer Sandbox:</strong> Non-production simulated OAuth2 consent flow.
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                Permission Scopes Requested
              </h4>
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex gap-2 items-center">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className="font-mono font-semibold">ads_management</span>
                </div>
                <div className="flex gap-2 items-center">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className="font-mono font-semibold">leads_retrieval</span>
                </div>
                <div className="flex gap-2 items-center">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className="font-mono font-semibold">pages_manage_metadata</span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex items-center justify-between text-[11px] text-slate-500">
              <span className="flex items-center gap-1">
                <Lock className="h-3 w-3 text-slate-400" /> Secure SSL Connection
              </span>
              <span className="flex items-center gap-0.5 font-semibold text-[#1877f2]">
                Sandbox <ChevronRight className="h-2.5 w-2.5" />
              </span>
            </div>
          </CardContent>

          <CardFooter className="bg-slate-50 dark:bg-slate-950/20 border-t border-slate-100 dark:border-slate-800 p-4 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={handleCancel}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleConfirm} className="bg-[#1877f2] hover:bg-[#166fe5] text-white">
              Confirm &amp; Authorize
            </Button>
          </CardFooter>
        </Card>
      </main>
    </div>
  )
}
