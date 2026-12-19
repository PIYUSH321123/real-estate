"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Info,
  Layers,
  PhoneCall,
  PhoneOff,
  Play,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserX,
  XCircle,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCrmStore } from "@/hooks/use-crm-store";
import { useActiveAgent } from "@/hooks/use-active-agent";
import { hasPermission } from "@/lib/auth/rbac";
import {
  ComplianceLog,
  ComplianceStats,
  GateDecision,
  ComplianceChannel,
  CompliancePurpose,
  NumberRouteItem,
} from "@/types/compliance";
import { toE164 } from "@/lib/utils/phone-normalize";
import { getIstDate, type GateEvaluationResult } from "@/lib/services/compliance-gate";
import { toast } from "sonner";
import { getBrandExportSlug } from "@/config/site-config";
import { ConfirmActionDialog } from "@/components/ui/confirm-dialog";

type EnforcementLevel = "enforced" | "partial" | "not_enforced";

interface GatekeeperRuleSpec {
  id: string;
  title: string;
  spec: string;
  statusLabel: string;
  level: EnforcementLevel;
  description: string;
}

/**
 * Audit-verified enforcement status map for Gatekeeper policy rules.
 * Update a rule's statusLabel/level here once the underlying code gap is resolved.
 */
const ENFORCEMENT_STATUS: Record<string, GatekeeperRuleSpec> = {
  callingWindow: {
    id: "callingWindow",
    title: "Calling Window",
    spec: "09:00 – 21:00 IST",
    statusLabel: "Enforced (server side)",
    level: "enforced",
    description:
      "Enforced server-side across click-to-call, AI voice, and /v1/ai-calls. Calls outside hours return Deferred (manual retry required).",
  },
  consentAndOptOut: {
    id: "consentAndOptOut",
    title: "Consent v3 & Tenant Opt-Out",
    spec: "Affirmative Consent + Opt-Out",
    statusLabel: "Enforced",
    level: "enforced",
    description:
      "Requires an active matching consent record and blocks numbers present in the workspace OptOut table.",
  },
  internalDnd: {
    id: "internalDnd",
    title: "Internal DND Table",
    spec: "Local DndEntry lookup",
    statusLabel: "Enforced only where dndResult is evaluated",
    level: "partial",
    description:
      "Evaluated on /api/telephony/call and /api/telephony/whatsapp via checkDndStatus(), but skipped in POST /v1/ai-calls.",
  },
  frequencyCapsAndCoolOff: {
    id: "frequencyCapsAndCoolOff",
    title: "Frequency Caps & Cool-Off",
    spec: "2/day · 6/wk · 4h cool-off",
    statusLabel: "Not enforced on /v1/ai-calls",
    level: "not_enforced",
    description:
      "Implemented inside ComplianceGateService, but POST /v1/ai-calls passes empty call-history arrays and skips frequency limits.",
  },
  externalNdncScrub: {
    id: "externalNdncScrub",
    title: "External NDNC Scrub",
    spec: "externalDndProvider = null",
    statusLabel: "Not enforced (no provider)",
    level: "not_enforced",
    description:
      "No external TRAI NDNC registry provider is registered; external national DND scrubbing is inactive.",
  },
};

const AUDIT_PAGE_SIZE = 15;

function FormulaInfoTooltip({ formula, counts }: { formula: string; counts: string }) {
  return (
    <span className="relative group inline-flex items-center" title={`${formula} (${counts})`}>
      <button
        type="button"
        aria-label={formula}
        className="text-muted-foreground hover:text-foreground focus:outline-none cursor-help"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      <span className="pointer-events-none absolute right-0 top-5 z-30 hidden w-56 rounded-lg border bg-popover p-2 text-[11px] text-popover-foreground shadow-md group-hover:block group-focus-within:block">
        <span className="block font-semibold text-foreground">Formula</span>
        <span className="block text-muted-foreground mt-0.5">{formula}</span>
        <span className="block font-mono text-[10px] text-foreground mt-1">{counts}</span>
      </span>
    </span>
  );
}

