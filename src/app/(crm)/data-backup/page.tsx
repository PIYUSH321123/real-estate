"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  KeyRound,
  Lock,
  PhoneOff,
  RefreshCw,
  ServerOff,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ConfirmActionDialog } from "@/components/ui/confirm-dialog"
import { toast } from "sonner"
import { useCrmStore } from "@/hooks/use-crm-store"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { getBrandExportSlug } from "@/config/site-config"

type ExportFormat = "json" | "leads_csv" | "properties_csv" | "deals_csv"

interface BackupSnapshotItem {
  id: string
  createdAt: string
  actorName: string
  status: string
  sizeBytes: number | null
  sha256: string | null
  expiresAt: string | null
  algorithm: string
}

interface DataBackupOverview {
  success: boolean
  agencyName: string
  counts: {
    leads: number
    contacts: number
    properties: number
    siteVisits: number
    deals: number
    documents: number
    activities: number
    auditLogs: number
  }
  telecallerPhoneMasking: boolean
  automatedSnapshotsConfigured: boolean
  cronConfigured?: boolean
  missingBackupKeys?: string[]
  retentionDays?: number
  lastBackup?: BackupSnapshotItem | null
  snapshots?: BackupSnapshotItem[]
  hostingProvider: string
  providerDashboardUrl: string | null
}

interface ColumnMapping {
  name: string
  mobile: string
  project: string
  budget: string
  source: string
  consent: string
}

interface DryRunSummary {
  totalRows: number
  validNewCount: number
  duplicateInDbCount: number
  duplicateInFileCount: number
  invalidCount: number
  consentedCount: number
  unconsentedCount: number
}

interface DryRunInvalidRow {
  rowNumber: number
  name: string
  mobile: string
  reason: string
}

interface DryRunDuplicateRow {
  rowNumber: number
  name: string
  mobile: string
  phoneE164: string
  reason: string
}

interface DryRunResponse {
  success: boolean
  mode: "dry_run"
  summary: DryRunSummary
  invalidRows: DryRunInvalidRow[]
  duplicateRows: DryRunDuplicateRow[]
}

const MAX_CSV_BYTES = 2 * 1024 * 1024 // 2 MB
const MAX_CSV_ROWS = 500
const UNMAPPED_COLUMN = "__UNMAPPED__"

function formatCountLabel(count: number | undefined, singular: string, plural: string): string {
  if (typeof count !== "number" || !Number.isFinite(count)) return "—"
  return `${count} ${count === 1 ? singular : plural}`
}

function parseCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ""
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim())
      cur = ""
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

function parseConsentCell(raw: string | undefined): boolean {
  if (!raw) return false
  const normalized = raw.trim().toLowerCase()
  return ["true", "yes", "y", "1", "opted_in", "opt-in", "granted", "consented"].includes(normalized)
}

