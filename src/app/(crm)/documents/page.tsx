"use client"

import * as React from "react"
import {
  AlertCircle,
  ClipboardCheck,
  Copy,
  Download,
  Eye,
  FileCheck,
  FileText,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
} from "lucide-react"
import { toast } from "sonner"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { ConfirmActionDialog } from "@/components/ui/confirm-dialog"
import { SITE_CONFIG } from "@/config/site-config"
import {
  AADHAAR_UPLOAD_HINT,
  DOCUMENT_DEAL_TYPES,
  DOCUMENT_WORKFLOW_STATUSES,
  DocumentDealType,
  DocumentWorkflowStatus,
  REQUIRED_DOCS_BY_DEAL_TYPE,
} from "@/lib/constants/documents"

interface VaultDocumentRow {
  id: string
  leadId?: string
  leadName?: string
  leadPhoneDisplay?: string
  leadHasPhone?: boolean
  dealName: string
  dealType?: string
  docTitle: string
  status: DocumentWorkflowStatus
  rawStatus: string
  note: string
  requiredFor: string
  hasStoredFile: boolean
  mimeType?: string
  fileSizeBytes?: number
  aadhaarMasked?: string | null
  consentAcceptedAt?: string
  rejectionReason?: string
  verifiedByName?: string
  verifiedAt?: string
  createdAt: string
  updatedAt: string
}

interface DealOption {
  id: string
  label: string
  leadId?: string | null
}

interface LeadOption {
  id: string
  name: string
  locality: string
  phoneDisplay: string
  hasValidPhone: boolean
}

interface DocumentsHubPayload {
  documents: VaultDocumentRow[]
  deals: DealOption[]
  leads: LeadOption[]
  storageStatus: {
    configured: boolean
    bucket: string
    missingVars: string[]
    label: string
    virusScanConfigured: boolean
  }
  whatsappConfig: {
    configured: boolean
    missingKeys: string[]
  }
  viewer: {
    role: string
    isAdmin: boolean
    canCreate: boolean
    canVerify: boolean
    canExportDocket: boolean
  }
}

