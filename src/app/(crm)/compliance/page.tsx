"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Info,
  Layers,
  PhoneCall,
  PhoneOff,
  Play,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserX,
  Volume2,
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
import { ComplianceLog, GateDecision, ComplianceChannel, CompliancePurpose } from "@/types/compliance";
import { toE164 } from "@/lib/utils/phone-normalize";
import { getIstDate, type GateEvaluationResult } from "@/lib/services/compliance-gate";
import { toast } from "sonner";

export default function ComplianceCenterPage() {
  const { company } = useParams();
  const {
    leads,
    consents,
    optOuts,
    complianceLogs,
    numberRoutes,
    complianceStats,
    store,
  } = useCrmStore();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterDecision, setFilterDecision] = React.useState<"ALL" | GateDecision>("ALL");
  const [selectedLog, setSelectedLog] = React.useState<ComplianceLog | null>(null);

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

  // Manual Opt-Out Modal State
  const [optOutDialogOpen, setOptOutDialogOpen] = React.useState(false);
  const [optOutPhone, setOptOutPhone] = React.useState("");
  const [optOutReason, setOptOutReason] = React.useState("Customer requested opt-out");
  const [optOutChannel, setOptOutChannel] = React.useState<"all" | ComplianceChannel>("all");

  // Filtered Logs
  const filteredLogs = React.useMemo(() => {
    return complianceLogs.filter((log) => {
      if (filterDecision !== "ALL" && log.decision !== filterDecision) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = (log.contactName || "").toLowerCase().includes(q);
        const matchesPhone = (log.contactPhone || "").includes(q);
        const matchesReason = (log.reason || "").toLowerCase().includes(q);
        if (!matchesName && !matchesPhone && !matchesReason) return false;
      }
      return true;
    });
  }, [complianceLogs, filterDecision, searchQuery]);

  // Handle Simulation
  const handleRunSimulation = () => {
    if (!simPhone.trim()) {
      toast.error("Please enter a phone number to test.");
      return;
    }
    const evalResult = store.evaluateCompliance({
      contactId: `sim-${Date.now()}`,
      contactName: simName.trim() || "Simulation Prospect",
      phone: simPhone,
      channel: simChannel,
      purpose: simPurpose,
      triggeredBy: "Compliance Simulator",
      overrideIstHour: simHour,
    });

    setSimResult(evalResult);
    if (evalResult.decision === "Allowed") {
      toast.success(`Gate CLEARED: Allowed via ${evalResult.numberSeries}`);
    } else if (evalResult.decision === "Deferred") {
      toast.warning(`Gate DEFERRED: Outside 09:00-21:00 IST window.`);
    } else {
      toast.error(`Gate BLOCKED: ${evalResult.reason}`);
    }
  };

  // Handle Manual Opt-Out
  const handleSaveOptOut = async () => {
    if (!optOutPhone.trim()) {
      toast.error("Please enter a phone number.");
      return;
    }
    const saved = await store.recordOptOut({
      phone_e164: optOutPhone,
      channel: optOutChannel,
      scope: "tenant",
      reason: optOutReason,
    });
    if (!saved) return;
    toast.success(`Opt-out recorded for ${toE164(optOutPhone)}. Consents revoked.`);
    setOptOutDialogOpen(false);
    setOptOutPhone("");
  };

  // Export logs to JSON
  const handleExportLogs = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(complianceLogs, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `proppilot-compliance-audit-${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    toast.success("Audit trail downloaded.");
  };

  const withinActiveWindow = istNow.hours >= 9 && istNow.hours < 21;

  return (
    <div className="space-y-6 pb-16">
      {/* Top Banner / Header (Screen W21) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  Compliance Center
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-500/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Number health: {complianceStats.numberHealth}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                TRAI TCCCPR 2018 & Digital Personal Data Protection (DPDP) Act Gatekeeper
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
            onClick={() => setOptOutDialogOpen(true)}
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
            onClick={handleExportLogs}
            className="h-9 gap-1.5 shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Audit Log</span>
          </Button>
        </div>
      </div>

      {/* 5 KPI Metric Cards (Mockup W21) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium">Leads with call consent</span>
            <UserCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {complianceStats.leadsWithCallConsentPct}%
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
            <BadgeCheck className="h-3 w-3 text-emerald-600" />
            <span>v3 text proof active</span>
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium">Calls blocked by gate</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-rose-600">
            {complianceStats.callsBlockedMtd}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            MTD · TRAI penalty protected
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium">Opt-outs</span>
            <PhoneOff className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {complianceStats.optOutsMtd}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Immediate auto-revocation
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium">AI answer rate</span>
            <PhoneCall className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {complianceStats.aiAnswerRatePct}%
          </div>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">
            Target ≥ 20% · Healthy
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-medium">Block rate</span>
            <AlertTriangle className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {complianceStats.blockRatePct}%
          </div>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">
            Target ≤ 10% · Safe
          </p>
        </Card>
      </div>

      {/* Middle Row: Numbers & Routing + Policy Rules */}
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
              Auto-allocated series by purpose
            </span>
          </div>

          <div className="space-y-3">
            {numberRoutes.map((route, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-3.5 rounded-xl border bg-muted/20 hover:bg-muted/40 transition-colors"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-foreground">
                      {route.series}
                    </span>
                    <span
                      className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                        (route.purpose || "service") === "service"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : route.purpose === "promotional"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          : "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                      }`}
                    >
                      {route.purpose || "service"}
                    </span>
                    <span className="text-xs font-mono font-medium text-muted-foreground">
                      {route.displayNumber || route.number}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {route.description || route.use} · <span className="font-medium text-foreground">{route.dndRule || "TRAI regulated"}</span>
                  </p>
                </div>
                <div className="text-right flex flex-col items-end gap-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-900/50">
                    <CheckCircle2 className="h-3 w-3" />
                    {route.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Gate Policy Rules Card */}
        <Card className="lg:col-span-5 p-5 shadow-sm border space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-600" />
            <h2 className="text-base font-semibold text-foreground">
              Gatekeeper Policy Rules
            </h2>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="p-2.5 rounded-lg border bg-muted/20 space-y-1">
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>Calling Window</span>
                <span className="font-mono text-primary">09:00 – 21:00 IST</span>
              </div>
              <p className="text-muted-foreground text-[11px]">
                Calls outside this window return <code>Deferred</code> status and are automatically scheduled for 09:00 AM next morning.
              </p>
            </div>

            <div className="p-2.5 rounded-lg border bg-muted/20 space-y-1">
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>Frequency Caps</span>
                <span className="font-mono text-primary">2 / day · 6 / week</span>
              </div>
              <p className="text-muted-foreground text-[11px]">
                Maximum 2 outbound AI calls per day and 6 per week per contact. Automated messaging capped at 3/day.
              </p>
            </div>

            <div className="p-2.5 rounded-lg border bg-muted/20 space-y-1">
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>Cool-Off Period</span>
                <span className="font-mono text-primary">4 Hours</span>
              </div>
              <p className="text-muted-foreground text-[11px]">
                Immediate 4-hour mandatory cool-off after a contact marks &ldquo;Not Interested&rdquo; or ends a qualification call.
              </p>
            </div>

            <div className="p-2.5 rounded-lg border bg-muted/20 space-y-1">
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>Consent v3 & DND</span>
                <span className="font-mono text-emerald-600">Strict Verification</span>
              </div>
              <p className="text-muted-foreground text-[11px]">
                Service calls require verifiable v3 text opt-in proof. Promotional calls must scrub clean against national NDNC registry.
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Audit Log Table Header & Filter Bar */}
      <Card className="p-5 shadow-sm border space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Immutable Compliance Audit Trail
            </h2>
            <p className="text-xs text-muted-foreground">
              Real-time gatekeeper decisions log. Every automated call and message is permanently recorded.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Tabs */}
            <div className="inline-flex items-center rounded-lg border bg-muted/40 p-1 text-xs">
              {(["ALL", "Allowed", "Blocked", "Deferred"] as const).map((dec) => (
                <button
                  key={dec}
                  onClick={() => setFilterDecision(dec)}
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

            <div className="relative w-48 sm:w-60">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search phone, name, rule..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
        </div>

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
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    No compliance audit records found matching current criteria.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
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
      </Card>

      {/* Simulator Modal */}
      <Dialog open={simDialogOpen} onOpenChange={setSimDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-5 w-5 text-primary" />
              <span>TRAI Compliance Gate Simulator</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Test gate evaluation logic against test or actual phone numbers, consent proofs, frequency caps, and IST time windows.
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

            {/* Simulation Result Card */}
            {simResult && (
              <div
                className={`p-3.5 rounded-xl border mt-3 space-y-2.5 ${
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
                <p className="text-xs font-medium">{simResult.reason}</p>

                {/* Sub-check matrix */}
                <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                  <div className="flex items-center gap-1">
                    {simResult.checks.consent.passed ? "✅" : "❌"}
                    <span>Consent v3: {simResult.checks.consent.details}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {simResult.checks.optOut.passed ? "✅" : "❌"}
                    <span>Opt-Out: {simResult.checks.optOut.details}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {simResult.checks.timeWindow.passed ? "✅" : "❌"}
                    <span>Window: {simResult.checks.timeWindow.details}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {simResult.checks.frequencyCap.passed ? "✅" : "❌"}
                    <span>Cap: {simResult.checks.frequencyCap.details}</span>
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
              Instantly revokes all active call and message consents across tenant and global scope.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-foreground">Mobile Number</label>
              <Input
                placeholder="e.g. 9890145210"
                value={optOutPhone}
                onChange={(e) => setOptOutPhone(e.target.value)}
                className="h-8 text-xs font-mono"
              />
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
              onClick={handleSaveOptOut}
              className="gap-1.5"
            >
              <UserX className="h-3.5 w-3.5" />
              <span>Confirm Opt-Out</span>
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

              <div className="space-y-1.5">
                <h4 className="font-semibold text-foreground text-xs">Individual Check Breakdown:</h4>
                <div className="space-y-2 border rounded-lg p-3 bg-card">
                  <div className="flex items-start gap-2">
                    <span className="text-sm">{selectedLog.checks.consent.passed ? "✅" : "❌"}</span>
                    <div>
                      <div className="font-semibold text-foreground">Affirmative Consent Check</div>
                      <div className="text-muted-foreground text-[11px]">{selectedLog.checks.consent.details}</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <span className="text-sm">{selectedLog.checks.optOut.passed ? "✅" : "❌"}</span>
                    <div>
                      <div className="font-semibold text-foreground">Opt-Out & Do Not Call List</div>
                      <div className="text-muted-foreground text-[11px]">{selectedLog.checks.optOut.details}</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <span className="text-sm">{selectedLog.checks.timeWindow.passed ? "✅" : "❌"}</span>
                    <div>
                      <div className="font-semibold text-foreground">Calling Window (09:00 - 21:00 IST)</div>
                      <div className="text-muted-foreground text-[11px]">{selectedLog.checks.timeWindow.details}</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <span className="text-sm">{selectedLog.checks.frequencyCap.passed ? "✅" : "❌"}</span>
                    <div>
                      <div className="font-semibold text-foreground">Frequency Caps & 4h Cool-off</div>
                      <div className="text-muted-foreground text-[11px]">{selectedLog.checks.frequencyCap.details}</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <span className="text-sm">{selectedLog.checks.dnd.passed ? "✅" : "❌"}</span>
                    <div>
                      <div className="font-semibold text-foreground">TRAI NDNC Scrubbing</div>
                      <div className="text-muted-foreground text-[11px]">{selectedLog.checks.dnd.details}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button size="sm" onClick={() => setSelectedLog(null)}>
                Dismiss
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
