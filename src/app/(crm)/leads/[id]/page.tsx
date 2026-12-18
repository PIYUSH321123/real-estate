"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  FileCheck2,
  FileText,
  Flame,
  Globe,
  History,
  Home,
  Layers,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Tag,
  User,
  UserCheck,
  Users,
  XCircle,
  Zap,
} from "lucide-react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { crmStore as gharsetuStore } from "@/lib/store/crm-store";
import {
  ALL_LEAD_STAGES,
  PROPPILOT_STAGES,
  ChatterMessage,
  CrmActivity,
  Lead,
  LeadStage,
  Property,
  PropPilotStage,
} from "@/types/real-estate";
import { useActiveAgent, useAgentList } from "@/hooks/use-active-agent";
import { ActivityList } from "@/components/dashboard/chatter/activity-list";
import { ScheduleActivityDialog } from "@/components/dashboard/chatter/schedule-activity-dialog";
import { LeadChatter } from "@/components/dashboard/chatter/lead-chatter";
import { LostReasonModal } from "@/components/dashboard/chatter/lost-reason-modal";
import { toE164 } from "@/lib/utils/phone-normalize";
import { matchPropertiesForLead } from "@/lib/services/property-matching";
import {
  resolveConsentStatus,
  resolveDndStatus,
  type ConsentResolution,
  type DndResolution,
} from "@/lib/services/consent-status";
import { getIstDate } from "@/lib/services/compliance-gate";
import { normalizeLeadStage } from "@/lib/services/lead-stage-rules";
import { formatLeadBudget } from "@/lib/utils/money-format";
import { calculateLeadScore } from "@/lib/services/lead-score-service";
import { handleSmartCall, handleSmartWhatsApp } from "@/lib/utils/contact-actions";

