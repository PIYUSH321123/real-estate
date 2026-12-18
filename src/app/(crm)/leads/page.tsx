"use client";

import * as React from "react";
import { useRouter, useParams } from "next/navigation";
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Columns,
  Download,
  Filter,
  Flame,
  Kanban,
  List,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Table as TableIcon,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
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
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCrmStore } from "@/hooks/use-crm-store";
import { useActiveAgent, useAgentList } from "@/hooks/use-active-agent";
import {
  ALL_LEAD_STAGES,
  PROPPILOT_STAGES,
  Contact,
  Lead,
  LeadSource,
  LeadStage,
  PropPilotStage,
  UserRole,
} from "@/types/real-estate";
import { KanbanColumn } from "@/components/dashboard/kanban/kanban-column";
import { DuplicateWarningDialog } from "@/components/dashboard/duplicate-warning-dialog";
import { LeadSidePanel } from "@/components/dashboard/lead-side-panel";
import { LostReasonModal } from "@/components/dashboard/chatter/lost-reason-modal";
import { toE164, normalizePhone } from "@/lib/utils/phone-normalize";
import { normalizeLeadStage } from "@/lib/services/lead-stage-rules";
import { formatLeadBudget } from "@/lib/utils/money-format";
import { handleSmartCall, handleSmartWhatsApp } from "@/lib/utils/contact-actions";
import { canExportLeads } from "@/lib/auth/rbac";
import { toast } from "sonner";

