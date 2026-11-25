"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Table,
  Upload,
  X,
  Zap,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useGharsetuStore } from "@/hooks/use-gharsetu-store"
import { toast } from "sonner"

export default function DataBackupPage() {
  const params = useParams()
  const companySlug = (Array.isArray(params.company) ? params.company[0] : params.company) || "dashboard-realty-hub"

  const { contacts, leads, properties, siteVisits, deals, documents, activities, auditLogs, store } = useGharsetuStore()

  // State
  const [restoreModalOpen, setRestoreModalOpen] = React.useState(false)
  const [selectedBackupForRestore, setSelectedBackupForRestore] = React.useState<string | null>(null)
  const [maskPhones, setMaskPhones] = React.useState(false)

  // CSV Import Wizard State
  const [importModalOpen, setImportModalOpen] = React.useState(false)
  const [importFileName, setImportFileName] = React.useState<string | null>(null)
  const [importedSampleRows, setImportedSampleRows] = React.useState<Array<{ name: string; mobile: string; project: string; budget: string; source: string }>>([])
  const [isProcessingImport, setIsProcessingImport] = React.useState(false)

  // Backups Ledger
  const backups = [
    {
      id: "bk-2026-11-25",
      when: "Today, 02:00 AM",
      type: "Automatic Nightly",
      contents: `${leads.length} leads, ${properties.length} properties, ${deals.length} deals`,
      size: "2.4 MB",
      hash: "SHA256:8f2a...1e4c",
      status: "Complete",
    },
    {
      id: "bk-2026-11-24",
      when: "Yesterday, 02:00 AM",
      type: "Automatic Nightly",
      contents: "214 leads, 6 properties, 14 deals",
      size: "2.3 MB",
      hash: "SHA256:7b1e...9d3f",
      status: "Complete",
    },
    {
      id: "bk-2026-11-23",
      when: "23 Nov, 02:00 AM",
      type: "Automatic Nightly",
      contents: "210 leads, 6 properties, 14 deals",
      size: "2.3 MB",
      hash: "SHA256:4c9b...5a2e",
      status: "Complete",
    },
    {
      id: "bk-2026-11-20",
      when: "20 Nov, 02:00 AM",
      type: "Pre-Campaign Milestone",
      contents: "198 leads, 5 properties, 12 deals",
      size: "2.1 MB",
      hash: "SHA256:1a7f...8c0b",
      status: "Complete",
    },
  ]

  // Full Live JSON Export
  const handleExportFullJSON = () => {
    try {
      const snapshot = {
        metadata: {
          agency: "Gharsetu Realty Advisors LLP",
          reraRegNo: "A52100018902",
          exportedAt: new Date().toISOString(),
          version: "2.0-dpdp-compliant",
          totalEntities: {
            leads: leads.length,
            contacts: contacts.length,
            properties: properties.length,
            siteVisits: siteVisits.length,
            deals: deals.length,
            documents: documents.length,
            activities: activities.length,
            auditLogs: auditLogs.length,
          },
        },
        data: {
          leads,
          contacts,
          properties,
          siteVisits,
          deals,
          documents,
          activities,
          auditLogs,
        },
      }

      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `gharsetu-crm-full-snapshot-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      toast.success("Full Database JSON Exported", {
        description: `Exported ${leads.length} leads, ${properties.length} properties, and all activity audit logs.`,
      })
    } catch {
      toast.error("Export failed. Please try again.")
    }
  }

  // Export Specific Entities to CSV
  const handleExportCSV = (entity: "leads" | "properties" | "deals") => {
    let filename = ""
    let headers: string[] = []
    let rows: string[][] = []

    if (entity === "leads") {
      filename = `gharsetu-leads-${new Date().toISOString().slice(0, 10)}.csv`
      headers = ["ID", "Name", "Mobile", "BHK", "Locality", "Budget", "Source", "Status", "Score", "Agent"]
      rows = leads.map((l) => [
        l.id,
        `"${l.name}"`,
        maskPhones ? `"${l.mobile.slice(0, 5)}*****"` : `"${l.mobile}"`,
        `"${l.bhk}"`,
        `"${l.locality}"`,
        `"${l.budgetDisplay}"`,
        `"${l.source}"`,
        `"${l.status}"`,
        String(l.score),
        `"${l.assignedAgent}"`,
      ])
    } else if (entity === "properties") {
      filename = `gharsetu-properties-${new Date().toISOString().slice(0, 10)}.csv`
      headers = ["ID", "Title", "Location", "Price", "Typology", "RERA Reg", "Status"]
      rows = properties.map((p) => [
        p.id,
        `"${p.title}"`,
        `"${p.locality}, ${p.city}"`,
        `"${p.priceDisplay || p.price}"`,
        `"${p.bhk}"`,
        `"${p.reraNumber || "N/A"}"`,
        `"${p.status}"`,
      ])
    } else if (entity === "deals") {
      filename = `gharsetu-deals-${new Date().toISOString().slice(0, 10)}.csv`
      headers = ["ID", "Lead Name", "Property", "Deal Value", "Brokerage Rate", "Commission Amount", "Status"]
      rows = deals.map((d) => [
        d.id,
        `"${d.leadName}"`,
        `"${d.propertyTitle}"`,
        `"${d.dealValue}"`,
        `${d.commissionRate}%`,
        `"${d.commissionAmount}"`,
        `"${d.status}"`,
      ])
    }

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement("a")
    link.setAttribute("href", encodedUri)
    link.setAttribute("download", filename)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    toast.success(`${entity.toUpperCase()} CSV Downloaded`, {
      description: `Downloaded ${rows.length} records in standardized format.`,
    })
  }

  // Load sample 99acres leads into import wizard preview
  const handleLoadSample99acres = () => {
    setImportFileName("99acres_Baner_Enquiries_Nov2026.xlsx")
    setImportedSampleRows([
      { name: "Sunil Deshmukh", mobile: "+91 98230 44102", project: "Skyline Heights", budget: "₹1.40 Cr", source: "99acres" },
      { name: "Priyanka Kulkarni", mobile: "+91 97654 33210", project: "Metro Square", budget: "₹95 L", source: "99acres" },
      { name: "Ketan Shah", mobile: "+91 98901 22450", project: "Orchid Villas", budget: "₹2.80 Cr", source: "99acres" },
      { name: "Anil Wagh", mobile: "+91 98223 99881", project: "Green Acres", budget: "₹75 L", source: "99acres" },
    ])
    toast.info("Sample 99acres Portal Batch Loaded", {
      description: "Mapped 4 high-intent buyer leads with phone numbers and budgets.",
    })
  }

  // Process and actually insert leads into the live store
  const handleProcessImport = () => {
    if (importedSampleRows.length === 0) {
      toast.error("Please load or drop a CSV spreadsheet first.")
      return
    }

    setIsProcessingImport(true)
    setTimeout(() => {
      importedSampleRows.forEach((row) => {
        store.addLead({
          name: row.name,
          mobile: row.mobile,
          bhk: "3 BHK",
          locality: row.project.includes("Skyline") ? "Baner" : row.project.includes("Metro") ? "Hinjewadi" : "Kharadi",
          city: "Pune",
          budgetDisplay: row.budget,
          source: "99acres",
          assignedAgent: "Sameer Khan",
          status: "New",
        })
      })

      setIsProcessingImport(false)
      setImportModalOpen(false)
      setImportedSampleRows([])
      setImportFileName(null)

      toast.success("Portal Batch Successfully Ingested!", {
        description: `Imported 4 fresh leads into Sameer Khan's active pipeline with auto-calculated lead scores.`,
      })
    }, 800)
  }

  // Simulate snapshot restore
  const handleSimulateRestore = () => {
    toast.success("Snapshot Integrity Validated", {
      description: "SHA-256 hash verified. Sandbox integrity check passed with 0 conflicts.",
    })
    setRestoreModalOpen(false)
  }

  return (
    <div className="flex-1 p-4 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E3F2EF] text-[#0F766E] border border-[#CFE3DE]">
              <ShieldCheck className="size-3.5" />
              DPDP Act 2023 &amp; MahaRERA Compliant
            </span>
            <span className="text-xs text-[#5B6B65]">· AES-256 GCM Encrypted</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
            Data Export, Backup &amp; Compliance
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Full-database JSON &amp; CSV snapshots, portal leads CSV import wizard, and automated nightly cloud backups.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          {/* CSV Import Wizard Dialog */}
          <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] font-semibold text-xs h-9 px-3 flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <Upload className="size-3.5" />
                <span>Import Portal Leads (CSV)</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl bg-white border border-[#CCD4CE] text-[#14211C] p-6 rounded-xl">
              <DialogHeader>
                <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                  <FileSpreadsheet className="size-5 text-[#0F766E]" />
                  99acres &amp; MagicBricks Lead Import Wizard
                </DialogTitle>
                <DialogDescription className="text-xs text-[#5B6B65]">
                  Upload enquiry spreadsheets exported from real estate portals to bulk-inject qualified leads.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-xs">
                {/* Dropzone area */}
                <div className="p-6 border-2 border-dashed border-[#CCD4CE] rounded-xl text-center bg-[#F8FAF9] hover:bg-[#F1F8F6] transition-colors">
                  <FileSpreadsheet className="size-8 text-[#0F766E] mx-auto mb-2" />
                  <div className="font-bold text-[#14211C]">
                    {importFileName ? importFileName : "Drag and drop your portal export spreadsheet here"}
                  </div>
                  <p className="text-[11px] text-[#5B6B65] mt-1">Supports .CSV, .XLSX exports from 99acres, MagicBricks, Housing.com</p>

                  <div className="mt-3 flex items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleLoadSample99acres}
                      className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs h-8 cursor-pointer"
                    >
                      <Zap className="size-3 text-[#0F766E]" />
                      Load Sample 99acres File
                    </Button>
                  </div>
                </div>

                {/* Column Mapping Preview */}
                {importedSampleRows.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-[#14211C]">
                        Detected Columns &amp; Lead Previews ({importedSampleRows.length} rows ready)
                      </span>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded">
                        Columns Auto-Mapped
                      </span>
                    </div>

                    <div className="max-h-44 overflow-y-auto border border-[#E3E7E4] rounded-lg">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-[#F8FAF9] text-[#5B6B65] sticky top-0 border-b border-[#E3E7E4]">
                          <tr>
                            <th className="py-2 px-2.5">Buyer Name</th>
                            <th className="py-2 px-2.5">Mobile</th>
                            <th className="py-2 px-2.5">Project Inquiry</th>
                            <th className="py-2 px-2.5">Budget</th>
                            <th className="py-2 px-2.5">Source</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF1EF]">
                          {importedSampleRows.map((r, i) => (
                            <tr key={i} className="hover:bg-[#F9FAF9]">
                              <td className="py-2 px-2.5 font-semibold text-[#14211C]">{r.name}</td>
                              <td className="py-2 px-2.5 text-[#5B6B65] font-mono">{r.mobile}</td>
                              <td className="py-2 px-2.5 text-[#0F766E] font-medium">{r.project}</td>
                              <td className="py-2 px-2.5 font-semibold text-[#14211C]">{r.budget}</td>
                              <td className="py-2 px-2.5 text-[#5B6B65]">{r.source}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 sm:gap-0 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setImportModalOpen(false)
                    setImportedSampleRows([])
                    setImportFileName(null)
                  }}
                  className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs h-9 cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={importedSampleRows.length === 0 || isProcessingImport}
                  onClick={handleProcessImport}
                  className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-4 cursor-pointer"
                >
                  {isProcessingImport ? "Importing to CRM..." : `Process & Ingest ${importedSampleRows.length} Leads`}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Full Download Button */}
          <Button
            onClick={handleExportFullJSON}
            className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-3.5 flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Download className="size-4" />
            <span>Download Full JSON Snapshot</span>
          </Button>
        </div>
      </div>

      {/* DPDP Compliance & Privacy Masking Bar */}
      <Card className="p-4 bg-white border border-[#CFE3DE] rounded-xl shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-[#E3F2EF] text-[#0F766E] rounded-lg shrink-0">
            <ShieldCheck className="size-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm text-[#14211C]">DPDP Act 2023 Digital Persona Protection &amp; Data Rights</h3>
              <span className="text-[10px] bg-[#E3F2EF] text-[#0B4F49] font-bold px-2 py-0.5 rounded-full">
                Active Policy
              </span>
            </div>
            <p className="text-xs text-[#5B6B65] mt-0.5">
              Personal identifiable information (PII) is encrypted with AES-256 GCM. Client consent timestamps are logged on every WhatsApp outreach.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setMaskPhones(!maskPhones)
              toast.info(maskPhones ? "Phone Number Masking Disabled" : "Phone Number Masking Enabled (+91 98*** **421)")
            }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#CCD4CE] bg-[#F8FAF9] hover:bg-[#EEF1EF] text-xs font-semibold text-[#14211C] transition-colors cursor-pointer"
          >
            {maskPhones ? <Eye className="size-3.5 text-[#0F766E]" /> : <EyeOff className="size-3.5 text-[#5B6B65]" />}
            <span>{maskPhones ? "Unmask Numbers" : "Mask Numbers for Telecallers"}</span>
          </button>
        </div>
      </Card>

      {/* Grid: 1-Click Export Cards & Backups Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ================= LEFT COL: INSTANT EXPORT TILES ================= */}
        <div className="flex flex-col gap-5">
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
            <div className="border-b border-[#EEF1EF] pb-3">
              <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
                <Database className="size-5 text-[#0F766E]" />
                On-Demand Data Exports
              </h3>
              <p className="text-xs text-[#5B6B65] mt-0.5">
                Your agency data always belongs to you. Export granular entity tables or full database dumps anytime.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Full JSON */}
              <div className="p-3.5 bg-[#F8FAF9] border border-[#E3E7E4] rounded-xl flex flex-col justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
                    <Database className="size-4 text-[#0F766E]" />
                    Full CRM Snapshot
                  </div>
                  <div className="text-[11px] text-[#5B6B65] mt-1">
                    All 8 entities (leads, contacts, properties, site visits, deals, docs, activities, audit logs) in single JSON.
                  </div>
                </div>
                <Button
                  onClick={handleExportFullJSON}
                  size="sm"
                  className="w-full bg-[#0F766E] hover:bg-[#0D655E] text-white text-xs h-8 cursor-pointer"
                >
                  <Download className="size-3.5 mr-1" />
                  Export .JSON
                </Button>
              </div>

              {/* Leads CSV */}
              <div className="p-3.5 bg-[#F8FAF9] border border-[#E3E7E4] rounded-xl flex flex-col justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
                    <FileSpreadsheet className="size-4 text-blue-600" />
                    Leads &amp; Enquiries
                  </div>
                  <div className="text-[11px] text-[#5B6B65] mt-1">
                    {leads.length} leads with contact details, budgets, localities, scores, and assigned agents.
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => handleExportCSV("leads")}
                  size="sm"
                  className="w-full bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs h-8 cursor-pointer"
                >
                  <Download className="size-3.5 mr-1" />
                  Export Leads .CSV
                </Button>
              </div>

              {/* Properties CSV */}
              <div className="p-3.5 bg-[#F8FAF9] border border-[#E3E7E4] rounded-xl flex flex-col justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
                    <Table className="size-4 text-emerald-600" />
                    Properties &amp; Projects
                  </div>
                  <div className="text-[11px] text-[#5B6B65] mt-1">
                    {properties.length} verified Pune developments with RERA numbers, pricing, and configurations.
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => handleExportCSV("properties")}
                  size="sm"
                  className="w-full bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs h-8 cursor-pointer"
                >
                  <Download className="size-3.5 mr-1" />
                  Export Inventory .CSV
                </Button>
              </div>

              {/* Deals CSV */}
              <div className="p-3.5 bg-[#F8FAF9] border border-[#E3E7E4] rounded-xl flex flex-col justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
                    <FileText className="size-4 text-amber-600" />
                    Commissions &amp; Deals
                  </div>
                  <div className="text-[11px] text-[#5B6B65] mt-1">
                    {deals.length} recorded deals with agreement values, brokerage amounts, and invoice references.
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => handleExportCSV("deals")}
                  size="sm"
                  className="w-full bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs h-8 cursor-pointer"
                >
                  <Download className="size-3.5 mr-1" />
                  Export Deals .CSV
                </Button>
              </div>
            </div>
          </Card>

          {/* Retention & Storage Policy Notice */}
          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-2 text-xs">
            <div className="font-bold text-sm text-[#14211C] flex items-center gap-2">
              <Clock className="size-4 text-[#0F766E]" />
              MahaRERA 3-Year Statutory Retention Mandate
            </div>
            <p className="text-[#5B6B65] leading-relaxed">
              Under Maharashtra Real Estate Regulatory Authority regulations, all registered real estate agents must maintain customer transaction records, broker commission receipts, and promotional brochures for a minimum duration of <strong>36 calendar months</strong>.
            </p>
          </Card>
        </div>

        {/* ================= RIGHT COL: NIGHTLY SNAPSHOTS & RESTORE ================= */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center border-b border-[#EEF1EF] pb-3 mb-4">
              <div>
                <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
                  <HardDrive className="size-5 text-[#0F766E]" />
                  Nightly Automated Snapshots
                </h3>
                <p className="text-xs text-[#5B6B65]">Immutable backups stored across geo-redundant Indian cloud data centers (Mumbai).</p>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
                Nightly 2:00 AM Active
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-2.5 px-2 font-semibold">Snapshot Time</th>
                    <th className="py-2.5 px-2 font-semibold">Contents</th>
                    <th className="py-2.5 px-2 font-semibold">Hash Integrity</th>
                    <th className="py-2.5 px-2 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {backups.map((b) => (
                    <tr key={b.id} className="hover:bg-[#F9FAF9] transition-colors">
                      <td className="py-3 px-2">
                        <div className="font-semibold text-[#14211C]">{b.when}</div>
                        <div className="text-[10px] text-[#5B6B65]">{b.type} · {b.size}</div>
                      </td>
                      <td className="py-3 px-2 text-[#5B6B65]">{b.contents}</td>
                      <td className="py-3 px-2 font-mono text-[11px] text-emerald-700">
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="size-3" />
                          {b.hash}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedBackupForRestore(b.id)
                            setRestoreModalOpen(true)
                          }}
                          className="h-7 text-[11px] bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] cursor-pointer"
                        >
                          <RotateCcw className="size-3 mr-1 text-[#0F766E]" />
                          Restore
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-3 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg mt-6 text-xs text-[#0B4F49] flex items-center gap-2">
            <Lock className="size-4 shrink-0 text-[#0F766E]" />
            <span>Encrypted cloud snapshots preserve historical client notes, commission GST entries, and audit trail records.</span>
          </div>
        </Card>
      </div>

      {/* Restore Confirmation Dialog */}
      <Dialog open={restoreModalOpen} onOpenChange={setRestoreModalOpen}>
        <DialogContent className="max-w-md bg-white border border-[#CCD4CE] text-[#14211C] p-6 rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2 text-amber-700">
              <AlertTriangle className="size-5" />
              Simulate Safe Snapshot Restore
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Verify snapshot cryptographic hash and execute simulated rollback check in an isolated sandbox.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#E3E7E4] space-y-1">
              <div className="flex justify-between">
                <span className="text-[#5B6B65]">Selected Snapshot:</span>
                <span className="font-mono font-bold text-[#14211C]">{selectedBackupForRestore}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B6B65]">Integrity Check:</span>
                <span className="text-emerald-700 font-bold flex items-center gap-1">
                  <CheckCircle2 className="size-3" /> SHA-256 Passed
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B6B65]">Affected Records:</span>
                <span className="font-bold text-[#14211C]">214 Leads · 6 Properties · 15 Deals</span>
              </div>
            </div>

            <p className="text-[11px] text-[#5B6B65]">
              Notice: Restoring a historical snapshot resets modified entity stages to the captured point in time. Live user audit logs remain preserved for compliance.
            </p>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRestoreModalOpen(false)}
              className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs h-9 cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSimulateRestore}
              className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-4 cursor-pointer"
            >
              Execute Sandbox Validation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