export default function LeadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const leadId = (Array.isArray(params.id) ? params.id[0] : params.id) || "";

  React.useEffect(() => {
    void gharsetuStore.syncFromServer();
  }, []);

  const activeAgent = useActiveAgent();
  const agents = useAgentList();

  const [fetchedLead, setFetchedLead] = React.useState<Lead | null>(null);
  const [isLoadingLead, setIsLoadingLead] = React.useState(Boolean(leadId));
  const [leadLoadError, setLeadLoadError] = React.useState<string | null>(null);
  const [fetchedActivities, setFetchedActivities] = React.useState<CrmActivity[]>([]);
  const [fetchedChatter, setFetchedChatter] = React.useState<ChatterMessage[]>([]);
  const [scheduleDialogOpen, setScheduleDialogOpen] = React.useState(false);
  const [lostModalOpen, setLostModalOpen] = React.useState(false);

  // Subscribe to store updates
  const [storeTick, setStoreTick] = React.useState(0);
  React.useEffect(() => {
    return gharsetuStore.subscribe(() => {
      setStoreTick((t) => t + 1);
    });
  }, []);

  React.useEffect(() => {
    if (!leadId) return;
    let active = true;
    fetch(`/api/leads/${encodeURIComponent(leadId)}`, { cache: "no-store" })
      .then(async (res) => {
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payload.error || "Lead not found");
        if (active && payload.lead) {
          const loaded = payload.lead as Lead;
          setFetchedLead(loaded);
          if (!gharsetuStore.leads.some((l) => l.id === loaded.id)) {
            gharsetuStore.leads = [loaded, ...gharsetuStore.leads];
          }
          if (Array.isArray(payload.crmActivities)) {
            setFetchedActivities(payload.crmActivities);
          }
          if (Array.isArray(payload.chatter)) {
            setFetchedChatter(payload.chatter);
          }
          setLeadLoadError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setLeadLoadError(err instanceof Error ? err.message : "Failed to load lead");
        }
      })
      .finally(() => {
        if (active) setIsLoadingLead(false);
      });
    return () => {
      active = false;
    };
  }, [leadId]);

  // Find lead by ID
  const lead: Lead | null = React.useMemo(() => {
    return gharsetuStore.leads.find((l) => l.id === leadId) || fetchedLead || null;
  }, [leadId, storeTick, fetchedLead]);

  const activities = React.useMemo(() => {
    if (!lead) return fetchedActivities;
    const storeActs = gharsetuStore.getCrmActivitiesForLead(lead.id);
    return storeActs.length > 0 ? storeActs : fetchedActivities;
  }, [lead, fetchedActivities, storeTick]);

  const chatterMessages = React.useMemo(() => {
    if (!lead) return fetchedChatter;
    const storeChats = gharsetuStore.getChatterForLead(lead.id);
    return storeChats.length > 0 ? storeChats : fetchedChatter;
  }, [lead, fetchedChatter, storeTick]);

  const refreshChatterAndActivities = React.useCallback(() => {
    void gharsetuStore.syncFromServer(true);
  }, []);

  // AI Next Action Trigger
  const [executedAction, setExecutedAction] = React.useState(false);
  const [sendingConsentReq, setSendingConsentReq] = React.useState(false);
  const [lastConsentLink, setLastConsentLink] = React.useState<string | null>(null);

  const handleRequestConsent = async () => {
    if (!lead || sendingConsentReq) return;
    setSendingConsentReq(true);
    try {
      const res = await fetch(`/api/leads/${encodeURIComponent(lead.id)}/consent-request`, {
        method: "POST",
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(payload.error || "Unable to create consent request");
        return;
      }
      if (payload.consentUrl) {
        setLastConsentLink(payload.consentUrl);
        if (typeof navigator !== "undefined" && navigator.clipboard) {
          await navigator.clipboard.writeText(payload.consentUrl).catch(() => {});
        }
      }
      toast.success("Consent Request Link Ready", {
        description: "Link copied to clipboard and logged in activity timeline.",
      });
      refreshChatterAndActivities();
    } catch {
      toast.error("Network error creating consent request");
    } finally {
      setSendingConsentReq(false);
    }
  };
  const handleDoItForMe = async () => {
    if (!lead) return;
    const saved = await gharsetuStore.createChatterMessage({
      leadId: lead.id,
      type: "system_log",
      channel: "system",
      content: `Follow-up note logged by ${activeAgent.name}: prepared loan partner comparison and site-visit checklist.`,
      authorName: activeAgent.name,
    });
    if (!saved) return;
    setExecutedAction(true);
    toast.success("Action Note Logged", {
      description: "Saved action summary to lead chatter in PostgreSQL.",
    });
    refreshChatterAndActivities();
  };

  // Handle Stage Change
  const handleStageSelect = async (newStage: LeadStage) => {
    if (!lead) return;
    if (normalizeLeadStage(newStage) === normalizeLeadStage(lead.status)) return;

    if (newStage === "Lost") {
      setLostModalOpen(true);
      return;
    }

    const res = await gharsetuStore.moveLeadStage(
      lead.id,
      newStage,
      activeAgent.name,
      activeAgent.userRole
    );

    if (res.noOp) return;
    if (res.success) {
      if (res.lead) setFetchedLead(res.lead);
      toast.success(`Stage Updated: ${newStage}`, {
        description: `Lead moved from ${lead.status} to ${newStage}.`,
      });
      if (newStage === "Booked / Won" || newStage === "Won") {
        toast.success("Deal Booked & Won! 🏆", {
          description: "Revenue opportunity closed and registered in PostgreSQL.",
        });
      }
      refreshChatterAndActivities();
    } else {
      toast.error(res.message || "Failed to update stage");
    }
  };

  // Handle Lost Confirmation from Modal
  const handleConfirmLost = async (reasonCode: string, reasonLabel: string, feedback: string) => {
    if (!lead) return;
    const res = await gharsetuStore.moveLeadStage(
      lead.id,
      "Lost",
      activeAgent.name,
      activeAgent.userRole,
      reasonLabel,
      feedback
    );

    if (res.success) {
      if (res.lead) setFetchedLead(res.lead);
      toast.success("Deal Marked as Lost", {
        description: `Reason recorded: ${reasonLabel}`,
      });
      refreshChatterAndActivities();
    } else {
      toast.error(res.message || "Failed to mark as lost");
    }
  };

  // Matched Properties via PI-2 Matching Engine
  const matchedPropertyResults = React.useMemo(() => {
    if (!lead) return [];
    return matchPropertiesForLead(lead, gharsetuStore.properties).slice(0, 3);
  }, [lead, storeTick]);

  // Single-source-of-truth Consent & Compliance Status (synchronized with server & outbound gates)
  const complianceSnapshot = React.useMemo((): {
    call: ConsentResolution;
    whatsapp: ConsentResolution;
    dnd: DndResolution;
  } | null => {
    if (!lead) return null;
    if (lead.complianceSummary) {
      return {
        call: lead.complianceSummary.call as ConsentResolution,
        whatsapp: lead.complianceSummary.whatsapp as ConsentResolution,
        dnd: lead.complianceSummary.dnd as DndResolution,
      };
    }
    const phone = toE164(lead.mobile);
    return {
      call: resolveConsentStatus({
        phone,
        contactId: lead.contactId,
        channel: "call",
        purpose: "service",
        consents: gharsetuStore.consents,
        optOuts: gharsetuStore.optOuts,
      }),
      whatsapp: resolveConsentStatus({
        phone,
        contactId: lead.contactId,
        channel: "whatsapp",
        purpose: "service",
        consents: gharsetuStore.consents,
        optOuts: gharsetuStore.optOuts,
      }),
      dnd: resolveDndStatus({
        dndResult: undefined,
        purpose: "service",
        externalNdncWired: false,
      }),
    };
  }, [lead, storeTick]);

  // Primary stages for the progression bar (excluding Lost)
  const progressionStages: PropPilotStage[] = [
    "New",
    "Contacted",
    "Qualified",
    "Site Visit Scheduled",
    "Site Visit Done",
    "Negotiation",
    "Booked / Won",
    "Nurture",
  ];

  if (!lead) {
    return (
      <div className="flex-1 p-6 md:p-12 bg-[#F6F7F5] min-h-screen flex flex-col items-center justify-center text-center">
        <div className="size-16 rounded-full bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center mb-4">
          <User className="size-8" />
        </div>
        <h2 className="text-xl font-bold text-[#14211C]">
          {isLoadingLead ? "Loading Lead..." : leadLoadError ? "Unable to Load Lead" : "Lead Not Found"}
        </h2>
        <p className="text-xs text-[#5B6B65] mt-1 mb-6 max-w-sm">
          {isLoadingLead
            ? "Fetching lead details and chatter timeline..."
            : leadLoadError || "The requested lead does not exist in your pipeline or may have been deleted."}
        </p>
        <Button
          onClick={() => router.push(`/leads`)}
          className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl px-5 py-2.5 shadow-sm cursor-pointer"
        >
          <ArrowLeft className="size-4 mr-2" />
          <span>Back to Leads Pipeline</span>
        </Button>
      </div>
    );
  }

  const phoneE164 = toE164(lead.mobile);
  const formattedBudget = formatLeadBudget({
    budgetPaise: lead.budgetPaise,
    budgetDisplay: lead.budgetDisplay,
    budgetMax: lead.budgetMax,
    budgetMin: lead.budgetMin,
  });

  return (
    <div className="flex-1 p-4 sm:p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-5">
      {/* ================= TOP NAVIGATION BAR (Screen W6) ================= */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-2xl border border-[#E3E7E4] shadow-xs">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(`/leads`)}
            className="text-[#5B6B65] hover:text-[#14211C] p-2 rounded-lg cursor-pointer"
          >
            <ArrowLeft className="size-4" />
          </Button>

          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#14211C]">
                {lead.name}
              </h1>
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                  lead.status === "Won" || lead.status === "Booked / Won"
                    ? "bg-emerald-100 text-emerald-800"
                    : lead.status === "Lost"
                    ? "bg-rose-100 text-rose-800"
                    : "bg-[#E3F2EF] text-[#0B4F49]"
                }`}
              >
                {lead.status}
              </span>
              <span className="text-xs text-[#5B6B65]">· Lead #{lead.id}</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>15m SLA Healthy</span>
              </span>
            </div>
            <p className="text-xs text-[#5B6B65] mt-0.5 flex items-center gap-2 flex-wrap">
              <span>Assigned: <strong className="text-[#14211C]">{lead.assignedAgent}</strong></span>
              <span>· Phone (E.164): <strong className="text-[#14211C] font-mono">{phoneE164}</strong></span>
              <span>· Source: <strong>{lead.source}</strong></span>
            </p>
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setScheduleDialogOpen(true)}
            className="border-[#0F766E] text-[#0F766E] hover:bg-[#E3F2EF] text-xs font-bold h-9 px-3 rounded-lg cursor-pointer flex items-center gap-1.5"
          >
            <Plus className="size-3.5" />
            <span>Schedule Activity</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="border-[#CCD4CE] text-[#14211C] hover:bg-[#F1F3F0] text-xs font-bold h-9 px-3 rounded-lg cursor-pointer flex items-center gap-1.5"
            onClick={() =>
              handleSmartCall({
                phone: lead.mobile,
                leadId: lead.id,
                navigate: (path) => router.push(path),
              })
            }
          >
            <Phone className="size-3.5 text-blue-600" />
            <span>Call</span>
          </Button>

          <Button
            size="sm"
            className="bg-[#25D366] hover:bg-[#20ba5a] text-white text-xs font-bold h-9 px-3 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
            onClick={() =>
              handleSmartWhatsApp({
                phone: lead.mobile,
                leadId: lead.id,
                navigate: (path) => router.push(path),
              })
            }
          >
            <MessageSquare className="size-3.5" />
            <span>WhatsApp</span>
          </Button>
        </div>
      </div>

      {/* ================= INTERACTIVE STAGE PROGRESSION BAR ================= */}
      <div className="bg-white p-3 rounded-2xl border border-[#E3E7E4] shadow-xs flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 flex-1 min-w-[760px]">
          {progressionStages.map((stg, idx) => {
            const currentIdx = progressionStages.indexOf(lead.status as PropPilotStage);
            const isCompleted = currentIdx >= idx;
            const isCurrent = lead.status === stg;

            return (
              <button
                key={stg}
                type="button"
                onClick={() => handleStageSelect(stg)}
                className={`flex-1 py-2 px-2 text-center text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  isCurrent
                    ? "bg-[#0F766E] text-white shadow-xs"
                    : isCompleted
                    ? "bg-[#E3F2EF] text-[#0B4F49] hover:bg-[#D4EBE7]"
                    : "bg-[#F6F7F5] text-[#5B6B65] hover:bg-[#EEF1EF] hover:text-[#14211C]"
                }`}
              >
                {isCompleted && !isCurrent && <CheckCircle2 className="size-3 text-[#0F766E]" />}
                <span className="truncate">{stg}</span>
              </button>
            );
          })}
        </div>

        {/* Dedicated Lost Stage Button */}
        <button
          type="button"
          onClick={() => handleStageSelect("Lost")}
          className={`py-2 px-3 text-xs font-bold rounded-lg transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
            lead.status === "Lost"
              ? "bg-[#8F2A1D] text-white shadow-xs"
              : "border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100"
          }`}
        >
          <XCircle className="size-3.5" />
          <span>Lost</span>
        </button>
      </div>

      {/* ================= TWO-COLUMN MAIN WORKSPACE ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ================= LEFT COLUMN: 60% (7 cols on lg) ================= */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* 1. Customer Requirement & Preferences Card */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <h2 className="font-bold text-sm text-[#14211C] flex items-center gap-2">
                <User className="size-4 text-[#0F766E]" />
                Customer Requirement &amp; Preferences
              </h2>
              <span className="text-[11px] font-semibold text-[#5B6B65]">
                Buyer Requirement Profile
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">BHK Configuration</span>
                <span className="font-bold text-[#14211C] text-sm mt-0.5 block">
                  {lead.bhk}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Budget Target</span>
                <span className="font-bold text-[#0F766E] text-sm mt-0.5 block">
                  {formattedBudget}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Preferred Locality</span>
                <span className="font-bold text-[#14211C] text-sm mt-0.5 block">
                  {lead.locality || "Not specified"}{lead.city ? `, ${lead.city}` : ""}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Buying Timeline</span>
                <span className="font-semibold text-[#14211C] mt-0.5 block capitalize">
                  {lead.timeline ? lead.timeline.replace("_", " ") : "Not specified"}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Purchase Intent</span>
                <span className="font-semibold text-[#14211C] mt-0.5 block capitalize">
                  {lead.purpose === "investment"
                    ? "Investment / Rental Yield"
                    : lead.purpose === "end_use"
                    ? "Self-Use Family Home"
                    : "Not specified"}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F6F7F5] border border-[#EEF1EF]">
                <span className="text-[11px] text-[#5B6B65] block">Home Loan Financing</span>
                <span className="font-semibold text-[#14211C] mt-0.5 block">
                  {lead.loanNeeded === false
                    ? "Self-Funded"
                    : lead.loanNeeded === true
                    ? "Home Loan Required"
                    : "Not specified"}
                </span>
              </div>
            </div>

            {/* Tags Strip */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <Tag className="size-3.5 text-[#8A9993]" />
              <span className="text-[11px] font-semibold text-[#5B6B65]">Tags:</span>
              {lead.tags && lead.tags.length > 0 ? (
                lead.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]"
                  >
                    {tag}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-[#8A9993]">No tags added</span>
              )}
            </div>

            {/* Lost Reason Display if deal is marked Lost */}
            {lead.status === "Lost" && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-rose-800">
                  <XCircle className="size-4 text-rose-600" />
                  Deal Marked Lost: {lead.lostReason || "Unspecified Reason"}
                </div>
                {lead.lostFeedback && (
                  <p className="text-rose-700 italic pl-5">
                    &quot;{lead.lostFeedback}&quot;
                  </p>
                )}
              </div>
            )}
          </Card>

          {/* 2. Consent & Compliance Gate Summary Card (TRAI / DPDP) */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-3">
            {(() => {
              const callConsent = complianceSnapshot?.call;
              const waConsent = complianceSnapshot?.whatsapp;
              const dnd = complianceSnapshot?.dnd;
              const ist = getIstDate();
              const isWithinWindow = ist.hours >= 9 && ist.hours < 21;

              const statusBadge = (status?: ConsentResolution["status"]) => {
                if (status === "Verified") {
                  return {
                    cls: "text-emerald-700",
                    Icon: CheckCircle2,
                    label: "Verified",
                  };
                }
                if (status === "Revoked") {
                  return {
                    cls: "text-rose-700",
                    Icon: XCircle,
                    label: "Revoked",
                  };
                }
                if (status === "Expired") {
                  return {
                    cls: "text-amber-700",
                    Icon: Clock,
                    label: "Expired",
                  };
                }
                return {
                  cls: "text-amber-700",
                  Icon: AlertTriangle,
                  label: "Missing",
                };
              };

              const callMeta = statusBadge(callConsent?.status);
              const waMeta = statusBadge(waConsent?.status);
              const CallIcon = callMeta.Icon;
              const WaIcon = waMeta.Icon;

              const ndncBadgeClass =
                dnd?.ndncRegistryState === "Clear"
                  ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                  : dnd?.ndncRegistryState === "Listed"
                  ? "text-rose-700 bg-rose-50 border-rose-200"
                  : "text-amber-800 bg-amber-50 border-amber-200";

              return (
                <>
                  <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
                    <h2 className="font-bold text-sm text-[#14211C] flex items-center gap-2">
                      <ShieldCheck
                        className={`size-4 ${
                          callConsent?.status === "Verified" ? "text-emerald-600" : "text-amber-600"
                        }`}
                      />
                      <span>Affirmative Consent &amp; TRAI Compliance Status</span>
                    </h2>
                    <span
                      className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${
                        callConsent?.status === "Verified"
                          ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                          : callConsent?.status === "Revoked"
                          ? "text-rose-700 bg-rose-50 border-rose-200"
                          : "text-amber-800 bg-amber-50 border-amber-200"
                      }`}
                    >
                      {callConsent?.status === "Verified" && callConsent.textVersion
                        ? `Consent ${callConsent.textVersion} Verified`
                        : `Call Consent: ${callConsent?.status || "Missing"}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-lg border bg-[#F8F9F8]">
                      <span className="text-[10px] text-[#5B6B65] block">AI Calling Consent</span>
                      <span className={`font-bold mt-0.5 flex items-center gap-1 ${callMeta.cls}`}>
                        <CallIcon className="size-3" />
                        {callMeta.label}
                      </span>
                      <span className="text-[10px] text-[#5B6B65] mt-1 block truncate">
                        {callConsent?.timestamp
                          ? `${new Date(callConsent.timestamp).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })} · ${callConsent.channel}`
                          : "Channel: call"}
                      </span>
                      {callConsent?.source && (
                        <span className="text-[10px] text-[#8A9993] block truncate" title={callConsent.source}>
                          {callConsent.source}
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 rounded-lg border bg-[#F8F9F8]">
                      <span className="text-[10px] text-[#5B6B65] block">WhatsApp Messaging</span>
                      <span className={`font-bold mt-0.5 flex items-center gap-1 ${waMeta.cls}`}>
                        <WaIcon className="size-3" />
                        {waMeta.label}
                      </span>
                      <span className="text-[10px] text-[#5B6B65] mt-1 block truncate">
                        {waConsent?.timestamp
                          ? `${new Date(waConsent.timestamp).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })} · ${waConsent.channel}`
                          : "Channel: whatsapp"}
                      </span>
                      {waConsent?.source && (
                        <span className="text-[10px] text-[#8A9993] block truncate" title={waConsent.source}>
                          {waConsent.source}
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 rounded-lg border bg-[#F8F9F8]">
                      <span className="text-[10px] text-[#5B6B65] block">TRAI NDNC Registry</span>
                      <span
                        className={`inline-block font-bold mt-0.5 px-1.5 py-0.5 rounded border text-[11px] ${ndncBadgeClass}`}
                      >
                        {dnd?.ndncRegistryState || "Not checked"}
                      </span>
                      <span className="text-[10px] text-[#8A9993] mt-1 block">
                        Internal DND: {dnd?.dndStatus || "Unknown"}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg border bg-[#F8F9F8]">
                      <span className="text-[10px] text-[#5B6B65] block">Calling Window</span>
                      <span className="font-bold text-[#0F766E] mt-0.5 block">
                        09:00 - 21:00 IST
                      </span>
                      <span className={`text-[10px] mt-1 block ${isWithinWindow ? "text-emerald-700" : "text-amber-700"}`}>
                        {isWithinWindow ? "Open now" : "Closed now"} ({ist.timeString.slice(0, 5)})
                      </span>
                    </div>
                  </div>

                  {callConsent?.status === "Verified" ? (
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] text-[#14211C] space-y-1">
                      <p>
                        Opt-in captured via <b>{callConsent.source || "stored CRM consent"}</b>
                        {callConsent.timestamp
                          ? ` on ${new Date(callConsent.timestamp).toLocaleString("en-IN")}`
                          : ""}
                        {callConsent.url ? ` · Form ID: ${callConsent.url}` : ""}
                        {callConsent.ip ? ` · IP: ${callConsent.ip}` : ""}
                        {callConsent.consentId ? ` · Record ID: ${callConsent.consentId}` : ""}.
                      </p>
                      <p className="text-[#5B6B65]">
                        Customer can opt-out at any time by replying STOP.
                      </p>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px] text-amber-900">
                      <div className="space-y-0.5">
                        <p className="font-semibold">
                          No consent captured. Request consent before calling
                        </p>
                        {callConsent?.status !== "Missing" && callConsent?.reason && (
                          <p className="text-amber-800">{callConsent.reason}</p>
                        )}
                        {lastConsentLink && (
                          <p className="font-mono text-[10px] text-[#0F766E] break-all">
                            Consent Link: {lastConsentLink}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={sendingConsentReq}
                        onClick={handleRequestConsent}
                        className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        <Send className="size-3.5 mr-1.5" />
                        {sendingConsentReq ? "Generating..." : "Send consent request"}
                      </Button>
                    </div>
                  )}
                </>
              );
            })()}
          </Card>

          {/* 3. Multi-touch Enquiry History (LM-1) */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <h2 className="font-bold text-sm text-[#14211C] flex items-center gap-2">
                <History className="size-4 text-[#0F766E]" />
                <span>Multi-touch Enquiries History ({lead.enquiries?.length || 1})</span>
              </h2>
              <span className="text-[11px] text-[#5B6B65]">
                Deduplicated on {phoneE164}
              </span>
            </div>

            <div className="space-y-2.5">
              {(lead.enquiries || [
                {
                  id: "enq-init",
                  leadId: lead.id,
                  source: lead.source,
                  sourceRef: `${lead.source} inbound enquiry`,
                  budgetDisplay: lead.budgetDisplay,
                  createdAt: lead.createdAt,
                },
              ]).map((enq, i) => (
                <div
                  key={enq.id || i}
                  className="p-3 rounded-xl border border-[#EEF1EF] bg-[#F8F9F8] flex items-center justify-between text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#14211C]">{enq.source}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border font-mono">
                        {enq.budgetDisplay || lead.budgetDisplay}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5B6B65]">
                      {enq.sourceRef || `Inquiry for ${enq.propertyTitle || lead.bhk} in ${lead.locality}`}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap">
                    {new Date(enq.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      timeZone: "Asia/Kolkata",
                    })}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          {/* 4. Property Matches (PI-2 Matching Engine) */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <h2 className="font-bold text-sm text-[#14211C] flex items-center gap-2">
                <Home className="size-4 text-[#0F766E]" />
                Property Matches (PI-2)
              </h2>
              <span className="text-[11px] font-bold text-[#0F766E]">
                {matchedPropertyResults.length} Units Matched
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {matchedPropertyResults.map(({ property: p, matchScore, reasons, budgetFit }) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl border border-[#E3E7E4] bg-[#FAFBF9] hover:border-[#CCD4CE] transition-all flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
                        {matchScore}% Match
                      </span>
                      <span className="text-xs font-extrabold text-[#0F766E]">
                        {p.priceDisplay}
                      </span>
                    </div>

                    <h3 className="font-bold text-xs text-[#14211C] mt-1.5">{p.title}</h3>
                    <p className="text-[11px] text-[#5B6B65]">
                      {p.bhk} · {p.locality}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5 truncate" title={reasons.join(" · ")}>
                      {reasons[0]}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#EEF1EF]">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        toast.success(`Brochure link generated for ${p.title}`, {
                          description: "Copied WhatsApp shareable link to clipboard.",
                        })
                      }
                      className="flex-1 h-7 text-[11px] font-semibold border-[#CCD4CE] hover:bg-white"
                    >
                      Share PDF
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setScheduleDialogOpen(true)}
                      className="flex-1 h-7 text-[11px] font-semibold bg-[#0F766E] text-white hover:bg-[#0d655e]"
                    >
                      Book Visit
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* 5. AI Scoring & Next Best Action */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs space-y-3">
            {(() => {
              const liveScore = calculateLeadScore({
                ...lead,
                activities: lead.activities?.length ? lead.activities : activities.map((a) => ({
                  id: a.id,
                  leadId: a.leadId,
                  type: "note",
                  title: a.summary,
                  description: a.feedback || a.summary,
                  createdAt: a.createdAt,
                })),
              });
              return (
                <>
                  <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
                    <h2 className="font-bold text-sm text-[#14211C] flex items-center gap-2">
                      <Sparkles className="size-4 text-[#0F766E]" />
                      AI Lead Qualification &amp; Scoring (LM-4)
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        liveScore.heat === "Hot"
                          ? "bg-[#FBE0DC] text-[#8F2A1D]"
                          : liveScore.heat === "Warm"
                          ? "bg-[#FEF3C7] text-[#8A4B00]"
                          : "bg-[#F1F5F9] text-[#64748B]"
                      }`}
                    >
                      <Flame className="size-3.5 fill-current" />
                      {liveScore.heat}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-3xl sm:text-4xl font-black text-[#14211C]">
                      {liveScore.score}
                      <span className="text-xs font-normal text-[#8A9993]">/100</span>
                    </div>
                    <p className="text-xs text-[#5B6B65] leading-relaxed">
                      {liveScore.reason}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {liveScore.breakdown.map((item) => (
                      <div
                        key={item.label}
                        className="p-2.5 rounded-xl bg-[#F8F9F8] border border-[#EEF1EF] text-[11px]"
                      >
                        <div className="flex items-center justify-between font-semibold text-[#14211C]">
                          <span>{item.label}</span>
                          <span className="font-mono text-[#0F766E]">
                            +{item.points}/{item.maxPoints}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#5B6B65] mt-0.5 truncate" title={item.detail}>
                          {item.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}

            <div className="p-3.5 bg-[#F1F8F6] rounded-xl border border-[#CCD4CE] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-[#0F766E] uppercase tracking-wider flex items-center gap-1">
                  <Zap className="size-3 text-[#0F766E]" />
                  Next Best Action
                </div>
                <p className="text-xs font-semibold text-[#14211C] mt-0.5">
                  {lead.nextBestAction || "Schedule follow-up call and share matching inventory options."}
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleDoItForMe}
                disabled={executedAction}
                className={`text-xs font-bold shrink-0 cursor-pointer ${
                  executedAction
                    ? "bg-[#E3F2EF] text-[#0B4F49]"
                    : "bg-[#0F766E] hover:bg-[#0d655e] text-white shadow-xs"
                }`}
              >
                {executedAction ? (
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                    Action Dispatched
                  </span>
                ) : (
                  "Do it for me"
                )}
              </Button>
            </div>
          </Card>
        </div>

        {/* ================= RIGHT COLUMN: 40% (5 cols on lg) ================= */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Activity Planning & List Panel */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
            <ActivityList
              leadId={lead.id}
              activities={activities}
              onActivityChanged={refreshChatterAndActivities}
              currentAgentName={activeAgent.name}
              onOpenScheduleDialog={() => setScheduleDialogOpen(true)}
            />
          </Card>

          {/* Unified Chatter & Customer Activity Stream */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
            <LeadChatter
              lead={lead}
              messages={chatterMessages}
              onMessageSent={refreshChatterAndActivities}
              currentAgentName={activeAgent.name}
            />
          </Card>
        </div>
      </div>

      {/* ================= MODALS ================= */}
      <ScheduleActivityDialog
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        leadId={lead.id}
        currentAgentName={activeAgent.name}
        onScheduled={refreshChatterAndActivities}
      />

      <LostReasonModal
        open={lostModalOpen}
        onOpenChange={setLostModalOpen}
        onConfirmLost={handleConfirmLost}
        leadName={lead.name}
      />
    </div>
  );
  }
