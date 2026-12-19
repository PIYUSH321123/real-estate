"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Info,
  Percent,
  Plus,
  QrCode,
  RefreshCw,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActiveAgent } from "@/hooks/use-active-agent";
import { toast } from "sonner";
import { SITE_CONFIG, getBrandExportSlug } from "@/config/site-config";
import { generateQrSvg } from "@/lib/utils/qr-svg";

const LEAD_RESPONSE_TARGET_MINUTES = 15;

type ChannelStatus =
  | "Not connected"
  | "Configured, waiting for first lead"
  | "Live"
  | "Error";

type ChannelCategory =
  | "Digital Ads"
  | "Property Portals"
  | "Social & Direct"
  | "Offline & QR"
  | "Referral Network";

interface ChannelRow {
  id: string;
  name: string;
  category: ChannelCategory;
  status: ChannelStatus;
  statusDetail: string;
  leadsCount: number;
  avgScore: number | null;
  hotLeads: number;
  siteVisits: number;
  closedDeals: number;
  spendRupees: number | null;
  cplRupees: number | null;
  conversionRatePct: number | null;
  utmSource: string;
  utmMedium: string;
  webhookUrl: string;
  verifyTokenEnvKey: string | null;
  setupSteps: string[];
  lastLeadAt: string | null;
}

interface MetaConnectionSummary {
  connected: boolean;
  oauthEnvConfigured: boolean;
  webhookVerifyConfigured: boolean;
  accountName: string | null;
  accountId: string | null;
  connectedAt: string | null;
  formsCount: number | null;
  lastPingAt: string | null;
  lastPingOk: boolean | null;
  lastPingError: string | null;
}

interface ConnectorCatalogItem {
  id: string;
  name: string;
  category: string;
  availability: "Available" | "Coming soon";
  description: string;
  actionHref: string | null;
}

interface LeadSourcesPayload {
  windowDays: number;
  appBaseUrl: string;
  isLocalhostBaseUrl: boolean;
  channels: ChannelRow[];
  summary: {
    totalLeads: number;
    totalHotLeads: number;
    totalSiteVisits: number;
    totalSpend: number | null;
    blendedCpl: number | null;
    visitConversionPct: number | null;
    activeChannels: number;
    configuredChannels: number;
  };
  metaConnection: MetaConnectionSummary;
  connectors: ConnectorCatalogItem[];
}

function FormulaInfoTooltip({ formula, counts }: { formula: string; counts: string }) {
  return (
    <span className="relative group inline-flex items-center" title={`${formula} (${counts})`}>
      <button
        type="button"
        aria-label={formula}
        className="text-[#5B6B65] hover:text-[#14211C] focus:outline-none cursor-help"
      >
        <Info className="size-3.5" />
      </button>
      <span className="pointer-events-none absolute right-0 top-5 z-30 hidden w-56 rounded-lg border border-[#E3E7E4] bg-white p-2 text-[11px] text-[#14211C] shadow-md group-hover:block group-focus-within:block">
        <span className="block font-semibold">Formula</span>
        <span className="block text-[#5B6B65] mt-0.5">{formula}</span>
        <span className="block font-mono text-[10px] text-[#0F766E] mt-1">{counts}</span>
      </span>
    </span>
  );
}

const CATEGORY_TABS: Array<{ value: "all" | ChannelCategory; label: string }> = [
  { value: "all", label: "All Sources" },
  { value: "Digital Ads", label: "Digital Ads" },
  { value: "Property Portals", label: "Property Portals" },
  { value: "Social & Direct", label: "Social & Direct" },
  { value: "Offline & QR", label: "Offline & QR" },
  { value: "Referral Network", label: "Referral Network" },
];