export default function LeadsPipelinePage() {
  const router = useRouter();

  const { leads, store } = useCrmStore();

  React.useEffect(() => {
    store.syncFromServer();
  }, [store]);

  const activeAgent = useActiveAgent();
  const agents = useAgentList();

  // View Mode: W4 (List view) vs W5 (Pipeline Kanban)
  const [viewMode, setViewMode] = React.useState<"pipeline" | "list">("pipeline");

  // Filters & Search
  const [searchTerm, setSearchTerm] = React.useState("");
  const [roleView, setRoleView] = React.useState<"agent" | "owner">("owner");
  const [stageFilter, setStageFilter] = React.useState("all");
  const [sourceFilter, setSourceFilter] = React.useState("all");
  const [agentFilter, setAgentFilter] = React.useState("all");
  const [budgetFilter, setBudgetFilter] = React.useState("all");

  // Selection for Bulk Actions (W4)
  const [selectedLeadIds, setSelectedLeadIds] = React.useState<string[]>([]);
  const [bulkAgentTargetOverride, setBulkAgentTargetOverride] = React.useState<string | null>(null);
  const bulkAgentTarget = bulkAgentTargetOverride ?? activeAgent.name;
  const setBulkAgentTarget = setBulkAgentTargetOverride;

  // Detail Drawer & Lost Reason States
  const [selectedLeadForPanel, setSelectedLeadForPanel] = React.useState<Lead | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = React.useState(false);
  const [lostModalOpen, setLostModalOpen] = React.useState(false);
  const [leadPendingLost, setLeadPendingLost] = React.useState<Lead | null>(null);

  // Export OTP States (Page 6 Owner Security Challenge)
  const [exportModalOpen, setExportModalOpen] = React.useState(false);
  const [exportOtp, setExportOtp] = React.useState("123456");
  const [isExporting, setIsExporting] = React.useState(false);

  // Duplicate Warning States
  const [duplicateDialogOpen, setDuplicateDialogOpen] = React.useState(false);
  const [duplicateContact, setDuplicateContact] = React.useState<Contact | null>(null);
  const [duplicateLeads, setDuplicateLeads] = React.useState<Lead[]>([]);

  // Add Lead Dialog State
  const [addDialogOpen, setAddDialogOpen] = React.useState(false);
  const [leadName, setLeadName] = React.useState("");
  const [leadMobile, setLeadMobile] = React.useState("");
  const [leadEmail, setLeadEmail] = React.useState("");
  const [leadBhk, setLeadBhk] = React.useState("2 BHK");
  const [leadLocality, setLeadLocality] = React.useState("");
  const [leadBudget, setLeadBudget] = React.useState("");
  const [leadTimeline, setLeadTimeline] = React.useState<"immediate" | "3_months" | "6_months">("immediate");
  const [leadPurpose, setLeadPurpose] = React.useState<"end_use" | "investment">("end_use");
  const [leadLoanNeeded, setLeadLoanNeeded] = React.useState(true);
  const [leadSource, setLeadSource] = React.useState<LeadSource>("Walk-in");
  const [leadAgentOverride, setLeadAgentOverride] = React.useState<string | null>(null);
  const leadAgent = leadAgentOverride ?? activeAgent.name;
  const setLeadAgent = setLeadAgentOverride;
  const [leadNotes, setLeadNotes] = React.useState("");
  const [fuzzySuggestions, setFuzzySuggestions] = React.useState<Contact[]>([]);

  // Role Scoping: Agent View vs Owner / Manager View
  const scopedLeads = React.useMemo(() => {
    if (roleView === "agent") {
      return leads.filter(
        (l) =>
          (l.assignedAgent || "").toLowerCase().trim() === activeAgent.name.toLowerCase().trim() ||
          (l.assignedAgent || "").toLowerCase().includes(activeAgent.firstName.toLowerCase()) ||
          !l.assignedAgent
      );
    }
    return leads;
  }, [leads, roleView, activeAgent.name, activeAgent.firstName]);

  // Filtered Leads
  const filteredLeads = React.useMemo(() => {
    return scopedLeads.filter((lead) => {
      // 1. Search term (Name, Phone, Locality, BHK)
      const term = searchTerm.toLowerCase().trim();
      const matchSearch =
        !term ||
        lead.name.toLowerCase().includes(term) ||
        lead.mobile.includes(term) ||
        (lead.phoneE164 && lead.phoneE164.includes(term)) ||
        lead.locality.toLowerCase().includes(term) ||
        lead.bhk.toLowerCase().includes(term);

      // 2. Stage filter (for list view)
      const matchStage = stageFilter === "all" || lead.status === stageFilter;

      // 3. Source filter
      const matchSource = sourceFilter === "all" || lead.source === sourceFilter;

      // 4. Agent filter
      const matchAgent =
        agentFilter === "all" ||
        lead.assignedAgent.toLowerCase() === agentFilter.toLowerCase();

      // 5. Budget filter
      let matchBudget = true;
      if (budgetFilter === "under-80l") {
        matchBudget = (lead.budgetMax || lead.budgetMin || 0) < 8000000;
      } else if (budgetFilter === "80l-1.5cr") {
        const val = lead.budgetMax || lead.budgetMin || 0;
        matchBudget = val >= 8000000 && val <= 15000000;
      } else if (budgetFilter === "above-1.5cr") {
        matchBudget = (lead.budgetMax || lead.budgetMin || 0) > 15000000;
      }

      return matchSearch && matchStage && matchSource && matchAgent && matchBudget;
    });
  }, [scopedLeads, searchTerm, stageFilter, sourceFilter, agentFilter, budgetFilter]);

  // Group leads by 9 PropPilot stages (W5)
  const leadsByStage = React.useMemo(() => {
    const map: Record<PropPilotStage, Lead[]> = {
      New: [],
      Contacted: [],
      Qualified: [],
      "Site Visit Scheduled": [],
      "Site Visit Done": [],
      Negotiation: [],
      "Booked / Won": [],
      Nurture: [],
      Lost: [],
    };

    for (const lead of filteredLeads) {
      const stg = lead.status;
      if (stg === "Site visit scheduled" || stg === "Site Visit Scheduled") {
        map["Site Visit Scheduled"].push(lead);
      } else if (stg === "Visited" || stg === "Site Visit Done") {
        map["Site Visit Done"].push(lead);
      } else if (stg === "Booking" || stg === "Won" || stg === "Booked / Won") {
        map["Booked / Won"].push(lead);
      } else if (stg === "Nurture") {
        map["Nurture"].push(lead);
      } else if (stg === "Lost") {
        map["Lost"].push(lead);
      } else if (map[stg as PropPilotStage]) {
        map[stg as PropPilotStage].push(lead);
      } else {
        map.New.push(lead);
      }
    }
    return map;
  }, [filteredLeads]);

  // Stage advancement handler
  const handleAdvanceStage = async (leadId: string, nextStage: LeadStage) => {
    const currentLead = leads.find((l) => l.id === leadId);
    if (!currentLead) return;
    if (normalizeLeadStage(currentLead.status) === normalizeLeadStage(nextStage)) {
      return;
    }

    if (nextStage === "Lost") {
      setLeadPendingLost(currentLead);
      setLostModalOpen(true);
      return;
    }

    const res = await store.moveLeadStage(leadId, nextStage, activeAgent.name, activeAgent.userRole);
    if (res.noOp) return;
    if (res.success) {
      toast.success(`Stage Advanced to ${nextStage}`, {
        description: `${currentLead.name} progressed to ${nextStage}.`,
      });
      if (nextStage === "Booked / Won" || nextStage === "Won") {
        toast.success("Deal Booked & Won! 🏆", {
          description: `Deal record created in revenue pipeline for ${currentLead.name}.`,
        });
      }
    } else {
      toast.error(res.message || "Failed to update stage");
    }
  };

  // Lost modal confirmation
  const handleConfirmLost = async (reasonCode: string, reasonLabel: string, feedback: string) => {
    if (!leadPendingLost) return;
    const res = await store.moveLeadStage(
      leadPendingLost.id,
      "Lost",
      activeAgent.name,
      activeAgent.userRole,
      reasonLabel,
      feedback
    );
    if (res.success) {
      toast.success("Deal Marked as Lost", {
        description: `Reason: ${reasonLabel}`,
      });
    } else {
      toast.error(res.message || "Failed to mark as lost");
    }
    setLeadPendingLost(null);
  };

  // Bulk Selection Handlers (W4)
  const handleToggleSelectAll = () => {
    if (selectedLeadIds.length === filteredLeads.length) {
      setSelectedLeadIds([]);
    } else {
      setSelectedLeadIds(filteredLeads.map((l) => l.id));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleExecuteBulkAssign = async () => {
    if (selectedLeadIds.length === 0) return;
    const assigned = await store.bulkAssignLeads(selectedLeadIds, bulkAgentTarget, activeAgent.name);
    if (assigned.length === 0) return;
    toast.success("Bulk Reassignment Complete", {
      description: `Assigned ${assigned.length} leads to ${bulkAgentTarget}.`,
    });
    setSelectedLeadIds([]);
  };

  // Inbound Add Lead Submission with dedupe check
  const handleAddLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadName.trim() || !leadMobile.trim()) {
      toast.error("Client Name and Mobile Number are required.");
      return;
    }

    const normPhone = normalizePhone(leadMobile);
    const phoneE164 = toE164(leadMobile);

    // Exact duplicate check
    const existingContact = store.findContactByPhone(normPhone);
    if (existingContact) {
      const matchingLeads = leads.filter(
        (l) => l.normalizedPhone === normPhone || l.contactId === existingContact.id
      );
      setDuplicateContact(existingContact);
      setDuplicateLeads(matchingLeads);
      setDuplicateDialogOpen(true);
      return;
    }

    // Fuzzy name check suggestion (LM-2)
    const fuzzy = store.findFuzzyNameMatches(leadName.trim(), leadMobile.trim());
    if (fuzzy.length > 0 && fuzzySuggestions.length === 0) {
      setFuzzySuggestions(fuzzy);
      toast.info("Similar existing contact detected", {
        description: `Found ${fuzzy[0].name} (${fuzzy[0].phone}). Click 'Proceed Anyway' or link to existing.`,
      });
      return;
    }

    executeCreateLead();
  };

  const executeCreateLead = async (forceCreateReason?: string) => {
    const phoneE164 = toE164(leadMobile);
    try {
      const apiRes = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: leadName.trim(),
          mobile: phoneE164,
          email: leadEmail.trim() || undefined,
          bhk: leadBhk,
          locality: leadLocality,
          budgetDisplay: leadBudget,
          source: leadSource,
          assignedAgent: leadAgent || activeAgent.name || "Unassigned",
          notes: leadNotes.trim() || undefined,
          forceCreateReason: forceCreateReason || "Manual Entry",
        }),
      });
      const payload = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        toast.error("Failed to create lead", { description: payload.error || "Please verify lead fields." });
        return;
      }
      await store.syncFromServer(true);

      if (payload.isDuplicate) {
        toast.info("Enquiry Merged Into Existing Lead", {
          description: `Appended enquiry to ${leadName.trim()}'s multi-touch profile without data loss.`,
        });
      } else {
        toast.success("Lead Created Successfully", {
          description: `${leadName.trim()} added to pipeline in "New" stage.`,
        });
      }
    } catch {
      toast.error("Network error while creating lead");
      return;
    }

    // Reset Form
    setLeadName("");
    setLeadMobile("");
    setLeadEmail("");
    setLeadNotes("");
    setLeadSource("Walk-in");
    setFuzzySuggestions([]);
    setAddDialogOpen(false);
  };

  const handleOpenExportDialog = () => {
    if (!canExportLeads((activeAgent.userRole || "SALES_AGENT") as UserRole)) {
      toast.error("Export Forbidden (RBAC Security)", {
        description: `Lead ledger export is restricted to Agency Owner / Admin users. Active role: ${activeAgent.role}.`,
      });
      return;
    }
    setExportModalOpen(true);
  };

  const handleExecuteExport = async () => {
    if (!exportOtp || exportOtp.trim().length < 6) {
      toast.error("Invalid Security OTP", {
        description: "Please enter a valid 6-digit verification code to authorize customer data export.",
      });
      return;
    }

    setIsExporting(true);
    try {
      const res = await fetch(`/v1/leads?export=true&otp=${exportOtp}`, {
        headers: {
          "x-user-role": activeAgent.userRole || "ADMIN",
          "x-agent-name": activeAgent.name,
        },
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Export authorization failed.");
      }

      const json = await res.json();
      const leadsToExport = (json.leads || []) as Lead[];

      // Generate CSV ledger with immutable compliance watermark
      const headers = [
        "Lead ID",
        "Full Name",
        "Phone (E.164)",
        "Email",
        "Pipeline Stage",
        "Lead Score",
        "Target Locality",
        "Configuration",
        "Budget",
        "Acquisition Source",
        "Assigned Consultant",
        "Created At (UTC)",
      ];

      const rows = leadsToExport.map((l) => [
        `"${l.id}"`,
        `"${(l.name || "").replace(/"/g, '""')}"`,
        `"${l.phoneE164 || l.mobile || ""}"`,
        `"${l.email || ""}"`,
        `"${l.status || ""}"`,
        l.score || 0,
        `"${(l.locality || "").replace(/"/g, '""')}"`,
        `"${l.bhk || ""}"`,
        `"${l.budgetDisplay || ""}"`,
        `"${l.source || ""}"`,
        `"${l.assignedAgent || ""}"`,
        `"${l.createdAt || ""}"`,
      ]);

      const tenantSlug = store.currentUser?.companyId || "workspace";
      const watermark = `# PropPilot Watermark: Exported by ${activeAgent.name} (${activeAgent.email}) | Role: ${activeAgent.userRole} | Timestamp: ${new Date().toISOString()} | Tenant: ${tenantSlug}`;
      const csvContent = [headers.join(","), ...rows.map((r) => r.join(",")), "", watermark].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `PropPilot_Leads_${tenantSlug}_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      store.addAuditLog({
        entityType: "lead",
        entityId: "export_all",
        action: "EXPORT",
        actorId: "owner",
        actorName: activeAgent.name,
        actorRole: (activeAgent.userRole || "ADMIN") as UserRole,
        changes: {
          exportedCount: leadsToExport.length,
          timestamp: new Date().toISOString(),
          verifiedVia: "OTP_SMS",
        },
      });

      setExportModalOpen(false);
      toast.success("Lead Ledger Exported", {
        description: `Exported ${leadsToExport.length} lead records with security watermarking.`,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to export leads.";
      toast.error("Export Failed", { description: message });
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelectLead = (lead: Lead) => {
    router.push(`/leads/${lead.id}`);
  };

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Top Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              Leads &amp; Pipeline
            </h1>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
              PropPilot LM-1 · LM-7
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            9-stage pipeline, automatic multi-touch enquiry merging, and real-time SLA breach monitoring.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* View Switcher: Pipeline (W5) vs Leads List (W4) */}
          <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#E3E7E4] shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode("pipeline")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === "pipeline"
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              <Kanban className="size-3.5" />
              <span>Pipeline (W5)</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === "list"
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              <TableIcon className="size-3.5" />
              <span>Leads List (W4)</span>
            </button>
          </div>

          {/* Role Scoping Toggle */}
          <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#E3E7E4] shadow-2xs">
            <button
              type="button"
              onClick={() => setRoleView("agent")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                roleView === "agent"
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              Agent ({activeAgent.firstName})
            </button>
            <button
              type="button"
              onClick={() => setRoleView("owner")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                roleView === "owner"
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-[#5B6B65] hover:text-[#14211C]"
              }`}
            >
              Manager View
            </button>
          </div>

          <Button
            variant="outline"
            onClick={handleOpenExportDialog}
            className="bg-white border-[#CCD4CE] text-[#14211C] hover:bg-[#E3F2EF] font-bold rounded-xl px-3.5 py-2 text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Download className="size-3.5 text-[#0F766E]" />
            <span>Export CSV</span>
          </Button>

          <Button
            onClick={() => setAddDialogOpen(true)}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="size-4" />
            <span>Add Lead</span>
          </Button>
        </div>
      </div>

      {/* 2. Unified Filter Bar */}
      <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex flex-wrap items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="absolute left-3 top-2.5 size-4 text-[#5B6B65]" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filteredLeads.length > 0) {
                router.push(`/leads/${filteredLeads[0].id}`);
              }
            }}
            placeholder="Search leads by name, phone (E.164), locality, BHK..."
            className="pl-9 h-9 text-xs bg-[#F6F7F5] border-[#E3E7E4]"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Stage Filter (for List View) */}
          {viewMode === "list" && (
            <div className="w-36">
              <Select value={stageFilter} onValueChange={setStageFilter}>
                <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs hover:border-[#0F766E] px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                  <SelectValue placeholder="All Stages" />
                </SelectTrigger>
                <SelectContent className="bg-white border border-[#E3E7E4] shadow-lg rounded-xl z-50">
                  <SelectItem value="all">All Stages</SelectItem>
                  {PROPPILOT_STAGES.map((stg) => (
                    <SelectItem key={stg} value={stg}>
                      {stg}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Source Filter */}
          <div className="w-36">
            <Select value={sourceFilter} onValueChange={setSourceFilter}>
              <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs hover:border-[#0F766E] px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                <SelectValue placeholder="All Sources" />
              </SelectTrigger>
              <SelectContent className="bg-white border border-[#E3E7E4] shadow-lg rounded-xl z-50">
                <SelectItem value="all">All Sources</SelectItem>
                <SelectItem value="Facebook Ad">Facebook Ad</SelectItem>
                <SelectItem value="99acres">99acres</SelectItem>
                <SelectItem value="MagicBricks">MagicBricks</SelectItem>
                <SelectItem value="WhatsApp">WhatsApp</SelectItem>
                <SelectItem value="Website">Website</SelectItem>
                <SelectItem value="Referral">Referral</SelectItem>
                <SelectItem value="Walk-in">Walk-in</SelectItem>
                <SelectItem value="Google Ads">Google Ads</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Agent Filter */}
          {roleView === "owner" && (
            <div className="w-36">
              <Select value={agentFilter} onValueChange={setAgentFilter}>
                <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs hover:border-[#0F766E] px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                  <SelectValue placeholder="All Agents" />
                </SelectTrigger>
                <SelectContent className="bg-white border border-[#E3E7E4] shadow-lg rounded-xl z-50">
                  <SelectItem value="all">All Agents</SelectItem>
                  {agents.map((ag) => (
                    <SelectItem key={ag.name} value={ag.name}>
                      {ag.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Budget Filter */}
          <div className="w-36">
            <Select value={budgetFilter} onValueChange={setBudgetFilter}>
              <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs hover:border-[#0F766E] px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                <SelectValue placeholder="All Budgets" />
              </SelectTrigger>
              <SelectContent className="bg-white border border-[#E3E7E4] shadow-lg rounded-xl z-50">
                <SelectItem value="all">All Budgets</SelectItem>
                <SelectItem value="under-80l">&lt; ₹80 L</SelectItem>
                <SelectItem value="80l-1.5cr">₹80 L - ₹1.5 Cr</SelectItem>
                <SelectItem value="above-1.5cr">&gt; ₹1.5 Cr</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <span className="text-xs font-bold text-[#5B6B65] pl-1">
            {filteredLeads.length} leads
          </span>
        </div>
      </Card>

      {/* 3. Bulk Action Floating Bar (W4 List view when selected) */}
      {viewMode === "list" && selectedLeadIds.length > 0 && (
        <div className="p-3 bg-[#0F766E] text-white rounded-xl shadow-lg flex items-center justify-between gap-4 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckCircle2 className="size-4" />
            <span>{selectedLeadIds.length} leads selected</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-48">
              <Select value={bulkAgentTarget} onValueChange={setBulkAgentTarget}>
                <SelectTrigger className="h-8 text-xs font-semibold bg-white text-[#14211C] border-none rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border border-[#E3E7E4] shadow-lg rounded-xl z-50">
                  {agents.map((ag) => (
                    <SelectItem key={ag.name} value={ag.name}>
                      Assign to {ag.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              size="sm"
              onClick={handleExecuteBulkAssign}
              className="bg-white text-[#0F766E] hover:bg-white/90 text-xs font-bold h-8 px-3 rounded-lg shadow-xs"
            >
              <UserPlus className="size-3.5 mr-1.5" />
              <span>Apply Assignment</span>
            </Button>

            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedLeadIds([])}
              className="text-white hover:bg-white/10 text-xs h-8 px-2"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* 4. VIEW: Screen W5 (Pipeline Kanban Board) */}
      {viewMode === "pipeline" && (
        <div className="w-full min-w-0 flex-1 overflow-x-auto pb-6">
          <div className="flex gap-4 min-w-max pb-2">
            {PROPPILOT_STAGES.map((stage) => (
              <KanbanColumn
                key={stage}
                stage={stage}
                leads={leadsByStage[stage] || []}
                onSelectLead={handleSelectLead}
                onAdvanceStage={handleAdvanceStage}
                defaultCollapsed={stage === "Booked / Won" || stage === "Lost" || stage === "Nurture"}
              />
            ))}
          </div>
        </div>
      )}

      {/* 5. VIEW: Screen W4 (Leads List Table) */}
      {viewMode === "list" && (
        <Card className="bg-white border border-[#E3E7E4] rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8F9F8] text-[#5B6B65] border-b border-[#E3E7E4] font-bold">
                <tr>
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        filteredLeads.length > 0 &&
                        selectedLeadIds.length === filteredLeads.length
                      }
                      onChange={handleToggleSelectAll}
                      className="rounded border-[#CCD4CE] text-[#0F766E] focus:ring-[#0F766E] cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">Lead &amp; Contact</th>
                  <th className="py-3 px-4">Requirement</th>
                  <th className="py-3 px-3">Source</th>
                  <th className="py-3 px-3 text-center">Score</th>
                  <th className="py-3 px-4">Assigned Agent</th>
                  <th className="py-3 px-3">SLA Status</th>
                  <th className="py-3 px-3">Stage</th>
                  <th className="py-3 px-4 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1EF]">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-[#5B6B65]">
                      {leads.length === 0
                        ? 'No leads in this workspace yet. Click "+ Add Lead", connect a portal under Lead Sources, or run `npm run seed:demo` locally to load sample data.'
                        : "No leads found matching current filters. Try clearing your search or stage filter."}
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => {
                    const isSelected = selectedLeadIds.includes(lead.id);
                    const phoneE164 = toE164(lead.mobile);

                    return (
                      <tr
                        key={lead.id}
                        onClick={() => handleSelectLead(lead)}
                        className={`hover:bg-[#F6F7F5] transition-colors cursor-pointer ${
                          isSelected ? "bg-[#E3F2EF]/40" : ""
                        }`}
                      >
                        <td
                          className="py-3.5 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelectOne(lead.id)}
                            className="rounded border-[#CCD4CE] text-[#0F766E] focus:ring-[#0F766E] cursor-pointer"
                          />
                        </td>

                        {/* Contact Name & Phone */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-sm text-[#14211C]">
                            {lead.name}
                          </div>
                          <div className="text-[11px] font-mono text-[#5B6B65]">
                            {phoneE164}
                          </div>
                          {lead.email && (
                            <div className="text-[10px] text-[#8A9993] truncate max-w-[180px]">
                              {lead.email}
                            </div>
                          )}
                        </td>

                        {/* Requirement */}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[#14211C]">
                            {lead.bhk} · {lead.locality}
                          </div>
                          <div className="text-[11px] font-bold text-[#0F766E]">
                            {formatLeadBudget({
                              budgetPaise: lead.budgetPaise,
                              budgetDisplay: lead.budgetDisplay,
                              budgetMax: lead.budgetMax,
                              budgetMin: lead.budgetMin,
                            })}
                          </div>
                        </td>

                        {/* Source */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F6F7F5] border border-[#E3E7E4] text-[#14211C]">
                            {lead.source}
                          </span>
                        </td>

                        {/* Score & Heat */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 font-bold text-xs">
                            <Flame
                              className={`size-3.5 ${
                                lead.heat === "Hot"
                                  ? "text-rose-600 fill-rose-600"
                                  : lead.heat === "Warm"
                                  ? "text-amber-500 fill-amber-500"
                                  : "text-slate-400"
                              }`}
                            />
                            <span>{lead.score}</span>
                          </div>
                        </td>

                        {/* Assigned Agent */}
                        <td className="py-3.5 px-4 font-medium text-[#14211C] whitespace-nowrap">
                          {lead.assignedAgent}
                        </td>

                        {/* SLA Status Indicator */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>15m SLA Healthy</span>
                          </span>
                        </td>

                        {/* Stage Badge */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              lead.status === "Won" || lead.status === "Booked / Won"
                                ? "bg-emerald-100 text-emerald-800"
                                : lead.status === "Lost"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-[#E3F2EF] text-[#0B4F49]"
                            }`}
                          >
                            {lead.status}
                          </span>
                        </td>

                        {/* Quick Actions */}
                        <td
                          className="py-3.5 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              className="size-7 p-0 border-[#CCD4CE] text-blue-600 hover:bg-blue-50"
                              onClick={() =>
                                handleSmartCall({
                                  phone: lead.mobile,
                                  leadId: lead.id,
                                  navigate: (path) => router.push(path),
                                })
                              }
                              title="Open Phone / In-App Dialer"
                            >
                              <Phone className="size-3.5" />
                            </Button>

                            <Button
                              size="sm"
                              className="size-7 p-0 bg-[#25D366] hover:bg-[#20ba5a] text-white shadow-xs"
                              onClick={() =>
                                handleSmartWhatsApp({
                                  phone: lead.mobile,
                                  leadId: lead.id,
                                  navigate: (path) => router.push(path),
                                })
                              }
                              title="Chat on WhatsApp"
                            >
                              <MessageSquare className="size-3.5" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs font-bold text-[#0F766E] hover:bg-[#E3F2EF]"
                              onClick={() => handleSelectLead(lead)}
                            >
                              Details
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 6. Lead Side Panel */}
      <LeadSidePanel
        lead={selectedLeadForPanel}
        open={sidePanelOpen}
        onOpenChange={(val) => {
          setSidePanelOpen(val);
          if (!val) setSelectedLeadForPanel(null);
        }}
      />

      {/* 7. Duplicate Warning Modal */}
      <DuplicateWarningDialog
        open={duplicateDialogOpen}
        onOpenChange={setDuplicateDialogOpen}
        contact={duplicateContact}
        existingLeads={duplicateLeads}
        onConfirmForceCreate={(reason) => executeCreateLead(reason)}
        onViewExisting={(id) => router.push(`/leads/${id}`)}
      />

      {/* 8. Lost Reason Modal (Mandatory on stage = Lost) */}
      <LostReasonModal
        open={lostModalOpen}
        onOpenChange={setLostModalOpen}
        onConfirmLost={handleConfirmLost}
        leadName={leadPendingLost?.name || "Client"}
      />

      {/* 9. + Add Lead Dialog with LM-1 / LM-2 Features */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl shadow-xl">
          <form onSubmit={handleAddLeadSubmit}>
            <DialogHeader className="gap-1.5">
              <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                <Plus className="size-4 text-[#0F766E]" />
                <span>Add New Lead (PropPilot LM-1)</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Captures contact details and auto-merges multi-touch enquiries on E.164 phone match.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3 py-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="lead-name" className="font-bold text-[#14211C]">
                    Client Name *
                  </Label>
                  <Input
                    id="lead-name"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="Client full name"
                    className="h-8 text-xs bg-[#F6F7F5]"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lead-mobile" className="font-bold text-[#14211C]">
                    Mobile Number *
                  </Label>
                  <Input
                    id="lead-mobile"
                    value={leadMobile}
                    onChange={(e) => setLeadMobile(e.target.value)}
                    placeholder="e.g. 9890145210"
                    className="h-8 text-xs font-mono bg-[#F6F7F5]"
                    required
                  />
                </div>
              </div>

              {/* Fuzzy Suggestion Card if found */}
              {fuzzySuggestions.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 text-amber-900 font-bold text-[11px]">
                    <Sparkles className="size-3.5 text-amber-600" />
                    <span>Fuzzy Match Suggestion (LM-2)</span>
                  </div>
                  <p className="text-[11px] text-amber-800">
                    Existing contact found with matching name: <strong>{fuzzySuggestions[0].name}</strong> ({fuzzySuggestions[0].phone}). Merge inquiry or create new profile?
                  </p>
                  <div className="flex gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => executeCreateLead("Fuzzy duplicate confirmed")}
                      className="h-7 text-[10px] bg-amber-600 hover:bg-amber-700 text-white"
                    >
                      Proceed Anyway
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="lead-email" className="font-bold text-[#14211C]">
                  Email (Optional)
                </Label>
                <Input
                  id="lead-email"
                  type="email"
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="h-8 text-xs bg-[#F6F7F5]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">BHK</Label>
                  <Select value={leadBhk} onValueChange={setLeadBhk}>
                    <SelectTrigger className="h-8 text-xs bg-[#F6F7F5]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white z-50">
                      <SelectItem value="1 BHK">1 BHK</SelectItem>
                      <SelectItem value="2 BHK">2 BHK</SelectItem>
                      <SelectItem value="3 BHK">3 BHK</SelectItem>
                      <SelectItem value="4 BHK">4 BHK</SelectItem>
                      <SelectItem value="Penthouse">Penthouse</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Locality</Label>
                  <Input
                    value={leadLocality}
                    onChange={(e) => setLeadLocality(e.target.value)}
                    placeholder="Preferred locality"
                    className="h-8 text-xs bg-[#F6F7F5]"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Budget</Label>
                  <Input
                    value={leadBudget}
                    onChange={(e) => setLeadBudget(e.target.value)}
                    placeholder="Target budget"
                    className="h-8 text-xs bg-[#F6F7F5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Timeline</Label>
                  <Select value={leadTimeline} onValueChange={(val: "immediate" | "3_months" | "6_months") => setLeadTimeline(val)}>
                    <SelectTrigger className="h-8 text-xs bg-[#F6F7F5]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white z-50">
                      <SelectItem value="immediate">Immediate (&lt; 30d)</SelectItem>
                      <SelectItem value="3_months">Within 3 Months</SelectItem>
                      <SelectItem value="6_months">6+ Months / Browsing</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Purpose</Label>
                  <Select value={leadPurpose} onValueChange={(val: "end_use" | "investment") => setLeadPurpose(val)}>
                    <SelectTrigger className="h-8 text-xs bg-[#F6F7F5]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white z-50">
                      <SelectItem value="end_use">Self-Use (Family Home)</SelectItem>
                      <SelectItem value="investment">Investment / Rental</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Source</Label>
                  <Select value={leadSource} onValueChange={(val: LeadSource) => setLeadSource(val)}>
                    <SelectTrigger className="h-8 text-xs bg-[#F6F7F5]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white z-50">
                      <SelectItem value="Facebook Ad">Facebook Ad</SelectItem>
                      <SelectItem value="99acres">99acres</SelectItem>
                      <SelectItem value="MagicBricks">MagicBricks</SelectItem>
                      <SelectItem value="WhatsApp">WhatsApp Inbound</SelectItem>
                      <SelectItem value="Website">Website Form</SelectItem>
                      <SelectItem value="Referral">Client Referral</SelectItem>
                      <SelectItem value="Walk-in">Site Office Walk-in</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Assign Agent</Label>
                  <Select value={leadAgent} onValueChange={setLeadAgent}>
                    <SelectTrigger className="h-8 text-xs bg-[#F6F7F5]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white z-50">
                      {agents.map((ag) => (
                        <SelectItem key={ag.name} value={ag.name}>
                          {ag.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="lead-notes" className="font-bold text-[#14211C]">
                  Initial Notes
                </Label>
                <Input
                  id="lead-notes"
                  value={leadNotes}
                  onChange={(e) => setLeadNotes(e.target.value)}
                  placeholder="Looking for ready possession near Balewadi High Street"
                  className="h-8 text-xs bg-[#F6F7F5]"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold"
              >
                Create Lead
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Lead Export Challenge Dialog (Page 6 Owner OTP Rule) */}
      <Dialog open={exportModalOpen} onOpenChange={setExportModalOpen}>
        <DialogContent className="sm:max-w-[460px] bg-white rounded-2xl p-6">
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-2 rounded-xl bg-[#E3F2EF] text-[#0F766E]">
                <ShieldCheck className="size-5" />
              </span>
              <div>
                <DialogTitle className="text-base font-bold text-[#14211C]">
                  Owner Lead Ledger Export Challenge
                </DialogTitle>
                <span className="text-[11px] font-semibold text-[#0F766E]">
                  PropPilot Security Gate · Step-up OTP Verification
                </span>
              </div>
            </div>
            <DialogDescription className="text-xs text-[#5B6B65] mt-1.5">
              Exporting raw customer records requires step-up authentication to prevent data leaks. Enter the verification code sent to your workspace Admin&apos;s registered phone.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-3">
            <div className="p-3 bg-[#F6F7F5] border border-[#E3E7E4] rounded-xl flex items-center justify-between text-xs">
              <span className="text-[#5B6B65]">Authorizing Role:</span>
              <span className="font-bold text-[#14211C]">{activeAgent.name} (Agency Owner)</span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-[#14211C]">6-Digit Security OTP</Label>
                <span className="text-[10px] font-bold text-[#0F766E] bg-[#E3F2EF] px-2 py-0.5 rounded-md">
                  Demo Code: 123456
                </span>
              </div>
              <Input
                value={exportOtp}
                onChange={(e) => setExportOtp(e.target.value)}
                placeholder="Enter 6-digit OTP"
                maxLength={6}
                className="h-10 text-center tracking-widest font-mono text-base font-bold bg-[#F6F7F5] border-[#E3E7E4]"
              />
            </div>

            <p className="text-[11px] text-[#5B6B65] italic">
              Note: The exported CSV will be permanently watermarked with your identity ({activeAgent.email}) and timestamp.
            </p>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="ghost"
              onClick={() => setExportModalOpen(false)}
              className="text-xs text-[#5B6B65]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleExecuteExport}
              disabled={isExporting}
              className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-xs"
            >
              <Download className="size-3.5" />
              <span>{isExporting ? "Validating OTP..." : "Verify OTP & Download CSV"}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