export default function ComplianceCenterPage() {
  const activeAgent = useActiveAgent();
  const canExportAudit = Boolean(
    activeAgent.userRole && hasPermission(activeAgent.userRole, "data_backup:export")
  );

  const {
    complianceLogs: storeLogs,
    numberRoutes: storeRoutes,
    complianceStats: storeStats,
    store,
  } = useCrmStore();

  // Server-fetched compliance stats & routes
  const [serverStats, setServerStats] = React.useState<ComplianceStats | null>(null);
  const [serverRoutes, setServerRoutes] = React.useState<NumberRouteItem[] | null>(null);
  const [statsLoading, setStatsLoading] = React.useState(true);

  const refreshStats = React.useCallback(async () => {
    try {
      const res = await fetch("/v1/compliance/stats", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.stats) {
        setServerStats(data.stats);
        if (Array.isArray(data.routes)) {
          setServerRoutes(data.routes);
        }
      }
    } catch {
      // Fallback to store stats if request fails
    } finally {
      setStatsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const controller = new AbortController();
    fetch("/v1/compliance/stats", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.stats) {
          setServerStats(data.stats);
          if (Array.isArray(data.routes)) {
            setServerRoutes(data.routes);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        setStatsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const effectiveStats = serverStats ?? storeStats;
  const effectiveRoutes = serverRoutes ?? storeRoutes;
  const activeRoutesCount = effectiveRoutes.filter(
    (r) => r.status === "Active" || r.status === "Configured"
  ).length;
  const totalEvaluations = effectiveStats.totalEvaluations ?? storeLogs.length;
  const totalLeads = effectiveStats.totalLeads ?? 0;
  const totalCalls = effectiveStats.totalCalls ?? 0;
  const hasHealthSignal = totalEvaluations > 0 || totalCalls > 0;

  // Audit Trail filters & server pagination
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterDecision, setFilterDecision] = React.useState<"ALL" | GateDecision>("ALL");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [auditLogs, setAuditLogs] = React.useState<ComplianceLog[]>(storeLogs);
  const [auditTotal, setAuditTotal] = React.useState(storeLogs.length);
  const [auditTotalPages, setAuditTotalPages] = React.useState(1);
  const [auditLoading, setAuditLoading] = React.useState(true);
  const [auditError, setAuditError] = React.useState<string | null>(null);

  const [selectedLog, setSelectedLog] = React.useState<ComplianceLog | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      decision: filterDecision,
      page: String(page),
      limit: String(AUDIT_PAGE_SIZE),
    });
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);

    fetch(`/v1/compliance/audit?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Failed to load compliance audit trail.");
        }
        if (Array.isArray(data.logs)) {
          setAuditLogs(data.logs);
          setAuditTotal(typeof data.total === "number" ? data.total : data.logs.length);
          setAuditTotalPages(typeof data.totalPages === "number" ? data.totalPages : 1);
          setAuditError(null);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setAuditError(
          err instanceof Error ? err.message : "Could not load compliance audit logs."
        );
      })
      .finally(() => {
        setAuditLoading(false);
      });
    return () => controller.abort();
  }, [filterDecision, searchQuery, dateFrom, dateTo, page]);

  // Live IST Clock
  const [istNow, setIstNow] = React.useState(getIstDate());
  React.useEffect(() => {
    const timer = setInterval(() => setIstNow(getIstDate()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Simulator State
  const [simDialogOpen, setSimDialogOpen] = React.useState(false);
  const [simPhone, setSimPhone] = React.useState("");
  const [simName, setSimName] = React.useState("");
  const [simChannel, setSimChannel] = React.useState<ComplianceChannel>("call");
  const [simPurpose, setSimPurpose] = React.useState<CompliancePurpose>("service");
  const [simHour, setSimHour] = React.useState<number>(istNow.hours);
  const [simResult, setSimResult] = React.useState<GateEvaluationResult | null>(null);

  // Manual Opt-Out Modal State + Validation + Confirm
  const [optOutDialogOpen, setOptOutDialogOpen] = React.useState(false);
  const [optOutConfirmOpen, setOptOutConfirmOpen] = React.useState(false);
  const [optOutPhone, setOptOutPhone] = React.useState("");
  const [optOutReason, setOptOutReason] = React.useState("Customer requested opt-out");
  const [optOutChannel, setOptOutChannel] = React.useState<"all" | ComplianceChannel>("all");
  const [optOutError, setOptOutError] = React.useState<string | null>(null);
  const [isSavingOptOut, setIsSavingOptOut] = React.useState(false);

  // Export Audit Confirm State
  const [exportConfirmOpen, setExportConfirmOpen] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);

  const normalizedOptOutPhone = toE164(optOutPhone);
  const isOptOutPhoneValid = /^\+[1-9]\d{9,14}$/.test(normalizedOptOutPhone);

  // Handle Simulation
  const handleRunSimulation = () => {
    const cleanE164 = toE164(simPhone);
    if (!/^\+[1-9]\d{9,14}$/.test(cleanE164)) {
      toast.error("Enter a valid 10-digit mobile or E.164 phone number to simulate.");
      return;
    }
    const evalResult = store.evaluateCompliance({
      contactId: `sim-${Date.now()}`,
      contactName: simName.trim() || "Simulation Prospect",
      phone: cleanE164,
      channel: simChannel,
      purpose: simPurpose,
      triggeredBy: "Compliance Simulator",
      overrideIstHour: simHour,
    });

    setSimResult(evalResult);
    if (evalResult.decision === "Allowed") {
      toast.success(`Gate ALLOWED via ${evalResult.numberSeries}`);
    } else if (evalResult.decision === "Deferred") {
      toast.warning("Gate DEFERRED: Outside 09:00–21:00 IST window.");
    } else {
      toast.error(`Gate BLOCKED: ${evalResult.reason}`);
    }
  };

  // Validate & open confirm dialog for Opt-Out
  const handleRequestOptOutConfirm = () => {
    if (!isOptOutPhoneValid) {
      setOptOutError("Enter a valid 10-digit Indian mobile or E.164 phone number.");
      return;
    }
    setOptOutError(null);
    setOptOutConfirmOpen(true);
  };

  // Execute Manual Opt-Out (POST /v1/opt-outs writes OptOut + AuditLog inside DB transaction)
  const handleExecuteOptOut = async () => {
    if (!isOptOutPhoneValid) return;
    setIsSavingOptOut(true);
    try {
      const saved = await store.recordOptOut({
        phone_e164: normalizedOptOutPhone,
        channel: optOutChannel,
        scope: "tenant",
        reason: optOutReason.trim() || "Customer requested opt-out",
      });
      if (!saved) return;
      toast.success(`Opt-out recorded for ${normalizedOptOutPhone} and written to AuditLog.`);
      setOptOutConfirmOpen(false);
      setOptOutDialogOpen(false);
      setOptOutPhone("");
      setOptOutError(null);
      await refreshStats();
    } finally {
      setIsSavingOptOut(false);
    }
  };

  // Export logs to JSON (Admin permission + rate limit + AuditLog entry)
  const handleExportLogs = async () => {
    if (auditTotal === 0 || !canExportAudit) return;
    setIsExporting(true);
    try {
      const params = new URLSearchParams({
        decision: filterDecision,
        page: "1",
        limit: "100",
      });
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (dateFrom) params.set("from", dateFrom);
      if (dateTo) params.set("to", dateTo);

      const exportFetchRes = await fetch(`/v1/compliance/audit?${params.toString()}`, {
        cache: "no-store",
      });
      const exportData = await exportFetchRes.json().catch(() => ({}));
      const logsToExport: ComplianceLog[] = Array.isArray(exportData.logs)
        ? exportData.logs
        : auditLogs;

      const auditRes = await fetch("/api/audit/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exportType: "compliance_audit_json",
          recordCount: logsToExport.length,
          summary: `Exported ${logsToExport.length} compliance audit records (filter=${filterDecision})`,
        }),
      });
      const auditBody = await auditRes.json().catch(() => ({}));
      if (!auditRes.ok) {
        toast.error(auditBody.error || "Export not permitted or rate-limited.");
        return;
      }

      const blob = new Blob([JSON.stringify(logsToExport, null, 2)], {
        type: "application/json;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", url);
      downloadAnchor.setAttribute(
        "download",
        `${getBrandExportSlug()}-compliance-audit-${Date.now()}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      URL.revokeObjectURL(url);
      setExportConfirmOpen(false);
      toast.success("Compliance Audit Log Exported");
    } catch {
      toast.error("Failed to export compliance audit log.");
    } finally {
      setIsExporting(false);
    }
  };

  const withinActiveWindow = istNow.hours >= 9 && istNow.hours < 21;

  // Number Health badge state: only Good/Warning when BOTH configured numbers AND health telemetry exist
  const numberHealthDisplay =
    activeRoutesCount === 0
      ? "No numbers"
      : !hasHealthSignal
      ? "No telemetry"
      : `Number health: ${effectiveStats.numberHealth}`;

  const numberHealthTone =
    activeRoutesCount === 0 || !hasHealthSignal
      ? "bg-muted text-muted-foreground border"
      : effectiveStats.numberHealth === "Good"
      ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20"
      : "bg-amber-500/10 text-amber-700 border border-amber-500/20";

  const simulatorCheckRows = simResult
    ? [
        { key: "optOut", label: "Opt-Out List", passed: simResult.checks.optOut.passed, details: simResult.checks.optOut.details },
        { key: "dnd", label: "Internal DND Check", passed: simResult.checks.dnd.passed, details: simResult.checks.dnd.details },
        { key: "consent", label: "Consent v3", passed: simResult.checks.consent.passed, details: simResult.checks.consent.details },
        { key: "timeWindow", label: "Calling Window (09:00–21:00 IST)", passed: simResult.checks.timeWindow.passed, details: simResult.checks.timeWindow.details },
        { key: "frequencyCap", label: "Frequency Caps & 4h Cool-Off", passed: simResult.checks.frequencyCap.passed, details: simResult.checks.frequencyCap.details },
        { key: "spamRisk", label: "CallLog Spam-Risk Threshold", passed: simResult.checks.spamRisk.passed, details: simResult.checks.spamRisk.details },
      ]
    : [];

  return (
    <div className="space-y-6 pb-16">
      {/* Top Banner / Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  Compliance Center
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${numberHealthTone}`}
                >
                  {numberHealthDisplay}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                TRAI TCCCPR &amp; Digital Personal Data Protection (DPDP) Controls
              </p>
            </div>
          </div>
        </div>

        {/* Live IST indicator and Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground">
            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
            <span>IST: {istNow.timeString}</span>
            <span
              className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                withinActiveWindow
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              }`}
            >
              {withinActiveWindow ? "Window Open (09:00–21:00)" : "Window Closed"}
            </span>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setOptOutError(null);
              setOptOutDialogOpen(true);
            }}
            className="h-9 gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
          >
            <UserX className="h-4 w-4" />
            <span>Opt-Out Contact</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSimHour(istNow.hours);
              setSimDialogOpen(true);
            }}
            className="h-9 gap-1.5"
          >
            <Play className="h-3.5 w-3.5 text-primary" />
            <span>Gate Simulator</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            disabled={!canExportAudit || auditTotal === 0 || isExporting}
            title={
              !canExportAudit
                ? "Admin role required to export audit logs"
                : auditTotal === 0
                ? "No compliance audit logs to export"
                : "Export Compliance Audit Log (JSON)"
            }
            onClick={() => setExportConfirmOpen(true)}
            className="h-9 gap-1.5 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Audit Log</span>
          </Button>
        </div>
      </div>

      {/* 5 KPI Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium flex items-center gap-1.5">
              Leads with call consent
              <FormulaInfoTooltip
                formula="(Leads matching active call Consent minus call OptOut / Total active Leads) × 100"
                counts={`${effectiveStats.leadsWithCallConsentCount ?? 0} / ${totalLeads} leads`}
              />
            </span>
            <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {statsLoading && !serverStats
              ? "—"
              : totalLeads === 0
              ? "—"
              : `${effectiveStats.leadsWithCallConsentPct}%`}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
            <BadgeCheck className="h-3 w-3 text-emerald-600 shrink-0" />
            <span>
              {totalLeads === 0
                ? "No leads in workspace"
                : `${effectiveStats.leadsWithCallConsentCount ?? 0} of ${totalLeads} leads`}
            </span>
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium flex items-center gap-1.5">
              Calls blocked by gate
              <FormulaInfoTooltip
                formula="COUNT(ComplianceLog where decision = 'Blocked')"
                counts={`${effectiveStats.callsBlockedMtd} blocked / ${totalEvaluations} evaluations`}
              />
            </span>
            <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-rose-600">
            {totalEvaluations === 0 ? "—" : effectiveStats.callsBlockedMtd}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {totalEvaluations === 0 ? "No gate evaluations yet" : `${totalEvaluations} total evaluations`}
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium flex items-center gap-1.5">
              Opt-outs
              <FormulaInfoTooltip
                formula="COUNT(OptOut records scoped to workspace)"
                counts={`${effectiveStats.optOutsMtd} opt-out record(s)`}
              />
            </span>
            <PhoneOff className="h-4 w-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {effectiveStats.optOutsMtd === 0 && totalEvaluations === 0 ? "—" : effectiveStats.optOutsMtd}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {effectiveStats.optOutsMtd === 0 ? "No opt-outs recorded" : "Workspace opt-out registry"}
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium flex items-center gap-1.5">
              AI answer rate
              <FormulaInfoTooltip
                formula="(CallLog rows with status = 'Answered' / Total CallLog rows) × 100"
                counts={`${effectiveStats.answeredCalls ?? 0} / ${totalCalls} calls`}
              />
            </span>
            <PhoneCall className="h-4 w-4 text-blue-600 shrink-0" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {totalCalls === 0 ? "—" : `${effectiveStats.aiAnswerRatePct}%`}
          </div>
          <p className="text-[11px] text-muted-foreground font-medium mt-1">
            {totalCalls === 0
              ? "No calls logged yet"
              : `Target ≥ 20% · ${effectiveStats.aiAnswerRatePct >= 20 ? "Meets target" : "Below target"}`}
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium flex items-center gap-1.5">
              Block rate
              <FormulaInfoTooltip
                formula="(Blocked ComplianceLog rows / Total ComplianceLog rows) × 100"
                counts={`${effectiveStats.callsBlockedMtd} / ${totalEvaluations} evaluations`}
              />
            </span>
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {totalEvaluations === 0 ? "—" : `${effectiveStats.blockRatePct}%`}
          </div>
          <p className="text-[11px] text-muted-foreground font-medium mt-1">
            {totalEvaluations === 0
              ? "No evaluations logged yet"
              : `Target ≤ 10% · ${effectiveStats.blockRatePct <= 10 ? "Within limit" : "Above limit"}`}
          </p>
        </Card>
      </div>

      {/* Middle Row: Numbers & Routes + Gatekeeper Policy Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Numbers & Routes Card */}
        <Card className="lg:col-span-7 p-5 shadow-sm border space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold text-foreground">
                Numbers and Routes
              </h2>
            </div>
            <span className="text-xs text-muted-foreground">
              {effectiveRoutes.length > 0
                ? `${effectiveRoutes.length} configured route${effectiveRoutes.length === 1 ? "" : "s"}`
                : "Telephony & DB routes"}
            </span>
          </div>

          {effectiveRoutes.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed bg-muted/10 text-center space-y-2.5">
              <p className="text-sm font-semibold text-foreground">No numbers configured</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                No Twilio voice/WhatsApp sender numbers or tenant number routes are configured for this workspace yet.
              </p>
              <div>
                <Link
                  href="/settings"
                  className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>Go to Settings</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b font-medium">
                  <tr>
                    <th className="py-2.5 px-3">Number</th>
                    <th className="py-2.5 px-3">Purpose</th>
                    <th className="py-2.5 px-3">Series / Source</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {effectiveRoutes.map((route) => (
                    <tr key={route.id} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3 px-3 font-mono font-semibold text-foreground whitespace-nowrap">
                        {route.displayNumber || route.number}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-foreground">{route.use}</div>
                        {route.description && (
                          <div className="text-[11px] text-muted-foreground">{route.description}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                        <span className="font-medium text-foreground">{route.series}</span>
                        {route.source && (
                          <span className="block text-[10px]">{route.source}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${
                            route.status === "Active" || route.status === "Configured"
                              ? "text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-900/50 dark:text-emerald-300"
                              : "text-muted-foreground bg-muted border-border"
                          }`}
                        >
                          {route.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Gate Policy Rules Card (Data-driven from ENFORCEMENT_STATUS) */}
        <Card className="lg:col-span-5 p-5 shadow-sm border space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-600" />
              <h2 className="text-base font-semibold text-foreground">
                Gatekeeper Policy Rules
              </h2>
            </div>
            <span className="text-[11px] text-muted-foreground">Audit Status</span>
          </div>

          <div className="space-y-2.5 text-xs">
            {Object.values(ENFORCEMENT_STATUS).map((rule) => (
              <div key={rule.id} className="p-2.5 rounded-lg border bg-muted/20 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-foreground">{rule.title}</span>
                    <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                      {rule.spec}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      rule.level === "enforced"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : rule.level === "partial"
                        ? "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    }`}
                  >
                    {rule.statusLabel}
                  </span>
                </div>
                <p className="text-muted-foreground text-[11px]">{rule.description}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Audit Log Table Header, Filters & Pagination */}
      <Card className="p-5 shadow-sm border space-y-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Compliance Audit Trail
              </h2>
              <p className="text-xs text-muted-foreground">
                Server-stored gatekeeper evaluations scoped to your workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Decision Filter Tabs */}
              <div className="inline-flex items-center rounded-lg border bg-muted/40 p-1 text-xs">
                {(["ALL", "Allowed", "Blocked", "Deferred"] as const).map((dec) => (
                  <button
                    key={dec}
                    type="button"
                    onClick={() => {
                      setFilterDecision(dec);
                      setPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                      filterDecision === dec
                        ? "bg-background text-foreground shadow-sm font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {dec === "ALL" ? "All Decisions" : dec}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Search + Date Range Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search phone, reason, rule..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <label htmlFor="auditFrom" className="text-muted-foreground">
                From
              </label>
              <Input
                id="auditFrom"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="h-8 w-36 text-xs"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <label htmlFor="auditTo" className="text-muted-foreground">
                To
              </label>
              <Input
                id="auditTo"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="h-8 w-36 text-xs"
              />
            </div>

            {(filterDecision !== "ALL" || searchQuery || dateFrom || dateTo) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterDecision("ALL");
                  setSearchQuery("");
                  setDateFrom("");
                  setDateTo("");
                  setPage(1);
                }}
                className="h-8 text-xs text-muted-foreground"
              >
                Reset filters
              </Button>
            )}
          </div>
        </div>

        {auditError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {auditError}
          </div>
        )}

        {/* Audit Log Table */}
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 text-muted-foreground border-b font-medium">
              <tr>
                <th className="py-2.5 px-3">Time (IST)</th>
                <th className="py-2.5 px-3">Contact</th>
                <th className="py-2.5 px-3">Subject / Type</th>
                <th className="py-2.5 px-3">Decision</th>
                <th className="py-2.5 px-3">Triggered Rule / Reason</th>
                <th className="py-2.5 px-3">Number Series</th>
                <th className="py-2.5 px-3">Triggered By</th>
                <th className="py-2.5 px-3 text-right">Inspection</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {auditLoading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    Loading compliance audit records...
                  </td>
                </tr>
              ) : auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-foreground">
                    <div className="font-medium text-foreground">No compliance audit records found</div>
                    <div className="text-[11px] mt-1">
                      {filterDecision !== "ALL" || searchQuery || dateFrom || dateTo
                        ? "Try clearing your filters or changing the date range."
                        : "Gatekeeper evaluations from outbound calls, WhatsApp messages, and AI calls will appear here."}
                    </div>
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => {
                  const istFormatted = new Date(log.createdAt).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true,
                    timeZone: "Asia/Kolkata",
                  });
                  const istDateFormatted = new Date(log.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    timeZone: "Asia/Kolkata",
                  });

                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-muted/30 transition-colors group cursor-pointer"
                      onClick={() => setSelectedLog(log)}
                    >
                      <td className="py-3 px-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                        {istDateFormatted}, {istFormatted}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-foreground">{log.contactName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {log.contactPhone}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-medium text-foreground">{log.type}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded text-[11px] ${
                            log.decision === "Allowed"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                              : log.decision === "Deferred"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
                              : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-800"
                          }`}
                        >
                          {log.decision === "Allowed" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : log.decision === "Deferred" ? (
                            <Clock className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {log.decision}
                        </span>
                      </td>
                      <td className="py-3 px-3 max-w-[280px] truncate text-muted-foreground" title={log.reason}>
                        {log.reason}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">
                        {log.numberSeries}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                        {log.triggeredBy}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-primary text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLog(log);
                          }}
                        >
                          Details
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
          <div>
            {auditTotal === 0
              ? "0 records"
              : `Showing ${(page - 1) * AUDIT_PAGE_SIZE + 1}–${Math.min(page * AUDIT_PAGE_SIZE, auditTotal)} of ${auditTotal} records`}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1 || auditLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs gap-1"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </Button>
            <span className="font-mono text-[11px] text-foreground">
              Page {page} of {auditTotalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= auditTotalPages || auditLoading}
              onClick={() => setPage((p) => Math.min(auditTotalPages, p + 1))}
              className="h-7 px-2 text-xs gap-1"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Simulator Modal */}
      <Dialog open={simDialogOpen} onOpenChange={setSimDialogOpen}>
        <DialogContent className="sm:max-w-[580px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-5 w-5 text-primary" />
              <span>Compliance Gate Simulator</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Evaluates ComplianceGateService locally against cached workspace consents, opt-outs, and simulated IST hour. No outbound call is placed and no external NDNC provider is called.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="font-semibold text-foreground">Client Name</label>
                <Input
                  value={simName}
                  onChange={(e) => setSimName(e.target.value)}
                  placeholder="Client name"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-semibold text-foreground">Phone Number</label>
                <Input
                  value={simPhone}
                  onChange={(e) => setSimPhone(e.target.value)}
                  placeholder="+919890145210"
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="font-semibold text-foreground">Channel</label>
                <Select
                  value={simChannel}
                  onValueChange={(val: ComplianceChannel) => setSimChannel(val)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="call">AI Call</SelectItem>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                    <SelectItem value="sms">SMS</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-foreground">Purpose</label>
                <Select
                  value={simPurpose}
                  onValueChange={(val: CompliancePurpose) => setSimPurpose(val)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="service">Service (Transactional)</SelectItem>
                    <SelectItem value="promotional">Promotional (Marketing)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-foreground">Simulated IST Hour</label>
                <Select
                  value={String(simHour)}
                  onValueChange={(val) => setSimHour(Number(val))}
                >
                  <SelectTrigger className="h-8 text-xs font-mono">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 24 }).map((_, h) => (
                      <SelectItem key={h} value={String(h)}>
                        {String(h).padStart(2, "0")}:00 IST {h >= 9 && h < 21 ? "(Open)" : "(Closed)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Simulation Result Card showing all 6 evaluated checks and deciding reason */}
            {simResult && (
              <div
                className={`p-3.5 rounded-xl border mt-3 space-y-3 ${
                  simResult.decision === "Allowed"
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-200"
                    : simResult.decision === "Deferred"
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-200"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-950 dark:text-rose-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm flex items-center gap-1.5">
                    {simResult.decision === "Allowed" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : simResult.decision === "Deferred" ? (
                      <Clock className="h-4 w-4 text-amber-600" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-600" />
                    )}
                    Decision: {simResult.decision}
                  </span>
                  <span className="font-mono text-xs font-semibold">
                    Series: {simResult.numberSeries}
                  </span>
                </div>

                <div className="rounded-lg bg-background/70 px-2.5 py-2 border text-[11px]">
                  <span className="font-semibold text-foreground">Why {simResult.decision}: </span>
                  <span>{simResult.reason}</span>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                    Rules Evaluated (6 Checks)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    {simulatorCheckRows.map((chk) => (
                      <div
                        key={chk.key}
                        className="rounded-md bg-background/60 border px-2 py-1.5 flex items-start gap-1.5"
                      >
                        <span className="shrink-0 mt-0.5">{chk.passed ? "✅" : "❌"}</span>
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground">{chk.label}</div>
                          <div className="text-[10px] text-muted-foreground break-words">
                            {chk.details}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setSimDialogOpen(false)}>
              Close
            </Button>
            <Button size="sm" onClick={handleRunSimulation} className="gap-1.5">
              <Play className="h-3.5 w-3.5" />
              <span>Evaluate Gate</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Opt-Out Modal */}
      <Dialog open={optOutDialogOpen} onOpenChange={setOptOutDialogOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base text-rose-600">
              <UserX className="h-5 w-5" />
              <span>Record Client Opt-Out</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Writes an OptOut record and an AuditLog entry for this workspace, blocking matching channel outreach.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-foreground">Mobile Number</label>
              <Input
                placeholder="e.g. 9890145210 or +919890145210"
                value={optOutPhone}
                onChange={(e) => {
                  setOptOutPhone(e.target.value);
                  if (optOutError) setOptOutError(null);
                }}
                className="h-8 text-xs font-mono"
              />
              {optOutError && <p className="text-[11px] text-rose-600">{optOutError}</p>}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-foreground">Channel Scope</label>
              <Select
                value={optOutChannel}
                onValueChange={(val: "all" | ComplianceChannel) => setOptOutChannel(val)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Channels (Calls, WhatsApp, SMS)</SelectItem>
                  <SelectItem value="call">Calls Only</SelectItem>
                  <SelectItem value="whatsapp">WhatsApp Only</SelectItem>
                  <SelectItem value="sms">SMS Only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-foreground">Reason</label>
              <Input
                placeholder="e.g. Customer requested 'Do not call' via WhatsApp"
                value={optOutReason}
                onChange={(e) => setOptOutReason(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setOptOutDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={!optOutPhone.trim() || isSavingOptOut}
              onClick={handleRequestOptOutConfirm}
              className="gap-1.5"
            >
              <UserX className="h-3.5 w-3.5" />
              <span>Record Opt-Out</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Log Detail Inspector Modal */}
      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => !open && setSelectedLog(null)}>
        {selectedLog && (
          <DialogContent className="sm:max-w-[550px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <Info className="h-5 w-5 text-primary" />
                <span>Compliance Audit Check Inspection</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                Log ID: <span className="font-mono">{selectedLog.id}</span> · Recorded at{" "}
                {new Date(selectedLog.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs">
              <div className="grid grid-cols-2 gap-2 p-3 rounded-lg border bg-muted/20">
                <div>
                  <span className="text-muted-foreground">Contact:</span>{" "}
                  <span className="font-medium text-foreground">{selectedLog.contactName}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Phone:</span>{" "}
                  <span className="font-mono font-medium text-foreground">{selectedLog.contactPhone}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Decision:</span>{" "}
                  <span
                    className={`font-semibold ${
                      selectedLog.decision === "Allowed"
                        ? "text-emerald-600"
                        : selectedLog.decision === "Deferred"
                        ? "text-amber-600"
                        : "text-rose-600"
                    }`}
                  >
                    {selectedLog.decision}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Series:</span>{" "}
                  <span className="font-mono text-foreground">{selectedLog.numberSeries}</span>
                </div>
              </div>

              {selectedLog.checks ? (
                <div className="space-y-1.5">
                  <h4 className="font-semibold text-foreground text-xs">Individual Check Breakdown:</h4>
                  <div className="space-y-2 border rounded-lg p-3 bg-card">
                    <div className="flex items-start gap-2">
                      <span className="text-sm">{selectedLog.checks.consent.passed ? "✅" : "❌"}</span>
                      <div>
                        <div className="font-semibold text-foreground">Consent Check</div>
                        <div className="text-muted-foreground text-[11px]">{selectedLog.checks.consent.details}</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <span className="text-sm">{selectedLog.checks.optOut.passed ? "✅" : "❌"}</span>
                      <div>
                        <div className="font-semibold text-foreground">Opt-Out &amp; Do Not Call List</div>
                        <div className="text-muted-foreground text-[11px]">{selectedLog.checks.optOut.details}</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <span className="text-sm">{selectedLog.checks.timeWindow.passed ? "✅" : "❌"}</span>
                      <div>
                        <div className="font-semibold text-foreground">Calling Window (09:00 – 21:00 IST)</div>
                        <div className="text-muted-foreground text-[11px]">{selectedLog.checks.timeWindow.details}</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <span className="text-sm">{selectedLog.checks.frequencyCap.passed ? "✅" : "❌"}</span>
                      <div>
                        <div className="font-semibold text-foreground">Frequency Caps &amp; 4h Cool-Off</div>
                        <div className="text-muted-foreground text-[11px]">{selectedLog.checks.frequencyCap.details}</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <span className="text-sm">{selectedLog.checks.dnd.passed ? "✅" : "❌"}</span>
                      <div>
                        <div className="font-semibold text-foreground">DND Check</div>
                        <div className="text-muted-foreground text-[11px]">{selectedLog.checks.dnd.details}</div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border p-3 bg-card space-y-1">
                  <div className="font-semibold text-foreground">Recorded Evaluation Reason</div>
                  <div className="text-muted-foreground text-[11px]">{selectedLog.reason}</div>
                  <div className="text-[11px] text-muted-foreground pt-1">
                    Rule Triggered: <span className="font-mono text-foreground">{selectedLog.triggeredBy}</span>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button size="sm" onClick={() => setSelectedLog(null)}>
                Dismiss
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      <ConfirmActionDialog
        open={optOutConfirmOpen}
        onOpenChange={setOptOutConfirmOpen}
        title="Confirm Contact Opt-Out?"
        description={`Record opt-out for ${normalizedOptOutPhone} (channel: ${optOutChannel})? This creates an OptOut row and AuditLog entry in PostgreSQL.`}
        confirmLabel="Confirm Opt-Out"
        destructive
        busy={isSavingOptOut}
        onConfirm={handleExecuteOptOut}
      />

      <ConfirmActionDialog
        open={exportConfirmOpen}
        onOpenChange={setExportConfirmOpen}
        title="Export Compliance Audit Log?"
        description={`This requires Admin permission, applies rate limiting, logs an AuditLog event, and downloads up to 100 filtered records (total matching: ${auditTotal}) as JSON.`}
        confirmLabel="Export JSON"
        busy={isExporting}
        onConfirm={handleExportLogs}
      />
    </div>
  );
}