export default function LeadSourcesPage() {
  const activeAgent = useActiveAgent();
  const isAdmin = activeAgent.userRole === "ADMIN";

  const [windowDays, setWindowDays] = React.useState<7 | 30 | 90>(30);
  const [payload, setPayload] = React.useState<LeadSourcesPayload | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = React.useState(0);

  const [filterCategory, setFilterCategory] = React.useState<"all" | ChannelCategory>("all");
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [connectModalOpen, setConnectModalOpen] = React.useState(false);

  // Setup Guide Drawer + Admin secret reveal
  const [setupChannel, setSetupChannel] = React.useState<ChannelRow | null>(null);
  const [revealedSecret, setRevealedSecret] = React.useState<string | null>(null);
  const [isRevealingSecret, setIsRevealingSecret] = React.useState(false);

  // Meta Ping State
  const [isPingingMeta, setIsPingingMeta] = React.useState(false);
  const [metaPingFeedback, setMetaPingFeedback] = React.useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Hoarding QR Builder State
  const [qrSource, setQrSource] = React.useState("website_qr");
  const [qrCampaign, setQrCampaign] = React.useState("hoarding_main");

  React.useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/lead-sources?days=${windowDays}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Failed to load lead sources.");
        }
        setPayload(data as LeadSourcesPayload);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setLoadError(
          err instanceof Error ? err.message : "Could not load lead sources."
        );
      })
      .finally(() => {
        setIsLoading(false);
      });
    return () => controller.abort();
  }, [windowDays, reloadNonce]);

  const channels = React.useMemo(() => payload?.channels ?? [], [payload]);
  const summary = payload?.summary;
  const metaConn = payload?.metaConnection;
  const connectors = payload?.connectors ?? [];
  const appBaseUrl = payload?.appBaseUrl || "";
  const isLocalhostBaseUrl = payload?.isLocalhostBaseUrl ?? !appBaseUrl;

  const filteredSources = React.useMemo(() => {
    if (filterCategory === "all") return channels;
    return channels.filter((s) => s.category === filterCategory);
  }, [channels, filterCategory]);

  // Build QR URL with UTM parameters using server APP_BASE_URL (or safe relative fallback display)
  const selectedQrChannel =
    channels.find((c) => c.utmSource === qrSource) || channels[0];
  const qrQueryParams = new URLSearchParams({
    utm_source: qrSource || "website_qr",
    utm_medium: selectedQrChannel?.utmMedium || "qr",
    ...(qrCampaign.trim() ? { utm_campaign: qrCampaign.trim() } : {}),
  });
  const qrTargetUrl = appBaseUrl
    ? `${appBaseUrl}/home?${qrQueryParams.toString()}`
    : `/home?${qrQueryParams.toString()}`;
  const qrSvgData = React.useMemo(
    () => (appBaseUrl ? generateQrSvg(qrTargetUrl) : null),
    [appBaseUrl, qrTargetUrl]
  );

  const handleCopyText = (text: string, key: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
    toast.success(`${label} Copied`, { description: text });
  };

  const handleDownloadQrSvg = () => {
    if (!qrSvgData) {
      toast.error("Set APP_BASE_URL in server environment variables before downloading a printable QR SVG.");
      return;
    }
    const blob = new Blob([qrSvgData.svgString], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${getBrandExportSlug()}-qr-${qrSource}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("QR SVG Downloaded", {
      description: `Embedded URL: ${qrTargetUrl}`,
    });
  };

  const handleRevealSecret = async (envKey: string) => {
    if (!isAdmin) return;
    if (revealedSecret !== null) {
      setRevealedSecret(null);
      return;
    }
    setIsRevealingSecret(true);
    try {
      const res = await fetch("/api/lead-sources/reveal-secret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: envKey }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not reveal verify token.");
        return;
      }
      if (!data.configured || !data.value) {
        toast.info(`${envKey} is not configured in server environment variables.`);
        return;
      }
      setRevealedSecret(String(data.value));
    } catch {
      toast.error("Failed to check verify token.");
    } finally {
      setIsRevealingSecret(false);
    }
  };

  const handleMetaPing = async () => {
    if (!isAdmin) return;
    setIsPingingMeta(true);
    setMetaPingFeedback(null);
    try {
      const res = await fetch("/api/integrations/meta/ping", {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        const msg = data.error || "Meta connection test failed.";
        setMetaPingFeedback({ ok: false, message: msg });
        toast.error("Meta Connection Test Failed", { description: msg });
      } else {
        const msg = data.message || "Meta connection verified.";
        setMetaPingFeedback({ ok: true, message: msg });
        toast.success("Meta Connection Verified", { description: msg });
      }
      setReloadNonce((n) => n + 1);
    } catch {
      const msg = "Network error while testing Meta connection.";
      setMetaPingFeedback({ ok: false, message: msg });
      toast.error(msg);
    } finally {
      setIsPingingMeta(false);
    }
  };

  const statusBadgeClass = (status: ChannelStatus) => {
    switch (status) {
      case "Live":
        return "bg-[#E3F2EF] text-[#0B4F49] border border-[#0F766E]/20";
      case "Configured, waiting for first lead":
        return "bg-blue-50 text-blue-800 border border-blue-200";
      case "Error":
        return "bg-rose-50 text-rose-800 border border-rose-200";
      default:
        return "bg-slate-100 text-slate-600 border border-slate-200";
    }
  };

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] bg-[#E3F2EF] px-2.5 py-0.5 rounded-full">
              Inbound Attribution Engine
            </span>
            <span className="text-xs text-[#5B6B65]">
              · Target first-response SLA: {LEAD_RESPONSE_TARGET_MINUTES} min
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C] mt-1">
            Lead Sources &amp; Attribution Hub
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Track channel performance across Meta Ads, portals, WhatsApp, website forms, and UTM-tagged QR links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Date Window Filter (7d / 30d / 90d) */}
          <div className="inline-flex items-center rounded-lg border border-[#CCD4CE] bg-white p-0.5 text-xs">
            {([7, 30, 90] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => {
                  setIsLoading(true);
                  setWindowDays(days);
                }}
                className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  windowDays === days
                    ? "bg-[#0F766E] text-white"
                    : "text-[#5B6B65] hover:text-[#14211C]"
                }`}
              >
                {days}d
              </button>
            ))}
          </div>

          <Dialog open={connectModalOpen} onOpenChange={setConnectModalOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 py-2 flex items-center gap-2 shadow-sm cursor-pointer h-9 text-xs">
                <Plus className="size-4" />
                <span>Connect Source</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[520px] bg-white border border-[#CCD4CE]">
              <DialogHeader>
                <DialogTitle className="text-lg font-bold text-[#14211C]">
                  Available Lead Connectors
                </DialogTitle>
                <DialogDescription className="text-xs text-[#5B6B65]">
                  Connect supported inbound channels or import exported spreadsheets. Planned connectors are marked Coming soon.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2.5 py-2 text-xs">
                {connectors.map((conn) => (
                  <div
                    key={conn.id}
                    className="p-3 rounded-xl border border-[#E3E7E4] bg-[#F8FAF9] flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#14211C]">{conn.name}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            conn.availability === "Available"
                              ? "bg-[#E3F2EF] text-[#0B4F49]"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {conn.availability}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5B6B65]">{conn.description}</p>
                    </div>

                    {conn.availability === "Available" ? (
                      conn.actionHref ? (
                        conn.actionHref.startsWith("/api/") ? (
                          isAdmin ? (
                            <a
                              href={conn.actionHref}
                              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#0d655e]"
                            >
                              <span>Connect</span>
                              <ExternalLink className="size-3" />
                            </a>
                          ) : (
                            <span className="shrink-0 text-[10px] font-semibold text-[#5B6B65]">
                              Admin required
                            </span>
                          )
                        ) : (
                          <Link
                            href={conn.actionHref}
                            onClick={() => setConnectModalOpen(false)}
                            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#CCD4CE] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#14211C] hover:bg-[#EEF1EF]"
                          >
                            <span>Open</span>
                            <ExternalLink className="size-3" />
                          </Link>
                        )
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const websiteRow = channels.find((c) => c.id === "src-website");
                            setConnectModalOpen(false);
                            if (websiteRow) {
                              setRevealedSecret(null);
                              setSetupChannel(websiteRow);
                            }
                          }}
                          className="shrink-0 h-7 text-[11px]"
                        >
                          Setup Guide
                        </Button>
                      )
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled
                        className="shrink-0 h-7 text-[11px] opacity-60 cursor-not-allowed"
                      >
                        Coming soon
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConnectModalOpen(false)}
                  className="text-xs"
                >
                  Close
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          {loadError}
        </div>
      )}

      {/* 4 Performance KPI Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65] flex items-center gap-1.5">
              Inbound Leads ({windowDays}d)
              <FormulaInfoTooltip
                formula={`COUNT(Lead rows created within last ${windowDays} days)`}
                counts={`${summary?.totalLeads ?? 0} lead(s) in ${windowDays}d`}
              />
            </span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Users className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">
              {isLoading && !summary
                ? "—"
                : (summary?.totalLeads ?? 0) === 0
                ? "—"
                : summary?.totalLeads}
            </div>
            <div className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1 mt-0.5">
              <TrendingUp className="size-3" />
              <span>
                {(summary?.totalLeads ?? 0) > 0
                  ? `From ${summary?.activeChannels ?? 0} live source(s)`
                  : `No leads captured in last ${windowDays}d`}
              </span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {summary
              ? `${summary.configuredChannels} of ${channels.length} channels configured/live`
              : "Loading channel state..."}
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65] flex items-center gap-1.5">
              Blended Cost Per Lead
              <FormulaInfoTooltip
                formula="Total Campaign Spend / Total Inbound Leads (shown only when spend > 0)"
                counts={`Spend ₹${(summary?.totalSpend ?? 0).toLocaleString("en-IN")} / ${summary?.totalLeads ?? 0} leads`}
              />
            </span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <Percent className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#0F766E]">
              {summary?.blendedCpl ? `₹${summary.blendedCpl.toLocaleString("en-IN")}` : "—"}
            </div>
            <div className="text-[11px] text-[#0B4F49] font-medium flex items-center gap-1 mt-0.5">
              <span>
                {summary?.totalSpend
                  ? `Computed across ${summary.totalLeads} lead(s)`
                  : "No campaign spend recorded"}
              </span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {summary?.totalSpend
              ? `Tracked media spend: ₹${summary.totalSpend.toLocaleString("en-IN")}`
              : "Record campaign spend to compute CPL"}
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65] flex items-center gap-1.5">
              Hot Qualified Buyers
              <FormulaInfoTooltip
                formula={`COUNT(Lead rows in last ${windowDays}d where heat = 'Hot')`}
                counts={`${summary?.totalHotLeads ?? 0} / ${summary?.totalLeads ?? 0} leads`}
              />
            </span>
            <div className="size-8 rounded-lg bg-[#FDEBD0] text-[#8A4B00] flex items-center justify-center">
              <Flame className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#8A4B00]">
              {(summary?.totalLeads ?? 0) === 0 ? "—" : summary?.totalHotLeads}
            </div>
            <div className="text-[11px] text-[#8A4B00] font-medium flex items-center gap-1 mt-0.5">
              <span>Score &gt;80 &amp; verified budget</span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            Target response SLA: {LEAD_RESPONSE_TARGET_MINUTES} min
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5B6B65] flex items-center gap-1.5">
              Site Visit Conversion
              <FormulaInfoTooltip
                formula={`(SiteVisits for ${windowDays}d leads / Inbound Leads in ${windowDays}d) × 100`}
                counts={`${summary?.totalSiteVisits ?? 0} visits / ${summary?.totalLeads ?? 0} leads`}
              />
            </span>
            <div className="size-8 rounded-lg bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <CheckCircle2 className="size-4" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#14211C]">
              {summary?.visitConversionPct !== null && summary?.visitConversionPct !== undefined
                ? `${summary.visitConversionPct}%`
                : "—"}
            </div>
            <div className="text-[11px] text-[#0B4F49] font-medium flex items-center gap-1 mt-0.5">
              <span>
                {(summary?.totalLeads ?? 0) === 0
                  ? "No leads in window"
                  : `${summary?.totalSiteVisits ?? 0} scheduled visits`}
              </span>
            </div>
          </div>
          <div className="text-[11px] text-[#5B6B65] border-t border-[#EEF1EF] pt-2">
            {(summary?.totalLeads ?? 0) > 0
              ? `Computed across last ${windowDays} days`
              : "Awaiting lead & visit records"}
          </div>
        </Card>
      </div>

      {/* Main Attribution Matrix & Right Column */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Channel Performance Matrix */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Channel Performance Matrix ({windowDays}d)
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  Live connection state, campaign spend CPL, and lead conversion by source.
                </p>
              </div>

              {/* Category Filter Tabs */}
              <div className="flex items-center gap-1 p-1 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4] overflow-x-auto max-w-full">
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setFilterCategory(tab.value)}
                    className={`text-[11px] px-2.5 py-1 rounded font-medium transition-all whitespace-nowrap cursor-pointer ${
                      filterCategory === tab.value
                        ? "bg-[#0F766E] text-white shadow-xs"
                        : "text-[#5B6B65] hover:text-[#14211C] hover:bg-[#EEF1EF]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Attribution Table */}
            <div className="overflow-x-auto border border-[#EEF1EF] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F9FAF9] border-b border-[#EEF1EF] text-[#5B6B65]">
                    <th className="py-3 px-3 font-semibold">Channel &amp; Type</th>
                    <th className="py-3 px-3 font-semibold text-center">Status</th>
                    <th className="py-3 px-3 font-semibold text-center">Leads</th>
                    <th className="py-3 px-3 font-semibold text-center">Avg Score</th>
                    <th className="py-3 px-3 font-semibold text-center">Visits</th>
                    <th className="py-3 px-3 font-semibold">CPL</th>
                    <th className="py-3 px-3 font-semibold text-center">Conv. %</th>
                    <th className="py-3 px-3 font-semibold text-right">Webhook</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {isLoading && channels.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-xs text-[#5B6B65]">
                        Loading lead source attribution data...
                      </td>
                    </tr>
                  ) : filteredSources.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-xs text-[#5B6B65] space-y-2">
                        <div className="font-semibold text-[#14211C]">
                          No channels found under &ldquo;{filterCategory}&rdquo;
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setFilterCategory("all")}
                          className="h-7 text-[11px]"
                        >
                          Show All Sources
                        </Button>
                      </td>
                    </tr>
                  ) : (
                    filteredSources.map((source) => (
                      <tr key={source.id} className="hover:bg-[#F9FAF9] transition-colors">
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-[#14211C]">{source.name}</div>
                          <div className="text-[10px] text-[#5B6B65] flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="font-medium">{source.category}</span>
                            <span>
                              ·{" "}
                              {source.lastLeadAt
                                ? `Last lead: ${new Date(source.lastLeadAt).toLocaleDateString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                  })}`
                                : source.statusDetail}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          <span
                            title={source.statusDetail}
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${statusBadgeClass(
                              source.status
                            )}`}
                          >
                            {source.status}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          <span className="font-extrabold text-sm text-[#14211C]">
                            {source.leadsCount}
                          </span>
                          <span className="block text-[10px] text-[#8A4B00] font-semibold">
                            {source.hotLeads > 0 ? `${source.hotLeads} hot` : "—"}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          <span className="font-bold text-[#0F766E]">
                            {source.avgScore !== null ? `${source.avgScore}/100` : "—"}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-center font-semibold text-[#14211C]">
                          {source.leadsCount > 0 ? source.siteVisits : "—"}
                        </td>

                        <td className="py-3.5 px-3 font-bold text-[#14211C]">
                          {source.cplRupees !== null
                            ? `₹${source.cplRupees.toLocaleString("en-IN")}`
                            : "—"}
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          <span className="font-semibold text-[#0F766E]">
                            {source.conversionRatePct !== null
                              ? `${source.conversionRatePct}%`
                              : "—"}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                handleCopyText(source.webhookUrl, source.id, "Endpoint URL")
                              }
                              className="text-[#0F766E] hover:bg-[#E3F2EF] text-xs h-7 px-2"
                              title="Copy Endpoint URL"
                            >
                              {copiedKey === source.id ? (
                                <CheckCircle2 className="size-3.5 text-[#0F766E]" />
                              ) : (
                                <Copy className="size-3.5" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setRevealedSecret(null);
                                setSetupChannel(source);
                              }}
                              className="text-[#14211C] hover:bg-[#EEF1EF] text-xs h-7 px-2"
                              title="Open Webhook Setup Guide"
                            >
                              <BookOpen className="size-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Consistent SLA Target Footnote */}
            <div className="p-3 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg text-xs text-[#0B4F49] flex items-center gap-2">
              <Zap className="size-4 text-[#0F766E] shrink-0" />
              <span>
                <strong>Response Target ({LEAD_RESPONSE_TARGET_MINUTES} min):</strong> Team target for contacting newly captured leads. Webhook-to-first-action latency is not measured automatically yet.
              </span>
            </div>
          </Card>
        </div>

        {/* Right 1 Col: Scannable Hoarding QR & Real Meta Connection Card */}
        <div className="space-y-4">
          {/* Hoarding & Print QR Card */}
          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <div className="flex items-center gap-2">
                <QrCode className="size-4 text-[#0F766E]" />
                <h3 className="font-bold text-sm text-[#14211C]">Hoarding &amp; Print QR</h3>
              </div>
              <span className="text-[10px] font-bold text-[#0F766E] bg-[#E3F2EF] px-2 py-0.5 rounded-full">
                UTM Tagged SVG
              </span>
            </div>

            {isLocalhostBaseUrl && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  {appBaseUrl
                    ? `Base URL is set to ${appBaseUrl} (localhost). Set APP_BASE_URL to your public production domain before printing QR codes.`
                    : "APP_BASE_URL is not configured in environment variables. Set APP_BASE_URL before generating printable QR codes."}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <Label className="text-[11px] font-semibold text-[#5B6B65] mb-1 block">
                  UTM Source
                </Label>
                <Select value={qrSource} onValueChange={setQrSource}>
                  <SelectTrigger className="h-8 text-xs bg-white border-[#CCD4CE]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {channels.map((ch) => (
                      <SelectItem key={ch.id} value={ch.utmSource}>
                        {ch.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[11px] font-semibold text-[#5B6B65] mb-1 block">
                  Campaign Tag
                </Label>
                <Input
                  value={qrCampaign}
                  onChange={(e) => setQrCampaign(e.target.value)}
                  placeholder="hoarding_main"
                  className="h-8 text-xs bg-white border-[#CCD4CE]"
                />
              </div>
            </div>

            <div className="p-4 bg-[#F6F7F5] border border-[#CCD4CE] rounded-lg flex flex-col items-center justify-center text-center gap-2">
              {qrSvgData ? (
                <div className="p-2.5 bg-white rounded-lg border border-[#E3E7E4] shadow-2xs">
                  <svg
                    viewBox={qrSvgData.viewBox}
                    className="size-32"
                    shapeRendering="crispEdges"
                    role="img"
                    aria-label={`QR Code for ${qrTargetUrl}`}
                  >
                    <rect width="100%" height="100%" fill="#ffffff" />
                    <path d={qrSvgData.pathData} fill="#14211C" />
                  </svg>
                </div>
              ) : (
                <div className="p-4 bg-white rounded-lg border border-dashed border-[#CCD4CE] text-[11px] text-[#5B6B65]">
                  Configure <code className="font-mono">APP_BASE_URL</code> to render QR
                </div>
              )}
              <div className="text-xs font-bold text-[#14211C]">
                {SITE_CONFIG.brandName} Attribution URL
              </div>
              <div className="text-[10px] font-mono text-[#5B6B65] break-all">
                {qrTargetUrl}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleCopyText(qrTargetUrl, "qr-url", "QR URL")}
                className="bg-white text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] text-xs font-bold h-8.5 rounded-lg flex items-center justify-center gap-1.5"
              >
                <Copy className="size-3.5 text-[#0F766E]" />
                <span>Copy URL</span>
              </Button>
              <Button
                type="button"
                disabled={!qrSvgData}
                onClick={handleDownloadQrSvg}
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold h-8.5 rounded-lg flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Download className="size-3.5" />
                <span>Download SVG</span>
              </Button>
            </div>
          </Card>

          {/* Real Meta Lead Ads Connection Card */}
          <Card className="p-4 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <div className="flex items-center gap-2">
                <div
                  className={`size-2 rounded-full ${
                    !metaConn?.connected
                      ? "bg-slate-400"
                      : metaConn.lastPingOk === false
                      ? "bg-rose-500"
                      : metaConn.lastPingOk === true
                      ? "bg-emerald-500"
                      : "bg-blue-500"
                  }`}
                />
                <h4 className="font-bold text-xs text-[#14211C]">Meta Lead Ads Sync</h4>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  !metaConn?.connected
                    ? "bg-slate-100 text-slate-600"
                    : metaConn.lastPingOk === false
                    ? "bg-rose-50 text-rose-700"
                    : metaConn.lastPingOk === true
                    ? "bg-[#E3F2EF] text-[#0B4F49]"
                    : "bg-blue-50 text-blue-700"
                }`}
              >
                {!metaConn?.connected
                  ? "Not connected"
                  : metaConn.lastPingOk === false
                  ? "Ping error"
                  : metaConn.lastPingOk === true
                  ? "Token verified"
                  : "Connected (unpinged)"}
              </span>
            </div>

            {!metaConn?.connected ? (
              <div className="space-y-3 text-xs text-[#5B6B65]">
                <p>
                  No Meta Business page is connected for this workspace. Connect via OAuth to validate page access and sync Lead Ads.
                </p>
                <div className="text-[11px] space-y-1 bg-[#F8FAF9] p-2.5 rounded-lg border border-[#E3E7E4]">
                  <div className="flex justify-between">
                    <span>Meta OAuth Env:</span>
                    <span className="font-semibold text-[#14211C]">
                      {metaConn?.oauthEnvConfigured ? "Configured" : "Missing env vars"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Webhook Verify Token:</span>
                    <span className="font-semibold text-[#14211C]">
                      {metaConn?.webhookVerifyConfigured ? "Configured" : "Not configured"}
                    </span>
                  </div>
                </div>

                {isAdmin && metaConn?.oauthEnvConfigured ? (
                  <a
                    href="/api/integrations/meta/auth"
                    className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold h-8 rounded-lg flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="size-3.5" />
                    <span>Connect Meta Ads</span>
                  </a>
                ) : (
                  <Link
                    href="/settings/integrations"
                    className="w-full border border-[#CCD4CE] bg-white hover:bg-[#EEF1EF] text-[#14211C] text-xs font-bold h-8 rounded-lg flex items-center justify-center gap-1.5"
                  >
                    <span>Open Integration Settings</span>
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs text-[#5B6B65] space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span>Connected Page:</span>
                    <span className="font-semibold text-[#14211C] text-right truncate">
                      {metaConn.accountName || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Account ID:</span>
                    <span className="font-mono text-[11px] text-[#14211C]">
                      {metaConn.accountId || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Lead Gen Forms:</span>
                    <span className="font-semibold text-[#14211C]">
                      {metaConn.formsCount !== null ? metaConn.formsCount : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Last Ping:</span>
                    <span className="text-[#14211C]">
                      {metaConn.lastPingAt
                        ? new Date(metaConn.lastPingAt).toLocaleString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "Never"}
                    </span>
                  </div>
                </div>

                {(metaPingFeedback || metaConn.lastPingError) && (
                  <div
                    className={`p-2 rounded-lg text-[11px] border ${
                      metaPingFeedback?.ok
                        ? "bg-[#E3F2EF] border-[#CFE3DE] text-[#0B4F49]"
                        : "bg-rose-50 border-rose-200 text-rose-800"
                    }`}
                  >
                    {metaPingFeedback?.message || metaConn.lastPingError}
                  </div>
                )}

                <Button
                  type="button"
                  disabled={!isAdmin || isPingingMeta}
                  title={
                    isAdmin
                      ? "Verify stored Meta access token via Graph API"
                      : "Admin role required to ping Meta integration"
                  }
                  onClick={handleMetaPing}
                  className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold h-8 rounded-lg flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`size-3 ${isPingingMeta ? "animate-spin" : ""}`} />
                  <span>{isPingingMeta ? "Testing Connection..." : "Test Connection Ping"}</span>
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Webhook Setup Guide Drawer */}
      <Sheet
        open={Boolean(setupChannel)}
        onOpenChange={(open) => {
          if (!open) {
            setSetupChannel(null);
            setRevealedSecret(null);
          }
        }}
      >
        <SheetContent className="bg-white border-l border-[#E3E7E4] sm:max-w-md overflow-y-auto">
          {setupChannel && (
            <>
              <SheetHeader className="border-b border-[#EEF1EF] pb-4">
                <SheetTitle className="text-base font-bold text-[#14211C]">
                  {setupChannel.name} — Setup Guide
                </SheetTitle>
                <SheetDescription className="text-xs text-[#5B6B65]">
                  Status: <strong className="text-[#14211C]">{setupChannel.status}</strong> ·{" "}
                  {setupChannel.statusDetail}
                </SheetDescription>
              </SheetHeader>

              <div className="p-4 space-y-5 text-xs">
                <div className="space-y-1.5">
                  <div className="font-semibold text-[#14211C]">Endpoint URL</div>
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#F6F7F5] border border-[#E3E7E4]">
                    <code className="font-mono text-[11px] text-[#14211C] break-all flex-1">
                      {setupChannel.webhookUrl}
                    </code>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        handleCopyText(
                          setupChannel.webhookUrl,
                          `drawer-${setupChannel.id}`,
                          "Endpoint URL"
                        )
                      }
                      className="h-7 px-2 shrink-0"
                    >
                      <Copy className="size-3.5 text-[#0F766E]" />
                    </Button>
                  </div>
                </div>

                {setupChannel.verifyTokenEnvKey && (
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[#14211C]">Verify Token Location</div>
                    <p className="text-[11px] text-[#5B6B65]">
                      Stored in server environment variable{" "}
                      <code className="font-mono text-[#14211C]">
                        {setupChannel.verifyTokenEnvKey}
                      </code>
                      . Signature verification uses{" "}
                      <code className="font-mono text-[#14211C]">META_CLIENT_SECRET</code>.
                    </p>
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#F6F7F5] border border-[#E3E7E4]">
                      <span className="font-mono text-[11px] text-[#14211C] break-all">
                        {revealedSecret ?? "••••••••••••••••"}
                      </span>
                      {isAdmin ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isRevealingSecret}
                          onClick={() => handleRevealSecret(setupChannel.verifyTokenEnvKey!)}
                          className="h-7 px-2.5 text-[11px] shrink-0 gap-1"
                        >
                          {revealedSecret !== null ? (
                            <>
                              <EyeOff className="size-3" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="size-3" />
                              <span>{isRevealingSecret ? "Loading..." : "Reveal (Admin)"}</span>
                            </>
                          )}
                        </Button>
                      ) : (
                        <span className="text-[10px] text-[#5B6B65]">Admin only</span>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="font-semibold text-[#14211C]">Setup Steps</div>
                  <ol className="list-decimal pl-4 space-y-2 text-[11px] text-[#5B6B65]">
                    {setupChannel.setupSteps.map((step, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E3E7E4] space-y-1 text-[11px]">
                  <div className="font-semibold text-[#14211C]">Default Attribution UTMs</div>
                  <div className="font-mono text-[#5B6B65]">
                    utm_source={setupChannel.utmSource} &amp; utm_medium={setupChannel.utmMedium}
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
