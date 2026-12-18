"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Wrench,
  XCircle,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { SetupChecklistReport } from "@/lib/env";

export default function AdminSetupChecklistPage() {
  const [report, setReport] = React.useState<SetupChecklistReport | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadChecklist = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/setup-checklist", { cache: "no-store" });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || "Unable to load setup checklist.");
      }
      setReport(payload as SetupChecklistReport);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to fetch setup checklist.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/settings/setup-checklist", { cache: "no-store" })
      .then(async (res) => {
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(payload.error || "Unable to load setup checklist.");
        }
        return payload as SetupChecklistReport;
      })
      .then((payload) => {
        if (!cancelled) {
          setReport(payload);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to fetch setup checklist.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline mb-2"
          >
            <ArrowLeft className="size-3.5" />
            Back to Settings
          </Link>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Wrench className="size-6 text-[#0F766E]" />
            <span>Admin Setup Checklist</span>
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Environment readiness check for production domains, telephony, Meta Lead Ads, AI voice, and storage. Variable names only; secrets are never displayed.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => void loadChecklist()}
          disabled={loading}
          className="h-9 px-3.5 text-xs bg-white border-[#CCD4CE] text-[#14211C] cursor-pointer"
        >
          <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
          Re-check Environment
        </Button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center gap-2.5 text-xs text-rose-800">
          <ShieldAlert className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="p-4 bg-white border-[#E3E7E4] rounded-xl">
              <div className="text-[11px] font-bold uppercase text-[#5B6B65]">Total Checks</div>
              <div className="text-2xl font-black mt-1">{report.summary.total}</div>
            </Card>
            <Card className="p-4 bg-white border-[#E3E7E4] rounded-xl">
              <div className="text-[11px] font-bold uppercase text-emerald-700">Configured</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">
                {report.summary.configured}
              </div>
            </Card>
            <Card className="p-4 bg-white border-[#E3E7E4] rounded-xl">
              <div className="text-[11px] font-bold uppercase text-amber-700">Partial</div>
              <div className="text-2xl font-black text-amber-700 mt-1">
                {report.summary.partial}
              </div>
            </Card>
            <Card className="p-4 bg-white border-[#E3E7E4] rounded-xl">
              <div className="text-[11px] font-bold uppercase text-rose-700">Missing</div>
              <div className="text-2xl font-black text-rose-700 mt-1">
                {report.summary.missing}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {report.items.map((item) => {
              const badge =
                item.status === "Configured"
                  ? {
                      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
                      Icon: CheckCircle2,
                    }
                  : item.status === "Partial"
                  ? {
                      cls: "bg-amber-50 text-amber-800 border-amber-200",
                      Icon: AlertTriangle,
                    }
                  : {
                      cls: "bg-rose-50 text-rose-700 border-rose-200",
                      Icon: XCircle,
                    };
              const Icon = badge.Icon;

              return (
                <Card
                  key={item.key}
                  className="p-5 bg-white border border-[#E3E7E4] rounded-2xl flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#5B6B65]">
                          {item.category}
                          {item.isRequiredForProd ? " · Production Required" : ""}
                        </span>
                        <h3 className="font-bold text-sm text-[#14211C] mt-0.5">{item.title}</h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold shrink-0 ${badge.cls}`}
                      >
                        <Icon className="size-3" />
                        {item.status}
                      </span>
                    </div>

                    <p className="text-xs text-[#5B6B65]">
                      <strong className="text-[#14211C]">Unlocks:</strong> {item.unlocks}
                    </p>

                    {item.missingEnvVars.length > 0 ? (
                      <div className="p-2.5 rounded-xl bg-[#FAFBF9] border border-[#E3E7E4] space-y-1">
                        <div className="text-[10px] font-bold uppercase text-[#5B6B65]">
                          Missing Environment Variables
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {item.missingEnvVars.map((envName) => (
                            <code
                              key={envName}
                              className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200"
                            >
                              {envName}
                            </code>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 text-[11px] text-emerald-800 font-medium">
                        All required keys detected in server environment.
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#EEF1EF] text-xs">
                    <span className="text-[11px] text-[#5B6B65]">
                      {item.status === "Configured"
                        ? "Ready to use"
                        : "Dependent actions are gated until configured"}
                    </span>
                    <Link
                      href={item.relatedHref}
                      className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
                    >
                      Open module
                      <ExternalLink className="size-3" />
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