export default function DocumentVaultPage() {
  const [hubData, setHubData] = React.useState<DocumentsHubPayload | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)

  const [selectedDealName, setSelectedDealName] = React.useState<string>("")
  const [dealSearchQuery, setDealSearchQuery] = React.useState("")

  // Request Document Modal
  const [requestModalOpen, setRequestModalOpen] = React.useState(false)
  const [newDocTitle, setNewDocTitle] = React.useState("")
  const [newDocTrack, setNewDocTrack] = React.useState("Legal & Registration")
  const [newDocDealType, setNewDocDealType] = React.useState<DocumentDealType>("Primary Developer")
  const [newDocTargetDeal, setNewDocTargetDeal] = React.useState("")
  const [newDocLeadId, setNewDocLeadId] = React.useState("")
  const [isSubmittingDoc, setIsSubmittingDoc] = React.useState(false)

  // Apply Deal Type Template Modal
  const [templateModalOpen, setTemplateModalOpen] = React.useState(false)
  const [templateDealName, setTemplateDealName] = React.useState("")
  const [templateDealType, setTemplateDealType] =
    React.useState<DocumentDealType>("Primary Developer")
  const [templateLeadId, setTemplateLeadId] = React.useState("")
  const [isApplyingTemplate, setIsApplyingTemplate] = React.useState(false)

  // Rejection Reason Modal
  const [rejectTargetDoc, setRejectTargetDoc] = React.useState<VaultDocumentRow | null>(null)
  const [rejectionReasonInput, setRejectionReasonInput] = React.useState("")
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false)

  // Preview & Upload Link Modal
  const [previewDoc, setPreviewDoc] = React.useState<VaultDocumentRow | null>(null)
  const [isDownloadingFile, setIsDownloadingFile] = React.useState(false)
  const [issuedLinkModal, setIssuedLinkModal] = React.useState<{
    docTitle: string
    url: string
    expiresAt: string
  } | null>(null)

  // Export & Nudge Confirms
  const [exportConfirmOpen, setExportConfirmOpen] = React.useState(false)
  const [isExporting, setIsExporting] = React.useState(false)
  const [nudgeConfirmDocs, setNudgeConfirmDocs] = React.useState<VaultDocumentRow[] | null>(null)
  const [isNudging, setIsNudging] = React.useState(false)
  const [nudgeBanner, setNudgeBanner] = React.useState<{
    sentCount: number
    skippedCount: number
    reasons: string[]
  } | null>(null)

  const fetchHub = React.useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const res = await fetch("/api/documents", { cache: "no-store" })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to load document vault")
      }
      setHubData(json)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load document vault")
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    let active = true
    fetch("/api/documents", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json()
        if (!res.ok) {
          throw new Error(json?.error || "Failed to load document vault")
        }
        return json as DocumentsHubPayload
      })
      .then((json) => {
        if (!active) return
        setHubData(json)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(err instanceof Error ? err.message : "Failed to load document vault")
      })
      .finally(() => {
        if (!active) return
        setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const documents = React.useMemo(() => hubData?.documents ?? [], [hubData])
  const deals = React.useMemo(() => hubData?.deals ?? [], [hubData])
  const leads = React.useMemo(() => hubData?.leads ?? [], [hubData])
  const storageStatus = hubData?.storageStatus ?? {
    configured: false,
    bucket: "crm-documents",
    missingVars: ["SUPABASE_URL", "SUPABASE_SECRET_KEY"],
    label: "Private storage bucket not configured",
    virusScanConfigured: false,
  }
  const whatsappConfigured = Boolean(hubData?.whatsappConfig?.configured)
  const viewer = hubData?.viewer ?? {
    role: "",
    isAdmin: false,
    canCreate: false,
    canVerify: false,
    canExportDocket: false,
  }

  // Combine Deal records and DocumentRecord dealNames into unique selector list
  const dealNamesList = React.useMemo(() => {
    const set = new Set<string>()
    deals.forEach((d) => set.add(d.label))
    documents.forEach((doc) => set.add(doc.dealName))
    return Array.from(set)
  }, [deals, documents])

  const activeDealName = selectedDealName || dealNamesList[0] || ""

  const currentDealDocs = React.useMemo(() => {
    if (!activeDealName) return []
    return documents.filter((d) => d.dealName === activeDealName)
  }, [documents, activeDealName])

  const totalCount = currentDealDocs.length
  const verifiedCount = currentDealDocs.filter((d) => d.status === "Verified").length
  const readinessPercent =
    totalCount > 0 ? Math.round((verifiedCount / totalCount) * 100) : null

  const nudgeEligibleDocs = React.useMemo(
    () =>
      currentDealDocs.filter(
        (d) => d.status === "Requested" || d.status === "Rejected"
      ),
    [currentDealDocs]
  )

  const openRequestModal = () => {
    setNewDocTargetDeal(activeDealName || "")
    const matchedDeal = deals.find((d) => d.label === activeDealName)
    setNewDocLeadId(matchedDeal?.leadId || "")
    setNewDocTitle("")
    setRequestModalOpen(true)
  }

  const openTemplateModal = () => {
    setTemplateDealName(activeDealName || "")
    const matchedDeal = deals.find((d) => d.label === activeDealName)
    setTemplateLeadId(matchedDeal?.leadId || "")
    setTemplateModalOpen(true)
  }

  const handleRequestDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newDocTitle.trim() || !newDocTargetDeal.trim()) {
      toast.error("Deal name and document title are required.")
      return
    }
    setIsSubmittingDoc(true)
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          dealName: newDocTargetDeal.trim(),
          dealType: newDocDealType,
          docTitle: newDocTitle.trim(),
          requiredFor: newDocTrack,
          leadId: newDocLeadId || undefined,
          status: "Requested",
          note: "Requested from buyer",
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to create document request")
      }
      setSelectedDealName(newDocTargetDeal.trim())
      setRequestModalOpen(false)
      toast.success("Document request added to checklist")
      await fetchHub()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create request")
    } finally {
      setIsSubmittingDoc(false)
    }
  }

  const handleApplyTemplateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!templateDealName.trim()) {
      toast.error("Enter or select a deal name.")
      return
    }
    setIsApplyingTemplate(true)
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "apply_template",
          dealName: templateDealName.trim(),
          dealType: templateDealType,
          leadId: templateLeadId || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to apply checklist template")
      }
      setSelectedDealName(templateDealName.trim())
      setTemplateModalOpen(false)
      toast.success(
        `Added ${json.createdCount} required document${
          json.createdCount === 1 ? "" : "s"
        } (${json.skippedCount} already present).`
      )
      await fetchHub()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to apply template")
    } finally {
      setIsApplyingTemplate(false)
    }
  }

  const handleStatusChange = async (
    doc: VaultDocumentRow,
    nextStatus: DocumentWorkflowStatus
  ) => {
    if (nextStatus === "Rejected") {
      setRejectTargetDoc(doc)
      setRejectionReasonInput(doc.rejectionReason || "")
      return
    }
    setIsUpdatingStatus(true)
    try {
      const res = await fetch("/api/documents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: doc.id, status: nextStatus }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to update document status")
      }
      toast.success(`Updated status to ${nextStatus}`)
      await fetchHub()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Status update failed")
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rejectTargetDoc) return
    if (rejectionReasonInput.trim().length < 3) {
      toast.error("Please provide a rejection reason (at least 3 characters).")
      return
    }
    setIsUpdatingStatus(true)
    try {
      const res = await fetch("/api/documents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: rejectTargetDoc.id,
          status: "Rejected",
          rejectionReason: rejectionReasonInput.trim(),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to reject document")
      }
      setRejectTargetDoc(null)
      toast.success("Document marked Rejected with reason logged")
      await fetchHub()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Rejection update failed")
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  const handleIssueUploadLink = async (doc: VaultDocumentRow) => {
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "issue_upload_link", documentId: doc.id }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to generate upload link")
      }
      const absoluteUrl =
        json.uploadUrl.startsWith("http")
          ? json.uploadUrl
          : `${window.location.origin}${json.uploadUrl}`
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(absoluteUrl).catch(() => {})
      }
      setIssuedLinkModal({
        docTitle: doc.docTitle,
        url: absoluteUrl,
        expiresAt: json.expiresAt,
      })
      toast.success("Single-use 48h upload link generated")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate link")
    }
  }

  const handleNudgeConfirmed = async () => {
    if (!nudgeConfirmDocs || nudgeConfirmDocs.length === 0) return
    setIsNudging(true)
    setNudgeBanner(null)
    try {
      const res = await fetch("/api/documents/nudge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentIds: nudgeConfirmDocs.map((d) => d.id),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to send document reminders")
      }

      const reasons = Array.isArray(json.skipped)
        ? json.skipped.map(
            (s: { docTitle: string; reason: string }) => `${s.docTitle}: ${s.reason}`
          )
        : []

      setNudgeBanner({
        sentCount: Number(json.sentCount ?? 0),
        skippedCount: Number(json.skippedCount ?? 0),
        reasons,
      })

      if (json.sentCount > 0) {
        toast.success(`Sent ${json.sentCount} WhatsApp upload reminder(s)`, {
          description:
            json.skippedCount > 0 ? `${json.skippedCount} skipped.` : undefined,
        })
      } else {
        toast.warning("No nudges sent", {
          description: reasons[0] || "All selected items were skipped by compliance/phone checks.",
        })
      }
      setNudgeConfirmDocs(null)
      await fetchHub()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Nudge dispatch failed")
    } finally {
      setIsNudging(false)
    }
  }

  const handleDownloadStoredFile = async (doc: VaultDocumentRow) => {
    setIsDownloadingFile(true)
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(doc.id)}/download`, {
        cache: "no-store",
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Download failed")
      }
      window.open(json.signedUrl, "_blank", "noopener,noreferrer")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open file")
    } finally {
      setIsDownloadingFile(false)
    }
  }

  const handleExportDocket = async () => {
    setIsExporting(true)
    try {
      const res = await fetch("/api/documents/docket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Failed to generate docket download link")
      }
      window.location.href = json.downloadUrl
      toast.success("Temporary signed docket export started (5-minute single-use link)")
      setExportConfirmOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed")
    } finally {
      setIsExporting(false)
    }
  }

  const presetQuickItems = [
    "Buyer PAN Card",
    "Buyer Masked ID Proof (Masked Aadhaar / Passport / DL)",
    "Agreement to Sale",
    "Index II Registration Copy",
    "Developer MahaRERA Certificate",
    "Home Loan Sanction Letter",
    "Bank Statement (Last 6 Months)",
  ]

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              Legal &amp; Registration Track
            </span>
            <span className="text-xs text-[#5B6B65]">· Closing Checklist</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Document Vault &amp; Checklists
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Track deal-type document checklists, issue expiring single-use upload links, and record manual legal verification.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {viewer.canExportDocket && (
            <Button
              type="button"
              disabled={documents.length === 0 || isExporting}
              onClick={() => setExportConfirmOpen(true)}
              className="border border-[#CCD4CE] bg-white text-[#14211C] hover:bg-[#EEF1EF] text-xs h-9 px-3 flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Download className="size-3.5 text-[#0F766E]" />
              <span>Export Docket</span>
            </Button>
          )}

          {viewer.canCreate && (
            <>
              <Button
                type="button"
                onClick={openTemplateModal}
                className="border border-[#CCD4CE] bg-white text-[#14211C] hover:bg-[#EEF1EF] text-xs h-9 px-3 flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <ClipboardCheck className="size-3.5 text-[#0F766E]" />
                <span>Apply Deal Checklist</span>
              </Button>

              <Button
                type="button"
                onClick={openRequestModal}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 py-2 flex items-center gap-2 shadow-sm cursor-pointer h-9 text-xs"
              >
                <Plus className="size-4" />
                <span>Request Document</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Truthful Storage & Privacy Banner */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 rounded-xl border text-xs ${
          storageStatus.configured
            ? "bg-[#F1F8F6] border-[#CFE3DE] text-[#0B4F49]"
            : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
        }`}
      >
        <div className="flex items-center gap-2">
          <Lock className="size-4 shrink-0" />
          <span>
            <strong>Storage:</strong> {storageStatus.label}
            {storageStatus.configured ? ` (bucket: ${storageStatus.bucket})` : ""}.{" "}
            {!storageStatus.virusScanConfigured
              ? "Automated malware scan webhook is not configured — uploads are checked by PDF/JPG/PNG byte headers only."
              : "Malware scan webhook active."}
          </span>
        </div>
        <span className="text-[11px] font-semibold shrink-0">
          Manual Verification Required
        </span>
      </div>

      {/* Nudge Outcome Summary */}
      {nudgeBanner && (
        <div
          className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
            nudgeBanner.sentCount > 0
              ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
          }`}
        >
          <div className="space-y-0.5">
            <div className="font-bold">
              WhatsApp Reminders: {nudgeBanner.sentCount} sent, {nudgeBanner.skippedCount} skipped
            </div>
            {nudgeBanner.reasons.length > 0 && (
              <div className="text-[11px]">{nudgeBanner.reasons.join(" | ")}</div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setNudgeBanner(null)}
            className="underline font-bold cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {loadError && (
        <Card className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-[#991B1B]">
            <AlertCircle className="size-4" />
            <span>{loadError}</span>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => void fetchHub()}
            className="bg-white text-[#991B1B] border border-[#FCA5A5] text-xs h-8"
          >
            <RefreshCw className="size-3.5 mr-1" />
            Retry
          </Button>
        </Card>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Active Deals & Upload Guidance */}
        <div className="space-y-4">
          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <div>
                <h3 className="font-bold text-sm text-[#14211C]">Active Deals</h3>
                <p className="text-[11px] text-[#5B6B65]">
                  Select a deal to review document readiness
                </p>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0F766E]">
                {dealNamesList.length} {dealNamesList.length === 1 ? "Deal" : "Deals"}
              </span>
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-[#5B6B65]" />
              <Input
                value={dealSearchQuery}
                onChange={(e) => setDealSearchQuery(e.target.value)}
                placeholder="Filter deals..."
                className="pl-7 h-7 text-xs bg-[#F6F7F5] border-[#CCD4CE]"
              />
            </div>

            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full rounded-lg" />
                <Skeleton className="h-16 w-full rounded-lg" />
              </div>
            ) : dealNamesList.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#5B6B65]">
                No deals or document checklists yet. Click &quot;Apply Deal Checklist&quot; or &quot;Request Document&quot; to begin.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[500px] overflow-y-auto pr-1">
                {dealNamesList
                  .filter((name) =>
                    name.toLowerCase().includes(dealSearchQuery.toLowerCase())
                  )
                  .map((dealName) => {
                    const dealDocs = documents.filter((d) => d.dealName === dealName)
                    const vCount = dealDocs.filter((d) => d.status === "Verified").length
                    const total = dealDocs.length
                    const isComplete = vCount === total && total > 0
                    const isSelected = activeDealName === dealName

                    return (
                      <div
                        key={dealName}
                        onClick={() => setSelectedDealName(dealName)}
                        className={`p-3 rounded-lg border transition-all cursor-pointer flex flex-col gap-2 ${
                          isSelected
                            ? "bg-[#F1F8F6] border-[#0F766E] shadow-xs"
                            : "bg-[#F6F7F5] border-[#E3E7E4] hover:bg-[#EEF1EF]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-xs text-[#14211C]">{dealName}</div>
                            <div className="text-[11px] text-[#5B6B65] mt-0.5">
                              {total === 0
                                ? "No checklist items yet"
                                : `${total} checklist item${total === 1 ? "" : "s"}`}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              total === 0
                                ? "bg-slate-100 text-slate-600"
                                : isComplete
                                ? "bg-[#E3F2EF] text-[#0B4F49]"
                                : vCount > 0
                                ? "bg-[#FDEBD0] text-[#8A4B00]"
                                : "bg-[#FBE0DC] text-[#8F2A1D]"
                            }`}
                          >
                            {total === 0 ? "—" : isComplete ? "Complete" : `${vCount} of ${total} verified`}
                          </span>
                        </div>

                        <div className="w-full bg-[#E3E7E4] rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isComplete ? "bg-[#0F766E]" : "bg-[#D97706]"
                            }`}
                            style={{
                              width: `${total > 0 ? Math.round((vCount / total) * 100) : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
              </div>
            )}
          </Card>

          <Card className="p-4 bg-[#F1F8F6] border border-[#CFE3DE] text-[#14211C] rounded-xl shadow-xs flex flex-col gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-lg bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                <Smartphone className="size-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs text-[#14211C]">
                  Expiring Single-Use Upload Links
                </h4>
                <p className="text-[10px] text-[#0F766E] font-medium">
                  48-Hour Token · No Tenant ID in URL
                </p>
              </div>
            </div>
            <p className="text-[11px] text-[#5B6B65] leading-relaxed">
              Generate single-use buyer upload links or send compliant WhatsApp reminders, then manually verify each file inside {SITE_CONFIG.brandName}. {AADHAAR_UPLOAD_HINT}
            </p>
          </Card>
        </div>

        {/* Right Column: Detailed Checklist Table */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-3 border-b border-[#EEF1EF]">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-base text-[#14211C]">
                      {activeDealName ? `Checklist · ${activeDealName}` : "Checklist"}
                    </h3>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        totalCount === 0
                          ? "bg-slate-100 text-slate-600"
                          : readinessPercent === 100
                          ? "bg-[#E3F2EF] text-[#0B4F49]"
                          : "bg-[#E3F2EF] text-[#0F766E]"
                      }`}
                    >
                      {readinessPercent === null ? "—" : `${readinessPercent}% Verified`}
                    </span>
                  </div>
                  <p className="text-xs text-[#5B6B65] mt-0.5">
                    {verifiedCount} of {totalCount}{" "}
                    {totalCount === 1 ? "document" : "documents"} verified for registration &amp; disbursement
                  </p>
                </div>

                <span
                  title={
                    nudgeEligibleDocs.length === 0
                      ? "No Requested or Rejected documents pending"
                      : !whatsappConfigured
                      ? "Configure TWILIO_WHATSAPP_NUMBER on server to send WhatsApp nudges"
                      : "Send WhatsApp upload links for missing items"
                  }
                >
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      nudgeEligibleDocs.length === 0 || !whatsappConfigured || isNudging
                    }
                    onClick={() => setNudgeConfirmDocs(nudgeEligibleDocs)}
                    className="border border-[#CCD4CE] bg-white text-[#0F766E] hover:bg-[#E3F2EF] text-xs h-8 px-2.5 flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="size-3" />
                    <span>Nudge All Missing</span>
                  </Button>
                </span>
              </div>

              <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                      <th className="py-2.5 px-3 font-semibold">Document Title</th>
                      <th className="py-2.5 px-3 font-semibold">Category</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                      <th className="py-2.5 px-3 font-semibold">Audit Note / Reason</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1EF]">
                    {isLoading ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-3">
                          <Skeleton className="h-8 w-full" />
                        </td>
                      </tr>
                    ) : currentDealDocs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-xs text-[#5B6B65]">
                          No documents requested yet for this deal. Click &quot;Apply Deal Checklist&quot; or &quot;Request Document&quot; above.
                        </td>
                      </tr>
                    ) : (
                      currentDealDocs.map((doc) => (
                        <tr key={doc.id} className="hover:bg-[#F9FAF9] transition-colors">
                          <td className="py-3 px-3">
                            <div className="font-bold text-[#14211C] flex items-center gap-1.5">
                              <FileText className="size-3.5 text-[#0F766E] shrink-0" />
                              <span>{doc.docTitle}</span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                                  doc.hasStoredFile
                                    ? "bg-[#ECFDF5] text-[#065F46]"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {doc.hasStoredFile ? "File Stored" : "No File Uploaded"}
                              </span>
                              {doc.aadhaarMasked && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1E40AF] font-mono">
                                  ID: {doc.aadhaarMasked}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 text-[#5B6B65]">
                            <span className="text-[11px] px-2 py-0.5 rounded bg-[#EEF1EF] text-[#14211C] font-medium block w-fit">
                              {doc.requiredFor}
                            </span>
                            {doc.leadName && (
                              <span className="text-[10px] text-[#5B6B65] mt-1 block">
                                Lead: {doc.leadName}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center">
                            {viewer.canVerify ? (
                              <Select
                                value={doc.status}
                                disabled={isUpdatingStatus}
                                onValueChange={(val) =>
                                  void handleStatusChange(
                                    doc,
                                    val as DocumentWorkflowStatus
                                  )
                                }
                              >
                                <SelectTrigger
                                  className={`h-7 px-2.5 text-[11px] font-bold rounded-full border-none shadow-none inline-flex items-center gap-1 w-32 ${
                                    doc.status === "Verified"
                                      ? "bg-[#E3F2EF] text-[#0B4F49]"
                                      : doc.status === "Uploaded"
                                      ? "bg-[#DBEAFE] text-[#1E40AF]"
                                      : doc.status === "Rejected"
                                      ? "bg-[#FEE2E2] text-[#991B1B]"
                                      : "bg-[#FEF3C7] text-[#92400E]"
                                  }`}
                                >
                                  <SelectValue>{doc.status}</SelectValue>
                                </SelectTrigger>
                                <SelectContent className="text-xs">
                                  {DOCUMENT_WORKFLOW_STATUSES.map((st) => (
                                    <SelectItem key={st} value={st}>
                                      {st}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                  doc.status === "Verified"
                                    ? "bg-[#E3F2EF] text-[#0B4F49]"
                                    : doc.status === "Uploaded"
                                    ? "bg-[#DBEAFE] text-[#1E40AF]"
                                    : doc.status === "Rejected"
                                    ? "bg-[#FEE2E2] text-[#991B1B]"
                                    : "bg-[#FEF3C7] text-[#92400E]"
                                }`}
                              >
                                {doc.status}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-[#5B6B65] max-w-[220px]">
                            {doc.status === "Rejected" && doc.rejectionReason ? (
                              <div className="text-[11px] text-[#991B1B] font-medium">
                                Rejected: {doc.rejectionReason}
                              </div>
                            ) : (
                              <div className="text-[11px] truncate" title={doc.note}>
                                {doc.note}
                              </div>
                            )}
                            {doc.verifiedByName && doc.verifiedAt && doc.status === "Verified" && (
                              <div className="text-[10px] text-[#0F766E] mt-0.5">
                                Verified by {doc.verifiedByName}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {(doc.status === "Requested" || doc.status === "Rejected") &&
                                viewer.canCreate && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => void handleIssueUploadLink(doc)}
                                    className="text-[#0F766E] hover:bg-[#E3F2EF] text-xs h-7 px-2 cursor-pointer"
                                    title="Issue 48h single-use upload link"
                                  >
                                    <Link2 className="size-3 mr-1" />
                                    <span>Link</span>
                                  </Button>
                                )}

                              {(doc.status === "Requested" || doc.status === "Rejected") && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={!whatsappConfigured || !doc.leadHasPhone || isNudging}
                                  onClick={() => setNudgeConfirmDocs([doc])}
                                  className="text-[#0F766E] hover:bg-[#E3F2EF] text-xs h-7 px-2 cursor-pointer disabled:opacity-40"
                                  title={
                                    !whatsappConfigured
                                      ? "WhatsApp provider not configured"
                                      : !doc.leadHasPhone
                                      ? "Link a CRM lead with valid phone number first"
                                      : "Send WhatsApp upload reminder"
                                  }
                                >
                                  <Send className="size-3 mr-1" />
                                  <span>Nudge</span>
                                </Button>
                              )}

                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setPreviewDoc(doc)}
                                className="text-[#14211C] hover:bg-[#EEF1EF] text-xs h-7 px-2 cursor-pointer"
                                title="Inspect record & download file"
                              >
                                <Eye className="size-3 mr-1" />
                                <span>View</span>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-3.5 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg mt-6 text-xs text-[#0B4F49] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-[#0F766E] shrink-0" />
                <span>
                  Only authorized reviewers (<code>deals:approve</code>) may mark documents as Verified or Rejected; every decision writes an AuditLog entry.
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Request Document Modal */}
      <Dialog open={requestModalOpen} onOpenChange={setRequestModalOpen}>
        <DialogContent className="sm:max-w-[500px] bg-white">
          <form onSubmit={handleRequestDocSubmit}>
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Request Client Document
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Add a checklist item and optionally link a CRM lead for WhatsApp upload links.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3.5 py-4 text-xs">
              <div className="grid gap-1.5">
                <Label htmlFor="dealInput" className="text-xs font-semibold">
                  Deal / Transaction Label
                </Label>
                <Input
                  id="dealInput"
                  required
                  value={newDocTargetDeal}
                  onChange={(e) => setNewDocTargetDeal(e.target.value)}
                  placeholder="e.g. Rohan Sharma · Baner 3BHK"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">Deal Type</Label>
                  <Select
                    value={newDocDealType}
                    onValueChange={(v) => setNewDocDealType(v as DocumentDealType)}
                  >
                    <SelectTrigger className="text-xs">
                      <SelectValue>{newDocDealType}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {DOCUMENT_DEAL_TYPES.map((dt) => (
                        <SelectItem key={dt} value={dt}>
                          {dt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">Category</Label>
                  <Select value={newDocTrack} onValueChange={setNewDocTrack}>
                    <SelectTrigger className="text-xs">
                      <SelectValue>{newDocTrack}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Legal & Registration">Legal &amp; Registration</SelectItem>
                      <SelectItem value="MahaRERA & Compliance">MahaRERA &amp; Compliance</SelectItem>
                      <SelectItem value="Bank Loan Underwriting">Bank Loan Underwriting</SelectItem>
                      <SelectItem value="Buyer KYC & Identity">Buyer KYC &amp; Identity</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold">Linked CRM Lead (Recommended for Nudges)</Label>
                <Select value={newDocLeadId} onValueChange={setNewDocLeadId}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Optional — select buyer lead">
                      {leads.find((l) => l.id === newDocLeadId)?.name || "Optional — select lead"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-h-52">
                    {leads.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name} {l.phoneDisplay ? `(${l.phoneDisplay})` : "(No phone)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="docTitle" className="text-xs font-semibold">
                  Document Title
                </Label>
                <Input
                  id="docTitle"
                  required
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="e.g. Buyer PAN Card"
                  className="text-xs"
                />
              </div>

              <div className="grid gap-1.5">
                <span className="text-[11px] font-medium text-[#5B6B65]">Presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {presetQuickItems.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNewDocTitle(preset)}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-[#EEF1EF] text-[#14211C] hover:bg-[#0F766E] hover:text-white transition-colors cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                disabled={isSubmittingDoc}
                className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2 cursor-pointer"
              >
                {isSubmittingDoc ? "Adding..." : "Create Checklist Request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Apply Deal Checklist Template Modal */}
      <Dialog open={templateModalOpen} onOpenChange={setTemplateModalOpen}>
        <DialogContent className="sm:max-w-[480px] bg-white">
          <form onSubmit={handleApplyTemplateSubmit}>
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Generate Standard Deal Checklist
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Adds all required documents defined for the selected deal type.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3.5 py-4 text-xs">
              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold">Deal Label</Label>
                <Input
                  required
                  value={templateDealName}
                  onChange={(e) => setTemplateDealName(e.target.value)}
                  placeholder="e.g. Rohan Sharma · Baner 3BHK"
                  className="text-xs"
                />
              </div>

              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold">Deal Type</Label>
                <Select
                  value={templateDealType}
                  onValueChange={(v) => setTemplateDealType(v as DocumentDealType)}
                >
                  <SelectTrigger className="text-xs">
                    <SelectValue>{templateDealType}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_DEAL_TYPES.map((dt) => (
                      <SelectItem key={dt} value={dt}>
                        {dt} ({REQUIRED_DOCS_BY_DEAL_TYPE[dt].length} required items)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold">Linked CRM Lead (Optional)</Label>
                <Select value={templateLeadId} onValueChange={setTemplateLeadId}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Optional — select buyer lead">
                      {leads.find((l) => l.id === templateLeadId)?.name || "Optional — select lead"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-h-52">
                    {leads.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="p-3 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4] space-y-1">
                <div className="font-bold text-[11px] text-[#14211C]">
                  Required items for {templateDealType}:
                </div>
                <ul className="list-disc pl-4 text-[11px] text-[#5B6B65] space-y-0.5">
                  {REQUIRED_DOCS_BY_DEAL_TYPE[templateDealType].map((item) => (
                    <li key={item.docTitle}>{item.docTitle}</li>
                  ))}
                </ul>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                disabled={isApplyingTemplate}
                className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2 cursor-pointer"
              >
                {isApplyingTemplate ? "Applying..." : "Create Missing Checklist Items"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rejection Reason Modal */}
      <Dialog
        open={Boolean(rejectTargetDoc)}
        onOpenChange={(open) => !open && setRejectTargetDoc(null)}
      >
        <DialogContent className="sm:max-w-[440px] bg-white">
          <form onSubmit={handleConfirmReject}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-[#991B1B]">
                Reject Document &amp; Record Reason
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Enter why &quot;{rejectTargetDoc?.docTitle}&quot; was rejected. This writes an AuditLog entry.
              </DialogDescription>
            </DialogHeader>
            <div className="py-3">
              <Input
                required
                value={rejectionReasonInput}
                onChange={(e) => setRejectionReasonInput(e.target.value)}
                placeholder="e.g. Blurry scan / Unmasked Aadhaar uploaded"
                className="text-xs"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRejectTargetDoc(null)}
                className="text-xs h-8"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isUpdatingStatus}
                className="bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs h-8 cursor-pointer"
              >
                Confirm Rejection
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Issued Single-Use Upload Link Modal */}
      <Dialog
        open={Boolean(issuedLinkModal)}
        onOpenChange={(open) => !open && setIssuedLinkModal(null)}
      >
        <DialogContent className="sm:max-w-[500px] bg-white">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#14211C]">
              Single-Use Upload Link Generated
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Share this 48-hour link with the buyer to upload &quot;{issuedLinkModal?.docTitle}&quot;. Contains no tenant ID and expires after 1 use.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2 text-xs">
            <div className="p-2.5 bg-[#F6F7F5] border border-[#E3E7E4] rounded-lg font-mono text-[11px] break-all select-all">
              {issuedLinkModal?.url}
            </div>
            <div className="text-[11px] text-[#5B6B65]">
              Expires:{" "}
              {issuedLinkModal?.expiresAt
                ? new Date(issuedLinkModal.expiresAt).toLocaleString("en-IN")
                : ""}
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              onClick={async () => {
                if (issuedLinkModal?.url && navigator.clipboard) {
                  await navigator.clipboard.writeText(issuedLinkModal.url)
                  toast.success("Copied upload link to clipboard")
                }
              }}
              className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-8 cursor-pointer"
            >
              <Copy className="size-3.5 mr-1.5" />
              Copy Link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Document Preview & Temporary Download Modal */}
      {previewDoc && (
        <Dialog
          open={Boolean(previewDoc)}
          onOpenChange={(open) => !open && setPreviewDoc(null)}
        >
          <DialogContent className="sm:max-w-[540px] bg-white">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                <FileCheck className="size-5 text-[#0F766E]" />
                <span>{previewDoc.docTitle}</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                {previewDoc.dealName} · Track: {previewDoc.requiredFor}
              </DialogDescription>
            </DialogHeader>

            <div className="py-3 space-y-3 text-xs">
              <div className="p-4 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4] space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#5B6B65]">Workflow Status:</span>
                  <span className="font-bold text-[#0F766E]">{previewDoc.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6B65]">Stored File:</span>
                  <span className="font-medium text-[#14211C]">
                    {previewDoc.hasStoredFile
                      ? `${previewDoc.mimeType || "Binary"} (${
                          previewDoc.fileSizeBytes
                            ? `${Math.round(previewDoc.fileSizeBytes / 1024)} KB`
                            : "Private"
                        })`
                      : "No file uploaded yet"}
                  </span>
                </div>
                {previewDoc.aadhaarMasked && (
                  <div className="flex justify-between">
                    <span className="text-[#5B6B65]">Masked Aadhaar Reference:</span>
                    <span className="font-mono font-bold text-[#14211C]">
                      {previewDoc.aadhaarMasked}
                    </span>
                  </div>
                )}
                {previewDoc.consentAcceptedAt && (
                  <div className="flex justify-between">
                    <span className="text-[#5B6B65]">Buyer Upload Consent:</span>
                    <span className="font-medium text-[#14211C]">
                      Recorded {new Date(previewDoc.consentAcceptedAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {previewDoc.rejectionReason && (
                  <div className="flex justify-between text-[#991B1B]">
                    <span>Rejection Reason:</span>
                    <span className="font-semibold">{previewDoc.rejectionReason}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#5B6B65]">Audit Note:</span>
                  <span className="font-medium text-[#14211C]">{previewDoc.note}</span>
                </div>
              </div>
            </div>

            <DialogFooter className="flex flex-row justify-between items-center sm:justify-between">
              <Button
                variant="outline"
                onClick={() => setPreviewDoc(null)}
                className="text-xs h-8"
              >
                Close
              </Button>
              <Button
                type="button"
                disabled={
                  !previewDoc.hasStoredFile ||
                  isDownloadingFile ||
                  previewDoc.status === "Pending scan" ||
                  previewDoc.status === "Scan Failed"
                }
                onClick={() => void handleDownloadStoredFile(previewDoc)}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-8 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="size-3.5" />
                <span>
                  {isDownloadingFile
                    ? "Signing..."
                    : previewDoc.status === "Pending scan" || previewDoc.status === "Scan Failed"
                    ? `Download Blocked (${previewDoc.status})`
                    : previewDoc.hasStoredFile
                    ? "Download (5-min Signed Link)"
                    : "Awaiting Buyer Upload"}
                </span>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <ConfirmActionDialog
        open={exportConfirmOpen}
        onOpenChange={setExportConfirmOpen}
        title="Export Document Docket?"
        description={`Admin export: generates a 5-minute single-use signed download link for ${documents.length} checklist record${documents.length === 1 ? "" : "s"} and logs the export to AuditLog.`}
        confirmLabel="Generate Signed Export"
        busy={isExporting}
        onConfirm={() => void handleExportDocket()}
      />

      <ConfirmActionDialog
        open={Boolean(nudgeConfirmDocs)}
        onOpenChange={(open) => !open && setNudgeConfirmDocs(null)}
        title="Send Missing Document Reminders?"
        description={`Send single-use 48-hour upload links via WhatsApp for ${
          nudgeConfirmDocs?.length ?? 0
        } document(s)? Compliance consent, opt-out, and DND checks will be evaluated per linked lead.`}
        confirmLabel="Send WhatsApp Nudges"
        busy={isNudging}
        onConfirm={() => void handleNudgeConfirmed()}
      />
    </div>
  )
}
