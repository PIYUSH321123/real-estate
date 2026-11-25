"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCheck,
  FileText,
  FolderLock,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  User,
  X,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { useGharsetuStore } from "@/hooks/use-gharsetu-store"
import { DocumentItem } from "@/types/real-estate"
import { toast } from "sonner"

export default function DocumentVaultPage() {
  const params = useParams()
  const companySlug = (Array.isArray(params.company) ? params.company[0] : params.company) || "dashboard-realty-hub"

  const { documents, deals, leads, store } = useGharsetuStore()

  // Selected deal for checklist inspection
  const [selectedDealName, setSelectedDealName] = React.useState<string>(() => {
    return deals[0] ? `${deals[0].leadName} · ${deals[0].locality}` : "A. Kulkarni · Aundh"
  })

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [previewDoc, setPreviewDoc] = React.useState<DocumentItem | null>(null)
  const [newDocTitle, setNewDocTitle] = React.useState("")
  const [newDocTrack, setNewDocTrack] = React.useState("Legal & Registration")
  const [newDocTargetDeal, setNewDocTargetDeal] = React.useState(selectedDealName)
  const [dealSearchQuery, setDealSearchQuery] = React.useState("")

  // Update target deal when selected deal changes
  React.useEffect(() => {
    setNewDocTargetDeal(selectedDealName)
  }, [selectedDealName])

  // Get active deal names list from deals and existing documents
  const dealNamesList = React.useMemo(() => {
    const set = new Set<string>()
    deals.forEach((d) => set.add(`${d.leadName} · ${d.locality}`))
    documents.forEach((doc) => set.add(doc.dealName))
    return Array.from(set)
  }, [deals, documents])

  // Documents matching the selected deal
  const currentDealDocs = React.useMemo(() => {
    return documents.filter((d) => d.dealName === selectedDealName)
  }, [documents, selectedDealName])

  // Readiness statistics for current deal
  const verifiedCount = currentDealDocs.filter(
    (d) => d.status === "Verified" || d.status === "Received" || d.status === "Signed"
  ).length
  const totalCount = currentDealDocs.length || 1
  const readinessPercent = Math.round((verifiedCount / totalCount) * 100)

  // Quick document presets
  const documentPresets = [
    "Agreement to Sale",
    "Index II Registration Copy",
    "MahaRERA Sanction Letter",
    "Occupancy Certificate (OC)",
    "Buyer KYC (PAN & Aadhaar)",
    "Home Loan Sanction Letter",
    "Bank Statement (Last 6 Months)",
    "Salary Slips (3 Months) & Form 16",
  ]

  const handleRequestDoc = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newDocTitle) return

    const targetDeal = newDocTargetDeal || selectedDealName

    const newDoc = store.addDocument({
      dealName: targetDeal,
      docTitle: newDocTitle,
      status: "Missing",
      note: "Dispatched secure mobile upload link via WhatsApp",
      requiredFor: newDocTrack,
    })

    store.addNotification({
      userName: "Sameer Khan",
      type: "document",
      title: "Document Upload Link Dispatched",
      message: `Requested ${newDocTitle} for ${targetDeal}. Secure upload link active for 48 hours.`,
      linkUrl: `/c/${companySlug}/dashboard/documents`,
      isRead: false,
      severity: "info",
    })

    setNewDocTitle("")
    setDialogOpen(false)
    toast.success("Document Request Dispatched", {
      description: `Sent 1-tap WhatsApp mobile upload link to buyer for "${newDocTitle}".`,
    })
  }

  const handleNudgeClient = (doc: DocumentItem) => {
    const cleanPhone = "9822011223"
    const uploadUrl = `https://crm.gharsetu.in/u/${doc.id}?deal=${encodeURIComponent(doc.dealName)}`
    const message = encodeURIComponent(
      `Hello! This is Sameer Khan from Gharsetu Realty.\n\nTo expedite your property registration and bank disbursement for *${doc.dealName}*, please take a clear photo of your *${doc.docTitle}* using our secure 1-tap mobile upload portal:\n\n👉 ${uploadUrl}\n\n• No app download required\n• MahaRERA & DPDP encrypted\n\nFeel free to reply if you need assistance!`
    )

    window.open(`https://wa.me/91${cleanPhone}?text=${message}`, "_blank", "noopener,noreferrer")

    store.updateDocumentStatus(doc.id, "Missing", `Nudge resent via WhatsApp on ${new Date().toLocaleDateString()}`)

    toast.success("WhatsApp Nudge Delivered", {
      description: `Instant mobile upload link resent to buyer for "${doc.docTitle}".`,
    })
  }

  const handleStatusChange = (docId: string, newStatus: DocumentItem["status"]) => {
    store.updateDocumentStatus(docId, newStatus)
    toast.success("Document Status Updated", {
      description: `Updated status to "${newStatus}".`,
    })
  }

  const handleSimulateBuyerUpload = (doc: DocumentItem) => {
    store.updateDocumentStatus(
      doc.id,
      "Received",
      `Uploaded by buyer via mobile camera at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    )

    store.addNotification({
      userName: "Sameer Khan",
      type: "document",
      title: "Document Received via Mobile Link",
      message: `${doc.dealName}: Buyer uploaded "${doc.docTitle}". Ready for legal verification.`,
      linkUrl: `/c/${companySlug}/dashboard/documents`,
      isRead: false,
      severity: "info",
    })

    toast.success(`Buyer Upload Received`, {
      description: `Received "${doc.docTitle}" via WhatsApp mobile link. Verification note updated.`,
    })
  }

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              Legal &amp; Registration Track
            </span>
            <span className="text-xs text-[#5B6B65]">· MahaRERA Compliant</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Document Vault &amp; Checklists
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            MahaRERA compliance verification, agreement to sale tracking, and 1-tap WhatsApp camera upload links.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Button
            type="button"
            onClick={() => {
              toast.success("Document Vault Archive Exported", {
                description: `Exported full checklist for ${selectedDealName} as compressed audit zip.`,
              })
            }}
            className="border border-[#CCD4CE] bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] text-xs h-9 px-3 flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Download className="size-3.5 text-[#0F766E]" />
            <span>Export Docket</span>
          </Button>

          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 py-2 flex items-center gap-2 shadow-sm cursor-pointer h-9 text-xs">
                <Plus className="size-4" />
                <span>Request Document</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[480px]">
              <form onSubmit={handleRequestDoc}>
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold text-[#14211C]">
                    Request Client Document
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#5B6B65]">
                    Generate an instant WhatsApp camera upload link so the buyer can photograph and upload directly.
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-4 py-4 text-xs">
                  <div className="grid gap-1.5">
                    <Label htmlFor="dealChoice" className="text-xs font-semibold text-[#14211C]">
                      Target Deal
                    </Label>
                    <Select value={newDocTargetDeal} onValueChange={setNewDocTargetDeal}>
                      <SelectTrigger id="dealChoice" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {dealNamesList.map((d) => (
                          <SelectItem key={d} value={d} className="text-xs">
                            {d}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="docTrack" className="text-xs font-semibold text-[#14211C]">
                      Compliance Category
                    </Label>
                    <Select value={newDocTrack} onValueChange={setNewDocTrack}>
                      <SelectTrigger id="docTrack" className="text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Legal & Registration">Legal &amp; Registration Track</SelectItem>
                        <SelectItem value="MahaRERA & Compliance">MahaRERA &amp; Project Compliance</SelectItem>
                        <SelectItem value="Bank Loan Underwriting">Bank Loan &amp; Income Verification</SelectItem>
                        <SelectItem value="Buyer KYC">Buyer KYC &amp; Identity</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="doc" className="text-xs font-semibold text-[#14211C]">
                      Document Name
                    </Label>
                    <Input
                      id="doc"
                      value={newDocTitle}
                      onChange={(e) => setNewDocTitle(e.target.value)}
                      placeholder="e.g. Bank Statement (6 months)"
                      className="text-xs bg-white border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B] placeholder:opacity-100"
                      required
                    />
                  </div>

                  {/* Preset Pills */}
                  <div className="grid gap-1.5">
                    <span className="text-[11px] font-medium text-[#5B6B65]">Quick Presets:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {documentPresets.map((preset) => (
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
                    className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold text-xs py-2"
                  >
                    Send 1-Tap WhatsApp Mobile Link
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Main Grid: Left Column Deal Selector, Right Column Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Active Deals List */}
        <div className="space-y-4">
          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <div>
                <h3 className="font-bold text-sm text-[#14211C]">Active Deals</h3>
                <p className="text-[11px] text-[#5B6B65]">Select deal to review legal checklist</p>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0F766E]">
                {dealNamesList.length} Deals
              </span>
            </div>

            {/* Deal Search */}
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-[#5B6B65]" />
              <Input
                value={dealSearchQuery}
                onChange={(e) => setDealSearchQuery(e.target.value)}
                placeholder="Filter deals..."
                className="pl-7 h-7 text-xs bg-[#F6F7F5] border-[#CCD4CE] text-[#14211C] placeholder:text-[#64748B]"
              />
            </div>

            {/* Deals List */}
            <div className="flex flex-col gap-2 max-h-[520px] overflow-y-auto pr-1">
              {dealNamesList
                .filter((name) => name.toLowerCase().includes(dealSearchQuery.toLowerCase()))
                .map((dealName) => {
                  const dealDocs = documents.filter((d) => d.dealName === dealName)
                  const vCount = dealDocs.filter(
                    (d) => d.status === "Verified" || d.status === "Received" || d.status === "Signed"
                  ).length
                  const total = dealDocs.length || 5
                  const isComplete = vCount === total && total > 0
                  const isSelected = selectedDealName === dealName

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
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-bold text-xs text-[#14211C]">{dealName}</div>
                          <div className="text-[11px] text-[#5B6B65] mt-0.5">
                            {total} compliance documents
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isComplete
                              ? "bg-[#E3F2EF] text-[#0B4F49]"
                              : vCount > 0
                              ? "bg-[#FDEBD0] text-[#8A4B00]"
                              : "bg-[#FBE0DC] text-[#8F2A1D]"
                          }`}
                        >
                          {isComplete ? "Complete" : `${vCount} of ${total} ready`}
                        </span>
                      </div>

                      {/* Mini Progress Bar */}
                      <div className="w-full bg-[#E3E7E4] rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isComplete ? "bg-[#0F766E]" : "bg-[#D97706]"
                          }`}
                          style={{ width: `${Math.round((vCount / total) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
            </div>
          </Card>

          {/* Quick Upload Portal Feature Card */}
          <Card className="p-4 bg-[#F1F8F6] border border-[#CFE3DE] text-[#14211C] rounded-xl shadow-xs flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-lg bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                <Smartphone className="size-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs text-[#14211C]">WhatsApp Camera Uploads</h4>
                <p className="text-[10px] text-[#0F766E] font-medium">Zero App Installation Required</p>
              </div>
            </div>
            <p className="text-[11px] text-[#5B6B65] leading-relaxed">
              Buyers simply tap a secure WhatsApp link, take a high-res photo with their smartphone camera, and Gharsetu OCR verifies PAN, Aadhaar, and RERA registration automatically.
            </p>
            <div className="flex items-center gap-1.5 text-[10px] text-[#0B4F49] font-medium pt-1 border-t border-[#CFE3DE]">
              <ShieldCheck className="size-3.5 text-[#0F766E]" />
              <span>DPDP Act 2023 &amp; AES-256 Encrypted</span>
            </div>
          </Card>
        </div>

        {/* Right Column: Detailed Checklist Table */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
            <div>
              {/* Header Info */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-3 border-b border-[#EEF1EF]">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-[#14211C]">
                      Checklist · {selectedDealName}
                    </h3>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        readinessPercent === 100
                          ? "bg-[#E3F2EF] text-[#0B4F49]"
                          : "bg-[#FDEBD0] text-[#8A4B00]"
                      }`}
                    >
                      {readinessPercent}% Verified
                    </span>
                  </div>
                  <p className="text-xs text-[#5B6B65] mt-0.5">
                    {verifiedCount} of {currentDealDocs.length} documents verified for registration &amp; disbursement
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      // Nudge all missing
                      const missing = currentDealDocs.filter((d) => d.status === "Missing")
                      if (missing.length === 0) {
                        toast.info("All documents are already received or verified!")
                      } else {
                        missing.forEach((d) => handleNudgeClient(d))
                      }
                    }}
                    className="border border-[#CCD4CE] bg-white text-[#0F766E] hover:text-[#0F766E] hover:bg-[#E3F2EF] text-xs h-8 px-2.5 flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <Send className="size-3" />
                    <span>Nudge All Missing</span>
                  </Button>
                </div>
              </div>

              {/* Checklist Table */}
              <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                      <th className="py-2.5 px-3 font-semibold">Document Title</th>
                      <th className="py-2.5 px-3 font-semibold">Category</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                      <th className="py-2.5 px-3 font-semibold">Verification Audit Note</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1EF]">
                    {currentDealDocs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-[#5B6B65]">
                          No documents requested yet for this deal. Click &quot;Request Document&quot; above to initiate.
                        </td>
                      </tr>
                    ) : (
                      currentDealDocs.map((doc) => (
                        <tr key={doc.id} className="hover:bg-[#F9FAF9] transition-colors">
                          <td className="py-3 px-3">
                            <div className="font-bold text-[#14211C] flex items-center gap-1.5">
                              <FileText className="size-3.5 text-[#0F766E]" />
                              <span>{doc.docTitle}</span>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-[#5B6B65]">
                            <span className="text-[11px] px-2 py-0.5 rounded bg-[#EEF1EF] text-[#14211C] font-medium">
                              {doc.requiredFor}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-center">
                            <Select
                              value={doc.status}
                              onValueChange={(val) => handleStatusChange(doc.id, val as DocumentItem["status"])}
                            >
                              <SelectTrigger
                                className={`h-6 px-2 text-[10px] font-bold rounded-full border-none shadow-none inline-flex items-center gap-1 ${
                                  doc.status === "Verified" || doc.status === "Received" || doc.status === "Signed"
                                    ? "bg-[#E3F2EF] text-[#0B4F49]"
                                    : doc.status === "Draft"
                                    ? "bg-[#FDEBD0] text-[#8A4B00]"
                                    : "bg-[#FBE0DC] text-[#8F2A1D]"
                                }`}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="text-xs">
                                <SelectItem value="Verified">Verified (Legal OK)</SelectItem>
                                <SelectItem value="Signed">Signed (E-sign)</SelectItem>
                                <SelectItem value="Received">Received (Pending Review)</SelectItem>
                                <SelectItem value="Draft">Draft (In Review)</SelectItem>
                                <SelectItem value="Missing">Missing (Needs Upload)</SelectItem>
                              </SelectContent>
                            </Select>
                          </td>

                          <td className="py-3 px-3 text-[#5B6B65] max-w-[200px]">
                            <div className="text-[11px] truncate" title={doc.note}>
                              {doc.note}
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* If Missing: 1-Tap Nudge */}
                              {doc.status === "Missing" && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleNudgeClient(doc)}
                                  className="text-[#0F766E] hover:text-[#0d655e] hover:bg-[#E3F2EF] text-xs h-7 px-2"
                                  title="Send WhatsApp Link"
                                >
                                  <Send className="size-3 mr-1" />
                                  <span>Nudge</span>
                                </Button>
                              )}

                              {/* Simulate Mobile Camera Upload */}
                              {doc.status === "Missing" && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleSimulateBuyerUpload(doc)}
                                  className="text-[#8A4B00] hover:bg-[#FDEBD0] text-xs h-7 px-2"
                                  title="Simulate Buyer Upload"
                                >
                                  <Camera className="size-3 mr-1" />
                                  <span>Simulate</span>
                                </Button>
                              )}

                              {/* View / Preview */}
                              {doc.status !== "Missing" && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setPreviewDoc(doc)}
                                  className="text-[#14211C] hover:bg-[#EEF1EF] text-xs h-7 px-2"
                                  title="View Document"
                                >
                                  <Eye className="size-3 mr-1" />
                                  <span>View</span>
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bottom Callout Notice */}
            <div className="p-3.5 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg mt-6 text-xs text-[#0B4F49] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-[#0F766E] shrink-0" />
                <span>
                  <strong>Clients upload directly via WhatsApp secure token.</strong> No external mobile app download needed. Uploads undergo automated RERA validation.
                </span>
              </div>
              <span className="font-bold text-[11px] text-[#0F766E] hidden sm:inline-block">
                MahaRERA Ready
              </span>
            </div>
          </Card>
        </div>
      </div>

      {/* Document Preview Modal */}
      {previewDoc && (
        <Dialog open={!!previewDoc} onOpenChange={(open) => !open && setPreviewDoc(null)}>
          <DialogContent className="sm:max-w-[540px]">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                <FileCheck className="size-5 text-[#0F766E]" />
                <span>{previewDoc.docTitle}</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                {previewDoc.dealName} · Track: {previewDoc.requiredFor}
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-3 text-xs">
              <div className="p-4 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4] space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#5B6B65]">Verification Status:</span>
                  <span className="font-bold text-[#0F766E]">{previewDoc.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6B65]">Audit Trail:</span>
                  <span className="font-medium text-[#14211C]">{previewDoc.note}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6B65]">Document Hash:</span>
                  <span className="font-mono text-[10px] text-[#5B6B65]">SHA-256: 8a7f...d942</span>
                </div>
              </div>

              {/* Simulated Document Preview Canvas */}
              <div className="border border-dashed border-[#CCD4CE] bg-white rounded-lg p-6 flex flex-col items-center justify-center text-center gap-2">
                <FileText className="size-10 text-[#0F766E]" />
                <div className="font-bold text-xs text-[#14211C]">{previewDoc.docTitle}.pdf</div>
                <div className="text-[11px] text-[#5B6B65]">
                  Verified Digital Copy with Embedded Aadhaar Timestamp
                </div>
              </div>
            </div>

            <DialogFooter className="flex flex-row justify-between items-center sm:justify-between">
              <Button
                variant="outline"
                onClick={() => setPreviewDoc(null)}
                className="text-xs h-8 text-[#14211C]"
              >
                Close
              </Button>
              <Button
                onClick={() => {
                  toast.success("Document Downloaded", {
                    description: `Downloaded ${previewDoc.docTitle} for legal review.`,
                  })
                  setPreviewDoc(null)
                }}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs h-8 flex items-center gap-1.5"
              >
                <Download className="size-3.5" />
                <span>Download Verified Copy</span>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
