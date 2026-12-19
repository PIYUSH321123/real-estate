"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  Lock,
  ShieldAlert,
  Upload,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SITE_CONFIG } from "@/config/site-config"

interface UploadMeta {
  valid: boolean
  docTitle: string
  dealLabel: string
  requiredFor: string
  expiresAt: string
  maxBytes: number
  allowedTypes: string[]
  consentText: string
  aadhaarHint: string
  storageReady: boolean
  storageLabel: string
}

export default function BuyerDocumentUploadPage() {
  const params = useParams<{ token: string }>()
  const rawToken = params?.token || ""

  const [meta, setMeta] = React.useState<UploadMeta | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [aadhaarLast4, setAadhaarLast4] = React.useState("")
  const [consentAccepted, setConsentAccepted] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const [submitted, setSubmitted] = React.useState(false)
  const [submitError, setSubmitError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!rawToken) return
    let active = true
    fetch(`/api/documents/upload?token=${encodeURIComponent(rawToken)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(json?.error || "Upload link unavailable")
        }
        return json as UploadMeta
      })
      .then((data) => {
        if (!active) return
        setMeta(data)
      })
      .catch((err) => {
        if (!active) return
        setErrorMsg(err instanceof Error ? err.message : "Upload link invalid")
      })
      .finally(() => {
        if (!active) return
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [rawToken])

  const handleAadhaarChange = (val: string) => {
    const digitsOnly = val.replace(/\D/g, "")
    if (digitsOnly.length > 4) {
      setSubmitError(
        "Never enter a full 12-digit Aadhaar number. Enter ONLY the last 4 digits."
      )
      setAadhaarLast4(digitsOnly.slice(-4))
      return
    }
    setSubmitError(null)
    setAadhaarLast4(digitsOnly)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    if (!selectedFile) {
      setSubmitError("Please select a PDF, JPG, or PNG file.")
      return
    }
    if (!consentAccepted) {
      setSubmitError("Please accept the consent declaration before uploading.")
      return
    }
    if (aadhaarLast4 && !/^\d{4}$/.test(aadhaarLast4)) {
      setSubmitError("Aadhaar last-4 reference must be exactly 4 digits or left blank.")
      return
    }

    setSubmitting(true)
    try {
      const form = new FormData()
      form.append("token", rawToken)
      form.append("consentAccepted", String(consentAccepted))
      if (aadhaarLast4) {
        form.append("aadhaarLast4", aadhaarLast4)
      }
      form.append("file", selectedFile)

      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: form,
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json?.error || "Upload failed")
      }
      setSubmitted(true)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Upload failed")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F7F5] text-[#14211C] flex flex-col items-center justify-center p-4">
      <Card className="w-full max-w-lg p-6 bg-white border border-[#E3E7E4] rounded-2xl shadow-sm space-y-5">
        <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
              {SITE_CONFIG.brandName} · Secure Upload
            </span>
            <h1 className="text-lg font-bold text-[#14211C] mt-0.5">
              Document Submission Portal
            </h1>
          </div>
          <Lock className="size-5 text-[#0F766E]" />
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[#5B6B65]">
            Verifying single-use upload link...
          </div>
        ) : errorMsg ? (
          <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2.5">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Link Unavailable</div>
              <p className="mt-1">{errorMsg}</p>
            </div>
          </div>
        ) : submitted ? (
          <div className="p-5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-center space-y-2">
            <CheckCircle2 className="size-9 text-[#0F766E] mx-auto" />
            <div className="text-sm font-bold text-[#065F46]">
              Document Received
            </div>
            <p className="text-xs text-[#0B4F49]">
              Your file for <strong>{meta?.docTitle}</strong> has been stored in private access-controlled storage. Your advisor has been notified for manual verification.
            </p>
          </div>
        ) : meta ? (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="p-3.5 bg-[#F6F7F5] rounded-xl border border-[#E3E7E4] space-y-1">
              <div className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
                <FileCheck2 className="size-4 text-[#0F766E]" />
                <span>{meta.docTitle}</span>
              </div>
              <div className="text-[#5B6B65]">
                Deal: <strong>{meta.dealLabel}</strong> · Category: {meta.requiredFor}
              </div>
              <div className="text-[11px] text-[#5B6B65]">
                Single-use link expires:{" "}
                {new Date(meta.expiresAt).toLocaleString("en-IN")}
              </div>
            </div>

            {!meta.storageReady && (
              <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] flex items-start gap-2">
                <ShieldAlert className="size-4 shrink-0 mt-0.5" />
                <span>
                  Private storage bucket is not configured by the agency yet; uploads will not be accepted until configured.
                </span>
              </div>
            )}

            <div className="p-3 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] text-[11px] leading-relaxed">
              {meta.aadhaarHint}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="docFile" className="text-xs font-bold text-[#14211C]">
                Select File (PDF, JPG, or PNG · Max 10 MB)
              </Label>
              <Input
                id="docFile"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                required
                className="text-xs bg-white border-[#CCD4CE]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="aadhaarLast4" className="text-xs font-bold text-[#14211C]">
                Masked Aadhaar Last 4 Digits Only (Optional — if submitting Masked Aadhaar)
              </Label>
              <Input
                id="aadhaarLast4"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={aadhaarLast4}
                onChange={(e) => handleAadhaarChange(e.target.value)}
                placeholder="e.g. 1234 (never full 12-digit Aadhaar)"
                className="text-xs bg-white border-[#CCD4CE]"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F9FAF9] border border-[#E3E7E4] cursor-pointer">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 accent-[#0F766E]"
                required
              />
              <span className="text-[11px] text-[#374151] leading-relaxed">
                {meta.consentText}
              </span>
            </label>

            {submitError && (
              <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[11px]">
                {submitError}
              </div>
            )}

            <Button
              type="submit"
              disabled={submitting || !meta.storageReady}
              className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold text-xs h-10 rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Upload className="size-4" />
              <span>{submitting ? "Uploading..." : "Upload Document"}</span>
            </Button>

            <p className="text-[10px] text-center text-[#5B6B65]">
              {meta.storageLabel}
            </p>
          </form>
        ) : null}
      </Card>
    </div>
  )
}