function csvEscape(v: string | number | boolean | null | undefined): string {
  const s = String(v ?? "")
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function autoMapColumns(headers: string[]): ColumnMapping {
  const matchHeader = (patterns: string[]): string => {
    const found = headers.find((h) => {
      const low = h.toLowerCase()
      return patterns.some((p) => low.includes(p))
    })
    return found ?? UNMAPPED_COLUMN
  }

  return {
    name: matchHeader(["name", "buyer", "client", "customer"]),
    mobile: matchHeader(["mobile", "phone", "contact", "whatsapp"]),
    project: matchHeader(["project", "locality", "property", "listing"]),
    budget: matchHeader(["budget", "price", "ticket"]),
    source: matchHeader(["source", "channel", "campaign", "portal"]),
    consent: matchHeader(["consent", "opt_in", "optin", "whatsapp_opt_in", "permission"]),
  }
}

export default function DataBackupPage() {
  const { store } = useCrmStore()
  const activeAgent = useActiveAgent()

  // Overview state fetched from /api/data-backup
  const [overview, setOverview] = useState<DataBackupOverview | null>(null)
  const [overviewLoading, setOverviewLoading] = useState<boolean>(true)
  const [overviewError, setOverviewError] = useState<string | null>(null)
  const [refreshNonce, setRefreshNonce] = useState<number>(0)

  // Export dialog & password re-auth state
  const [exportFormat, setExportFormat] = useState<ExportFormat | null>(null)
  const [exportPassword, setExportPassword] = useState<string>("")
  const [maskExportPhones, setMaskExportPhones] = useState<boolean>(true)
  const [exportError, setExportError] = useState<string | null>(null)
  const [isExporting, setIsExporting] = useState<boolean>(false)

  // Telecaller phone masking toggle confirm dialog
  const [maskConfirmOpen, setMaskConfirmOpen] = useState<boolean>(false)
  const [isUpdatingMasking, setIsUpdatingMasking] = useState<boolean>(false)
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState<boolean>(false)

  const handleRunEncryptedSnapshot = async () => {
    if (!isAdmin || isCreatingSnapshot) return
    setIsCreatingSnapshot(true)
    try {
      const res = await fetch("/api/data-backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_snapshot" }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.error || "Failed to create encrypted snapshot.")
      }
      toast.success("Encrypted Backup Snapshot Saved", {
        description: `AES-256-GCM encrypted copy stored (${json.snapshot?.retentionDays || 30}-day retention).`,
      })
      setRefreshNonce((n) => n + 1)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to create encrypted snapshot")
    } finally {
      setIsCreatingSnapshot(false)
    }
  }

  // CSV Import Wizard state
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false)
  const [importFileName, setImportFileName] = useState<string | null>(null)
  const [rawHeaders, setRawHeaders] = useState<string[]>([])
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [truncatedRowNotice, setTruncatedRowNotice] = useState<string | null>(null)
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({
    name: UNMAPPED_COLUMN,
    mobile: UNMAPPED_COLUMN,
    project: UNMAPPED_COLUMN,
    budget: UNMAPPED_COLUMN,
    source: UNMAPPED_COLUMN,
    consent: UNMAPPED_COLUMN,
  })
  const [dryRunResult, setDryRunResult] = useState<DryRunResponse | null>(null)
  const [isDryRunning, setIsDryRunning] = useState<boolean>(false)
  const [isCommittingImport, setIsCommittingImport] = useState<boolean>(false)
  const [importError, setImportError] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const isAdmin = String(activeAgent.role || "").toUpperCase() === "ADMIN"

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/data-backup", { signal: controller.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(body?.error || `Failed to load backup overview (${res.status})`)
        }
        return body as DataBackupOverview
      })
      .then((data) => {
        setOverview(data)
        setOverviewError(null)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setOverview(null)
        setOverviewError(err instanceof Error ? err.message : "Could not load workspace data summary.")
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setOverviewLoading(false)
        }
      })

    return () => controller.abort()
  }, [refreshNonce])

  const triggerReloadOverview = () => {
    setOverviewLoading(true)
    setOverviewError(null)
    setRefreshNonce((n) => n + 1)
  }

  const mappedImportRows = useMemo(() => {
    if (rawHeaders.length === 0 || rawRows.length === 0) return []
    const idxOf = (headerName: string) =>
      headerName && headerName !== UNMAPPED_COLUMN ? rawHeaders.indexOf(headerName) : -1

    const nameIdx = idxOf(columnMapping.name)
    const mobileIdx = idxOf(columnMapping.mobile)
    const projectIdx = idxOf(columnMapping.project)
    const budgetIdx = idxOf(columnMapping.budget)
    const sourceIdx = idxOf(columnMapping.source)
    const consentIdx = idxOf(columnMapping.consent)

    return rawRows.map((cols, i) => ({
      rowNumber: i + 2, // 1-based CSV file line number (header = line 1)
      name: nameIdx >= 0 ? (cols[nameIdx] ?? "").trim() : "",
      mobile: mobileIdx >= 0 ? (cols[mobileIdx] ?? "").trim() : "",
      project: projectIdx >= 0 ? (cols[projectIdx] ?? "").trim() || undefined : undefined,
      budget: budgetIdx >= 0 ? (cols[budgetIdx] ?? "").trim() || undefined : undefined,
      source: sourceIdx >= 0 ? (cols[sourceIdx] ?? "").trim() || undefined : undefined,
      consent: consentIdx >= 0 ? parseConsentCell(cols[consentIdx]) : false,
    }))
  }, [rawHeaders, rawRows, columnMapping])

  const preview20Rows = useMemo(() => mappedImportRows.slice(0, 20), [mappedImportRows])

  const unconsentedPreviewCount = useMemo(
    () => mappedImportRows.filter((r) => !r.consent).length,
    [mappedImportRows],
  )

  const handleOpenExportDialog = (format: ExportFormat) => {
    if (!isAdmin) {
      toast.error("Admin role is required to export workspace data.")
      return
    }
    setExportError(null)
    setExportPassword("")
    setExportFormat(format)
  }

  const handleRunStreamedExport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!exportFormat) return
    if (!exportPassword.trim()) {
      setExportError("Please re-enter your account password to authorise this export.")
      return
    }

    setIsExporting(true)
    setExportError(null)

    try {
      const res = await fetch("/api/data-backup/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: exportFormat,
          password: exportPassword,
          maskPhones: maskExportPhones,
        }),
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        const msg =
          typeof body?.error === "string" && body.error.trim().length > 0
            ? body.error
            : res.status === 401
              ? "Incorrect password. Export cancelled."
              : res.status === 429
                ? "Export rate limit reached (3 exports per hour). Try again later."
                : "Export failed."
        setExportError(msg)
        return
      }

      const contentDisposition = res.headers.get("Content-Disposition") || ""
      const filenameMatch = /filename="?([^";]+)"?/i.exec(contentDisposition)
      const dateStr = new Date().toISOString().slice(0, 10)
      const fallbackSlug = getBrandExportSlug()
      const defaultFilename =
        exportFormat === "json"
          ? `${fallbackSlug}-workspace-export-${dateStr}.json`
          : `${fallbackSlug}-${exportFormat.replace("_csv", "")}-${dateStr}.csv`
      const downloadName = filenameMatch?.[1] || defaultFilename

      const blob = await res.blob()
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = objectUrl
      anchor.download = downloadName
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
      URL.revokeObjectURL(objectUrl)

      setExportPassword("")
      setExportFormat(null)
      toast.success("Export downloaded", {
        description: `Saved ${downloadName} and logged export event in Audit Trail.`,
      })
      triggerReloadOverview()
    } catch {
      setExportError("Network error while streaming export. Please retry.")
    } finally {
      setIsExporting(false)
    }
  }

  const handleConfirmTelecallerMaskingToggle = async () => {
    if (!overview) return
    const nextValue = !overview.telecallerPhoneMasking
    setIsUpdatingMasking(true)
    try {
      const res = await fetch("/api/data-backup", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maskTelecallerPhones: nextValue }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body?.error || "Failed to update telecaller masking policy.")
      }
      setOverview((prev) =>
        prev ? { ...prev, telecallerPhoneMasking: Boolean(body.telecallerPhoneMasking) } : prev,
      )
      setMaskConfirmOpen(false)
      await store.syncFromServer(true)
      triggerReloadOverview()
      toast.success(
        body.telecallerPhoneMasking
          ? "Telecaller phone masking enabled"
          : "Telecaller phone masking disabled",
        {
          description:
            "Persisted to organisation policy and applied server-side across Lead APIs.",
        },
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update telecaller masking.")
    } finally {
      setIsUpdatingMasking(false)
    }
  }

  const resetCsvWizard = () => {
    setImportFileName(null)
    setRawHeaders([])
    setRawRows([])
    setTruncatedRowNotice(null)
    setColumnMapping({
      name: UNMAPPED_COLUMN,
      mobile: UNMAPPED_COLUMN,
      project: UNMAPPED_COLUMN,
      budget: UNMAPPED_COLUMN,
      source: UNMAPPED_COLUMN,
      consent: UNMAPPED_COLUMN,
    })
    setDryRunResult(null)
    setImportError(null)
  }

  const handleCsvFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return

    setImportError(null)
    setDryRunResult(null)
    setTruncatedRowNotice(null)

    const lowerName = file.name.toLowerCase()
    if (!lowerName.endsWith(".csv") && file.type !== "text/csv" && file.type !== "application/vnd.ms-excel") {
      setImportError("Unsupported file type. Upload a .csv file only.")
      return
    }

    if (file.size > MAX_CSV_BYTES) {
      setImportError("CSV file exceeds the 2 MB maximum limit. Split the file into smaller batches.")
      return
    }

    try {
      const text = await file.text()
      const nonEmptyLines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0)

      if (nonEmptyLines.length < 2) {
        setImportError("CSV must contain a header row and at least one lead row.")
        return
      }

      const headers = parseCsvLine(nonEmptyLines[0]).map((h, idx) => h || `Column ${idx + 1}`)
      const allDataLines = nonEmptyLines.slice(1)
      const limitedLines = allDataLines.slice(0, MAX_CSV_ROWS)

      if (allDataLines.length > MAX_CSV_ROWS) {
        setTruncatedRowNotice(
          `File has ${allDataLines.length} rows. Only the first ${MAX_CSV_ROWS} rows will be processed in this batch.`,
        )
      }

      const parsedRows = limitedLines.map((line) => parseCsvLine(line))
      setImportFileName(file.name)
      setRawHeaders(headers)
      setRawRows(parsedRows)
      setColumnMapping(autoMapColumns(headers))
    } catch {
      setImportError("Could not read the selected CSV file.")
    }
  }

  const handleUpdateColumnMapping = (field: keyof ColumnMapping, value: string) => {
    setColumnMapping((prev) => ({ ...prev, [field]: value }))
    // Require re-running dry run whenever mapping changes
    setDryRunResult(null)
    setImportError(null)
  }

  const handleDryRunImport = async () => {
    if (columnMapping.name === UNMAPPED_COLUMN || columnMapping.mobile === UNMAPPED_COLUMN) {
      setImportError("Map both Buyer Name and Mobile columns before running the dry-run check.")
      return
    }
    if (mappedImportRows.length === 0) {
      setImportError("No rows available to validate.")
      return
    }

    setIsDryRunning(true)
    setImportError(null)
    try {
      const res = await fetch("/api/data-backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_leads",
          mode: "dry_run",
          rows: mappedImportRows,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload?.error || "Dry-run validation failed.")
      }
      setDryRunResult(payload as DryRunResponse)
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : "Dry-run validation failed.")
    } finally {
      setIsDryRunning(false)
    }
  }

  const handleDownloadInvalidCsv = () => {
    if (!dryRunResult) return
    const rowsToExport = [
      ...dryRunResult.invalidRows.map((r) => ({
        rowNumber: r.rowNumber,
        name: r.name,
        mobile: r.mobile,
        issueType: "INVALID",
        reason: r.reason,
      })),
      ...dryRunResult.duplicateRows.map((d) => ({
        rowNumber: d.rowNumber,
        name: d.name,
        mobile: d.mobile,
        issueType: "DUPLICATE",
        reason: d.reason,
      })),
    ]
    if (rowsToExport.length === 0) return

    const headers = ["Row Number", "Name", "Mobile", "Issue Type", "Reason"]
    const lines = [
      headers.map(csvEscape).join(","),
      ...rowsToExport.map((r) =>
        [r.rowNumber, r.name, r.mobile, r.issueType, r.reason].map(csvEscape).join(","),
      ),
    ]
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `${getBrandExportSlug()}-import-skipped-rows-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleCommitImport = async () => {
    if (!dryRunResult || dryRunResult.summary.validNewCount === 0) {
      setImportError("Run dry-run check first and confirm there is at least 1 valid new lead.")
      return
    }

    setIsCommittingImport(true)
    setImportError(null)
    try {
      const res = await fetch("/api/data-backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_leads",
          mode: "commit",
          rows: mappedImportRows,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload?.error || "Import failed.")
      }

      await store.syncFromServer(true)
      triggerReloadOverview()
      setImportModalOpen(false)
      resetCsvWizard()
      toast.success("CSV Import Committed", {
        description: `Created ${payload.importedCount ?? 0} lead(s); skipped ${payload.skippedDuplicatesCount ?? 0} duplicate(s) and ${payload.invalidCount ?? 0} invalid row(s).`,
      })
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : "Could not commit CSV import.")
    } finally {
      setIsCommittingImport(false)
    }
  }

  const exportFormatTitle: Record<ExportFormat, string> = {
    json: "Full Workspace JSON Export",
    leads_csv: "Leads Registry CSV Export",
    properties_csv: "Properties & Projects CSV Export",
    deals_csv: "Deals & Commissions CSV Export",
  }

  const totalRecordsCount = overview
    ? overview.counts.leads +
      overview.counts.properties +
      overview.counts.deals +
      overview.counts.siteVisits +
      overview.counts.documents +
      overview.counts.activities
    : undefined

  return (
    <div className="flex-1 p-4 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E3F2EF] text-[#0F766E] border border-[#CFE3DE]">
              <ShieldCheck className="size-3.5" />
              Workspace Data Management
            </span>
            <span className="text-xs text-[#5B6B65]">· Admin Export Controls</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
            Data Export, Backup &amp; Compliance
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Password-verified streamed exports, CSV lead import with dry-run validation, and telecaller phone masking controls.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <Button
            type="button"
            variant="outline"
            onClick={triggerReloadOverview}
            disabled={overviewLoading}
            className="bg-white text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs h-9 px-3 cursor-pointer"
          >
            <RefreshCw className={`size-3.5 mr-1.5 ${overviewLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          {/* CSV Import Wizard Dialog */}
          <Dialog
            open={importModalOpen}
            onOpenChange={(open) => {
              setImportModalOpen(open)
              if (!open) resetCsvWizard()
            }}
          >
            <DialogTrigger asChild>
              <Button
                variant="outline"
                disabled={!isAdmin}
                className="bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] font-semibold text-xs h-9 px-3 flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Upload className="size-3.5" />
                <span>Import Portal Leads (CSV)</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-white border border-[#CCD4CE] text-[#14211C] p-6 rounded-xl">
              <DialogHeader>
                <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                  <FileSpreadsheet className="size-5 text-[#0F766E]" />
                  Portal Leads CSV Import Wizard
                </DialogTitle>
                <DialogDescription className="text-xs text-[#5B6B65]">
                  Upload a .csv file (max 2 MB, up to {MAX_CSV_ROWS} rows), map columns, run dry-run duplicate &amp; validation checks, then commit.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-xs">
                {/* Dropzone / file chooser */}
                <div className="p-5 border-2 border-dashed border-[#CCD4CE] rounded-xl text-center bg-[#F8FAF9]">
                  <FileSpreadsheet className="size-7 text-[#0F766E] mx-auto mb-2" />
                  <div className="font-bold text-[#14211C]">
                    {importFileName ? importFileName : "Select a .CSV file (max 2 MB)"}
                  </div>
                  <p className="text-[11px] text-[#5B6B65] mt-1">
                    Supported columns: Name, Mobile, Project/Locality, Budget, Source, and optional Consent (true/yes/1).
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvFileSelect}
                    className="hidden"
                  />
                  <div className="mt-3 flex items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 text-xs font-semibold border-[#CCD4CE] text-[#14211C] bg-white hover:bg-[#EEF1EF] cursor-pointer"
                    >
                      <Upload className="size-3.5 mr-1.5" />
                      {importFileName ? "Choose Different File" : "Choose CSV File"}
                    </Button>
                    {rawRows.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={resetCsvWizard}
                        className="h-8 text-xs text-[#5B6B65] cursor-pointer"
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                </div>

                {importError && (
                  <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] flex items-start gap-2">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                    <span>{importError}</span>
                  </div>
                )}

                {truncatedRowNotice && (
                  <div className="p-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] flex items-center gap-2">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    <span>{truncatedRowNotice}</span>
                  </div>
                )}

                {/* Step 2: Column Mapping */}
                {rawHeaders.length > 0 && (
                  <div className="space-y-3 border border-[#E3E7E4] rounded-xl p-4 bg-[#FCFDFC]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#14211C] text-xs uppercase tracking-wider">
                        Step 1: Map CSV Columns ({rawRows.length} rows detected)
                      </span>
                      <span className="text-[11px] text-[#5B6B65]">* Name and Mobile required</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(
                        [
                          { key: "name", label: "Buyer Name *" },
                          { key: "mobile", label: "Mobile / Phone *" },
                          { key: "project", label: "Project / Locality" },
                          { key: "budget", label: "Budget" },
                          { key: "source", label: "Lead Source" },
                          { key: "consent", label: "Explicit Consent (Optional)" },
                        ] as const
                      ).map((field) => (
                        <div key={field.key} className="space-y-1">
                          <label className="text-[11px] font-semibold text-[#334155]">
                            {field.label}
                          </label>
                          <Select
                            value={columnMapping[field.key]}
                            onValueChange={(v) => handleUpdateColumnMapping(field.key, v)}
                          >
                            <SelectTrigger className="h-8 text-xs bg-white border-[#CCD4CE]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={UNMAPPED_COLUMN}>-- Not mapped --</SelectItem>
                              {rawHeaders.map((header) => (
                                <SelectItem key={`${field.key}-${header}`} value={header}>
                                  {header}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ))}
                    </div>

                    {/* Consent Policy Warning */}
                    {(columnMapping.consent === UNMAPPED_COLUMN || unconsentedPreviewCount > 0) && (
                      <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] flex items-start gap-2">
                        <ShieldAlert className="size-4 shrink-0 mt-0.5 text-[#D97706]" />
                        <div>
                          <div className="font-bold">Consent Notice for Imported Leads</div>
                          <div className="text-[11px] leading-relaxed mt-0.5">
                            {columnMapping.consent === UNMAPPED_COLUMN
                              ? "No Consent column is mapped. All imported leads will be marked without outbound call/WhatsApp consent and blocked by the Compliance Gate until explicit consent is captured."
                              : `${unconsentedPreviewCount} of ${mappedImportRows.length} row(s) do not indicate explicit opt-in and will remain blocked from outbound calls/WhatsApp until consent is recorded.`}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Step 3: Preview first 20 rows */}
                {preview20Rows.length > 0 && (
                  <div className="space-y-2 border border-[#E3E7E4] rounded-xl p-3 bg-white">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#14211C]">
                      <span>Preview (First {preview20Rows.length} of {mappedImportRows.length} mapped rows)</span>
                    </div>
                    <div className="max-h-48 overflow-auto border border-[#E3E7E4] rounded-lg">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="bg-[#F8FAF9] text-[#5B6B65] sticky top-0 border-b border-[#E3E7E4]">
                          <tr>
                            <th className="p-2 font-semibold">Line</th>
                            <th className="p-2 font-semibold">Name</th>
                            <th className="p-2 font-semibold">Mobile</th>
                            <th className="p-2 font-semibold">Project</th>
                            <th className="p-2 font-semibold">Budget</th>
                            <th className="p-2 font-semibold">Source</th>
                            <th className="p-2 font-semibold">Consent</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF1EF]">
                          {preview20Rows.map((row) => (
                            <tr key={row.rowNumber}>
                              <td className="p-2 font-mono text-[#5B6B65]">{row.rowNumber}</td>
                              <td className="p-2 font-medium text-[#14211C]">{row.name || "—"}</td>
                              <td className="p-2 font-mono">{row.mobile || "—"}</td>
                              <td className="p-2 text-[#5B6B65]">{row.project || "—"}</td>
                              <td className="p-2 text-[#5B6B65]">{row.budget || "—"}</td>
                              <td className="p-2 text-[#5B6B65]">{row.source || "—"}</td>
                              <td className="p-2">
                                {row.consent ? (
                                  <span className="px-1.5 py-0.5 rounded bg-[#E3F2EF] text-[#0F766E] font-semibold">
                                    Yes
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#64748B]">
                                    No
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Step 4: Dry-run results */}
                {dryRunResult && (
                  <div className="space-y-3 border border-[#CFE3DE] rounded-xl p-4 bg-[#F1F8F6]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#14211C] text-xs uppercase tracking-wider">
                        Step 2: Dry-Run Validation Report
                      </span>
                      {(dryRunResult.invalidRows.length > 0 || dryRunResult.duplicateRows.length > 0) && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleDownloadInvalidCsv}
                          className="h-7 px-2.5 text-[11px] bg-white border-[#CCD4CE] text-[#14211C] cursor-pointer"
                        >
                          <Download className="size-3 mr-1" />
                          Download Invalid &amp; Duplicate Report CSV (
                          {dryRunResult.invalidRows.length + dryRunResult.duplicateRows.length})
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div className="p-2.5 bg-white rounded-lg border border-[#E3E7E4]">
                        <div className="text-[#5B6B65]">Valid New Leads</div>
                        <div className="text-base font-bold text-[#0F766E]">
                          {dryRunResult.summary.validNewCount}
                        </div>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-[#E3E7E4]">
                        <div className="text-[#5B6B65]">Existing DB Duplicates</div>
                        <div className="text-base font-bold text-[#D97706]">
                          {dryRunResult.summary.duplicateInDbCount}
                        </div>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-[#E3E7E4]">
                        <div className="text-[#5B6B65]">In-File Duplicates</div>
                        <div className="text-base font-bold text-[#D97706]">
                          {dryRunResult.summary.duplicateInFileCount}
                        </div>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-[#E3E7E4]">
                        <div className="text-[#5B6B65]">Invalid Rows</div>
                        <div className="text-base font-bold text-[#B91C1C]">
                          {dryRunResult.summary.invalidCount}
                        </div>
                      </div>
                    </div>

                    {dryRunResult.invalidRows.length > 0 && (
                      <div className="bg-white border border-[#FECACA] rounded-lg p-2.5 max-h-32 overflow-y-auto">
                        <div className="text-[11px] font-bold text-[#B91C1C] mb-1">
                          Invalid Rows Sample ({dryRunResult.invalidRows.length})
                        </div>
                        {dryRunResult.invalidRows.slice(0, 10).map((errRow) => (
                          <div
                            key={`inv-${errRow.rowNumber}`}
                            className="text-[11px] text-[#334155] py-0.5 flex justify-between gap-2 border-t border-[#F8FAFC] first:border-t-0"
                          >
                            <span className="font-mono">
                              Line {errRow.rowNumber}: {errRow.name || "(blank)"} / {errRow.mobile || "(blank)"}
                            </span>
                            <span className="text-[#B91C1C]">{errRow.reason}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 sm:gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setImportModalOpen(false)}
                  className="text-xs text-[#5B6B65] cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDryRunImport}
                  disabled={rawRows.length === 0 || isDryRunning || isCommittingImport}
                  className="border-[#0F766E] text-[#0F766E] hover:bg-[#F1F8F6] font-semibold text-xs h-9 px-4 cursor-pointer"
                >
                  {isDryRunning ? "Validating..." : "Run Dry-Run Check"}
                </Button>
                <Button
                  type="button"
                  onClick={handleCommitImport}
                  disabled={
                    !dryRunResult ||
                    dryRunResult.summary.validNewCount === 0 ||
                    isCommittingImport ||
                    isDryRunning
                  }
                  className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-4 cursor-pointer disabled:opacity-50"
                >
                  {isCommittingImport
                    ? "Importing..."
                    : dryRunResult
                      ? `Commit Import (${dryRunResult.summary.validNewCount} Leads)`
                      : "Commit Import"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button
            type="button"
            onClick={() => handleOpenExportDialog("json")}
            disabled={!isAdmin || !overview || totalRecordsCount === 0}
            className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-3.5 flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Download className="size-3.5" />
            <span>Export JSON Snapshot</span>
          </Button>
        </div>
      </div>

      {/* Role / Error Notices */}
      {!isAdmin && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex items-center gap-3 text-xs text-[#92400E]">
          <Lock className="size-4 shrink-0 text-[#D97706]" />
          <span>
            Exports, CSV imports, and telecaller masking policy updates require the <strong>ADMIN</strong> role.
          </span>
        </div>
      )}

      {overviewError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-[#B91C1C]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>{overviewError}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={triggerReloadOverview}
            className="h-7 px-3 text-xs bg-white border-[#FECACA] text-[#B91C1C]"
          >
            Retry
          </Button>
        </div>
      )}

      {/* Privacy & Telecaller Phone Masking Control Bar */}
      <div className="bg-[#EEF7F5] border border-[#CFE3DE] rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-white border border-[#CFE3DE] shrink-0">
            <PhoneOff className="size-4 text-[#0F766E]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#14211C]">
                Mask Numbers for Telecallers
              </span>
              {overview ? (
                overview.telecallerPhoneMasking ? (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0F766E] border border-[#CFE3DE]">
                    Policy Active (Masked in Lead APIs)
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                    Policy Off (Full Numbers Shown)
                  </span>
                )
              ) : (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#5B6B65] border border-[#CCD4CE]">
                  {overviewLoading ? "Checking policy..." : "—"}
                </span>
              )}
            </div>
            <p className="text-xs text-[#5B6B65] mt-0.5">
              Enforced server-side for the Telecaller role across Lead APIs (/api/leads, /v1/leads, and workspace bootstrap). Also toggle optional phone masking inside exports.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-end shrink-0">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#14211C] bg-white px-2.5 py-1.5 rounded-lg border border-[#CCD4CE] cursor-pointer">
            <input
              type="checkbox"
              checked={maskExportPhones}
              onChange={(e) => setMaskExportPhones(e.target.checked)}
              className="accent-[#0F766E]"
            />
            Mask phones in JSON / Leads CSV exports
          </label>

          <Button
            type="button"
            variant="outline"
            disabled={!isAdmin || !overview || isUpdatingMasking}
            onClick={() => setMaskConfirmOpen(true)}
            className="text-xs font-semibold h-8 px-3 border-[#0F766E] text-[#0F766E] bg-white hover:bg-[#E3F2EF] cursor-pointer disabled:opacity-50"
          >
            {overview?.telecallerPhoneMasking
              ? "Turn Off Telecaller Masking"
              : "Turn On Telecaller Masking"}
          </Button>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Direct Entity Exports + Retention Policy */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-[#E3E7E4] rounded-xl p-5 shadow-xs space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#14211C]">Direct Data Exports</h2>
              <p className="text-xs text-[#5B6B65] mt-0.5">
                Streamed downloads directly from PostgreSQL. Requires password re-entry (limit: 3 exports/hour).
              </p>
            </div>

            <div className="space-y-3">
              {/* Full JSON */}
              <div className="p-3.5 rounded-lg border border-[#E3E7E4] bg-[#F8FAF9] flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-[#E3F2EF] text-[#0F766E]">
                    <FileJson className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#14211C] truncate">Full Workspace JSON</div>
                    <div className="text-[11px] text-[#5B6B65]">
                      {overview
                        ? `${formatCountLabel(overview.counts.leads, "lead", "leads")} · ${formatCountLabel(overview.counts.properties, "property", "properties")} · ${formatCountLabel(overview.counts.deals, "deal", "deals")}`
                        : "—"}
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!isAdmin || !overview || totalRecordsCount === 0}
                  onClick={() => handleOpenExportDialog("json")}
                  className="text-xs font-semibold h-7 px-2.5 border-[#CCD4CE] text-[#14211C] bg-white hover:bg-[#EEF1EF] cursor-pointer shrink-0 disabled:opacity-50"
                >
                  JSON
                </Button>
              </div>

              {/* Leads CSV */}
              <div className="p-3.5 rounded-lg border border-[#E3E7E4] bg-[#F8FAF9] flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-[#E3F2EF] text-[#0F766E]">
                    <FileSpreadsheet className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#14211C]">Leads Registry</div>
                    <div className="text-[11px] text-[#5B6B65]">
                      {formatCountLabel(overview?.counts.leads, "lead", "leads")}
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!isAdmin || !overview || overview.counts.leads === 0}
                  onClick={() => handleOpenExportDialog("leads_csv")}
                  className="text-xs font-semibold h-7 px-2.5 border-[#CCD4CE] text-[#14211C] bg-white hover:bg-[#EEF1EF] cursor-pointer shrink-0 disabled:opacity-50"
                >
                  CSV
                </Button>
              </div>

              {/* Properties CSV */}
              <div className="p-3.5 rounded-lg border border-[#E3E7E4] bg-[#F8FAF9] flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
                    <FileSpreadsheet className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#14211C]">Properties &amp; Projects</div>
                    <div className="text-[11px] text-[#5B6B65]">
                      {formatCountLabel(overview?.counts.properties, "property", "properties")}
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!isAdmin || !overview || overview.counts.properties === 0}
                  onClick={() => handleOpenExportDialog("properties_csv")}
                  className="text-xs font-semibold h-7 px-2.5 border-[#CCD4CE] text-[#14211C] bg-white hover:bg-[#EEF1EF] cursor-pointer shrink-0 disabled:opacity-50"
                >
                  CSV
                </Button>
              </div>

              {/* Deals CSV */}
              <div className="p-3.5 rounded-lg border border-[#E3E7E4] bg-[#F8FAF9] flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-[#FFFBEB] text-[#B45309]">
                    <FileSpreadsheet className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#14211C]">Deals &amp; Commissions</div>
                    <div className="text-[11px] text-[#5B6B65]">
                      {formatCountLabel(overview?.counts.deals, "deal", "deals")}
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!isAdmin || !overview || overview.counts.deals === 0}
                  onClick={() => handleOpenExportDialog("deals_csv")}
                  className="text-xs font-semibold h-7 px-2.5 border-[#CCD4CE] text-[#14211C] bg-white hover:bg-[#EEF1EF] cursor-pointer shrink-0 disabled:opacity-50"
                >
                  CSV
                </Button>
              </div>
            </div>

            <div className="pt-2 border-t border-[#EEF1EF] flex flex-wrap gap-3 text-[11px] text-[#5B6B65]">
              <span>Contacts: {overview ? overview.counts.contacts : "—"}</span>
              <span>Site Visits: {overview ? overview.counts.siteVisits : "—"}</span>
              <span>Documents: {overview ? overview.counts.documents : "—"}</span>
              <span>Audit Logs: {overview ? overview.counts.auditLogs : "—"}</span>
            </div>
          </div>

          {/* Retention Guidance Card */}
          <div className="bg-white border border-[#E3E7E4] rounded-xl p-5 shadow-xs space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-[#0F766E]" />
              <h3 className="text-xs font-bold text-[#14211C] uppercase tracking-wider">
                Data Retention Policy
              </h3>
            </div>
            <p className="text-xs text-[#5B6B65] leading-relaxed">
              Retention period is configurable; confirm requirements with your legal advisor.
            </p>
          </div>
        </div>

        {/* Right Column: Encrypted Scheduled & On-Demand Snapshots Status Card */}
        <div className="lg:col-span-8 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col">
          <div className="p-5 border-b border-[#E3E7E4] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-[#14211C]">Workspace Snapshots &amp; Retention</h2>
              <p className="text-xs text-[#5B6B65] mt-0.5">
                Daily AES-256-GCM encrypted exports with {overview?.retentionDays || 30}-day object retention + provider PostgreSQL backups.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                  overview?.automatedSnapshotsConfigured
                    ? "bg-[#E3F2EF] text-[#0F766E] border-[#CFE3DE]"
                    : "bg-[#F8FAF9] text-[#5B6B65] border-[#CCD4CE]"
                }`}
              >
                {overview?.automatedSnapshotsConfigured ? (
                  <CheckCircle2 className="size-3.5" />
                ) : (
                  <ServerOff className="size-3.5" />
                )}
                {overview?.automatedSnapshotsConfigured
                  ? overview?.cronConfigured
                    ? "Scheduled Daily + Encrypted Storage Ready"
                    : "Encrypted Storage Ready (CRON_SECRET unset)"
                  : "Encrypted snapshots: not configured"}
              </span>

              <Button
                type="button"
                size="sm"
                disabled={!isAdmin || !overview?.automatedSnapshotsConfigured || isCreatingSnapshot}
                onClick={handleRunEncryptedSnapshot}
                className="h-8 px-3 text-xs font-semibold bg-[#0F766E] hover:bg-[#0D655E] text-white cursor-pointer disabled:opacity-50"
              >
                {isCreatingSnapshot ? "Encrypting..." : "Run Encrypted Snapshot"}
              </Button>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {/* Last Backup Status Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-[#E3E7E4] bg-[#F8FAF9]">
                <div className="text-[10px] font-bold uppercase text-[#5B6B65]">Last Backup</div>
                <div className="font-bold text-[#14211C] mt-1">
                  {overview?.lastBackup
                    ? new Date(overview.lastBackup.createdAt).toLocaleString("en-IN")
                    : "None recorded"}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-[#E3E7E4] bg-[#F8FAF9]">
                <div className="text-[10px] font-bold uppercase text-[#5B6B65]">Last Status</div>
                <div className="font-bold text-[#0F766E] mt-1">
                  {overview?.lastBackup ? overview.lastBackup.status : "—"}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-[#E3E7E4] bg-[#F8FAF9]">
                <div className="text-[10px] font-bold uppercase text-[#5B6B65]">Object Retention</div>
                <div className="font-bold text-[#14211C] mt-1">
                  {overview?.retentionDays || 30} days
                </div>
              </div>
            </div>

            {overview?.missingBackupKeys && overview.missingBackupKeys.length > 0 && (
              <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
                <strong>Missing backup env keys:</strong>{" "}
                <span className="font-mono">{overview.missingBackupKeys.join(", ")}</span>. Automated daily cron is configured in <code>vercel.json</code> (<code>/api/cron/backup</code>) and activates once these keys are set.
              </div>
            )}

            {overview?.snapshots && overview.snapshots.length > 0 ? (
              <div className="overflow-x-auto border border-[#E3E7E4] rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#F8FAF9] text-[#5B6B65] border-b border-[#E3E7E4]">
                    <tr>
                      <th className="p-2.5 font-semibold">Timestamp</th>
                      <th className="p-2.5 font-semibold">Status</th>
                      <th className="p-2.5 font-semibold">Size</th>
                      <th className="p-2.5 font-semibold">SHA-256 Digest</th>
                      <th className="p-2.5 font-semibold">Expires</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1EF]">
                    {overview.snapshots.map((snap) => (
                      <tr key={snap.id}>
                        <td className="p-2.5 text-[#14211C]">
                          {new Date(snap.createdAt).toLocaleString("en-IN")}
                        </td>
                        <td className="p-2.5">
                          <span className="px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0F766E] font-semibold text-[11px]">
                            {snap.status} ({snap.algorithm})
                          </span>
                        </td>
                        <td className="p-2.5 font-mono text-[#5B6B65]">
                          {snap.sizeBytes ? `${(snap.sizeBytes / 1024).toFixed(1)} KB` : "—"}
                        </td>
                        <td className="p-2.5 font-mono text-[#5B6B65]">
                          {snap.sha256 ? `${snap.sha256.slice(0, 12)}…` : "—"}
                        </td>
                        <td className="p-2.5 text-[#5B6B65]">
                          {snap.expiresAt ? new Date(snap.expiresAt).toLocaleDateString("en-IN") : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 flex flex-col items-center justify-center text-center gap-3 border border-dashed border-[#CBD5E1] rounded-xl bg-[#FAFBF9]">
                <Database className="size-6 text-[#475569]" />
                <div className="max-w-lg space-y-1">
                  <h3 className="text-sm font-bold text-[#14211C]">No Application Snapshots Recorded Yet</h3>
                  <p className="text-xs text-[#5B6B65] leading-relaxed">
                    Database-level backups and Point-in-Time Recovery (PITR) should also be enabled in your hosting provider (<strong>{overview?.hostingProvider || "Supabase"}</strong>). See <code>docs/BACKUP_RESTORE.md</code> for restore steps.
                  </p>
                </div>
                {overview?.providerDashboardUrl && (
                  <a
                    href={overview.providerDashboardUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0F766E] text-white hover:bg-[#0D655E] transition-colors"
                  >
                    <span>Open {overview.hostingProvider} Backup Settings</span>
                    <ExternalLink className="size-3.5" />
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Audit Note Footer */}
          <div className="p-4 border-t border-[#E3E7E4] bg-[#FCFDFC] rounded-b-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#5B6B65]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-[#0F766E] shrink-0" />
              <span>
                Every export, import commit, and telecaller masking change writes a PostgreSQL AuditLog entry (metadata &amp; counts only).
              </span>
            </div>
            <span className="font-mono text-[11px]">Rate Limit: 3 exports / hour</span>
          </div>
        </div>
      </div>

      {/* Password Re-entry Modal for Exports */}
      <Dialog
        open={exportFormat !== null}
        onOpenChange={(open) => {
          if (!open) {
            setExportFormat(null)
            setExportPassword("")
            setExportError(null)
          }
        }}
      >
        <DialogContent className="max-w-md bg-white border border-[#CCD4CE] text-[#14211C] p-6 rounded-xl">
          <form onSubmit={handleRunStreamedExport} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-[#14211C] flex items-center gap-2">
                <KeyRound className="size-4 text-[#0F766E]" />
                {exportFormat ? exportFormatTitle[exportFormat] : "Confirm Export"}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Re-enter your account password to authorise this export. All exports are logged to the Audit Trail and limited to 3 exports per hour.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2 text-xs">
              <label htmlFor="export-reauth-password" className="font-semibold text-[#14211C] block">
                Account Password
              </label>
              <Input
                id="export-reauth-password"
                type="password"
                autoComplete="current-password"
                value={exportPassword}
                onChange={(e) => setExportPassword(e.target.value)}
                placeholder="Enter your login password"
                disabled={isExporting}
                required
              />
              {(exportFormat === "json" || exportFormat === "leads_csv") && (
                <div className="text-[11px] text-[#5B6B65]">
                  Phone numbers in export:{" "}
                  <strong>{maskExportPhones ? "Masked" : "Full unmasked digits"}</strong>
                </div>
              )}
              {exportError && (
                <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                  {exportError}
                </div>
              )}
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={isExporting}
                onClick={() => setExportFormat(null)}
                className="text-xs text-[#5B6B65] cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isExporting || !exportPassword.trim()}
                className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-4 cursor-pointer"
              >
                {isExporting ? "Streaming Export..." : "Verify & Download"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Telecaller Phone Masking Toggle */}
      <ConfirmActionDialog
        open={maskConfirmOpen}
        onOpenChange={setMaskConfirmOpen}
        title={
          overview?.telecallerPhoneMasking
            ? "Disable Telecaller Phone Masking?"
            : "Enable Telecaller Phone Masking?"
        }
        description={
          overview?.telecallerPhoneMasking
            ? "Telecallers in your workspace will begin receiving full, unmasked buyer phone numbers from Lead APIs (/api/leads, /v1/leads, bootstrap). This change is recorded in the Audit Trail."
            : "Buyer phone numbers will be masked for the Telecaller role in Lead API responses (/api/leads, /v1/leads, bootstrap). This change is recorded in the Audit Trail."
        }
        confirmLabel={
          overview?.telecallerPhoneMasking ? "Turn Off Masking" : "Turn On Masking"
        }
        destructive={Boolean(overview?.telecallerPhoneMasking)}
        loading={isUpdatingMasking}
        onConfirm={handleConfirmTelecallerMaskingToggle}
      />
    </div>
  )
}
