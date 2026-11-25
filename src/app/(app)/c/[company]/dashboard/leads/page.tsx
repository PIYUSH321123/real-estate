"use client";

import * as React from "react";
import { useRouter, useParams } from "next/navigation";
import { Plus, Search } from "lucide-react";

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
import { useGharsetuStore } from "@/hooks/use-gharsetu-store";
import { useActiveAgent, useAgentList } from "@/hooks/use-active-agent";
import {
  ALL_LEAD_STAGES,
  Contact,
  Lead,
  LeadSource,
  LeadStage,
} from "@/types/real-estate";
import { KanbanColumn } from "@/components/dashboard/kanban/kanban-column";
import { DuplicateWarningDialog } from "@/components/dashboard/duplicate-warning-dialog";
import { LeadSidePanel } from "@/components/dashboard/lead-side-panel";
import { normalizePhone } from "@/lib/utils/phone-normalize";
import { toast } from "sonner";

export default function LeadsPipelinePage() {
  const router = useRouter();
  const params = useParams();
  const companySlug =
    (Array.isArray(params.company) ? params.company[0] : params.company) || "demo";

  const { leads, store } = useGharsetuStore();

  React.useEffect(() => {
    store.syncFromServer();
  }, [store]);

  const activeAgent = useActiveAgent();
  const agents = useAgentList();

  // Filters & Search
  const [searchTerm, setSearchTerm] = React.useState("");
  const [roleView, setRoleView] = React.useState<"agent" | "owner">("owner");
  const [sourceFilter, setSourceFilter] = React.useState("all");
  const [agentFilter, setAgentFilter] = React.useState("all");
  const [budgetFilter, setBudgetFilter] = React.useState("all");

  // Detail Drawer & Duplicate Warning States
  const [selectedLeadForPanel, setSelectedLeadForPanel] = React.useState<Lead | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = React.useState(false);

  const [duplicateDialogOpen, setDuplicateDialogOpen] = React.useState(false);
  const [duplicateContact, setDuplicateContact] = React.useState<Contact | null>(null);
  const [duplicateLeads, setDuplicateLeads] = React.useState<Lead[]>([]);

  // Add Lead Dialog
  const [addDialogOpen, setAddDialogOpen] = React.useState(false);
  const [leadName, setLeadName] = React.useState("");
  const [leadMobile, setLeadMobile] = React.useState("");
  const [leadEmail, setLeadEmail] = React.useState("");
  const [leadBhk, setLeadBhk] = React.useState("2 BHK");
  const [leadLocality, setLeadLocality] = React.useState("Baner");
  const [leadBudget, setLeadBudget] = React.useState("₹1.2 Cr");
  const [leadSource, setLeadSource] = React.useState<LeadSource>("Facebook Ad");
  const [leadAgent, setLeadAgent] = React.useState(activeAgent.name);
  const [leadNotes, setLeadNotes] = React.useState("");

  React.useEffect(() => {
    setLeadAgent(activeAgent.name);
  }, [activeAgent.name]);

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
        lead.locality.toLowerCase().includes(term) ||
        lead.bhk.toLowerCase().includes(term);

      // 2. Source filter
      const matchSource = sourceFilter === "all" || lead.source === sourceFilter;

      // 3. Agent filter
      const matchAgent =
        agentFilter === "all" ||
        lead.assignedAgent.toLowerCase() === agentFilter.toLowerCase();

      // 4. Budget filter
      let matchBudget = true;
      if (budgetFilter === "under-80l") {
        matchBudget = (lead.budgetMax || lead.budgetMin || 0) < 8000000;
      } else if (budgetFilter === "80l-1.5cr") {
        const val = lead.budgetMax || lead.budgetMin || 0;
        matchBudget = val >= 8000000 && val <= 15000000;
      } else if (budgetFilter === "above-1.5cr") {
        matchBudget = (lead.budgetMax || lead.budgetMin || 0) > 15000000;
      }

      return matchSearch && matchSource && matchAgent && matchBudget;
    });
  }, [scopedLeads, searchTerm, sourceFilter, agentFilter, budgetFilter]);

  // Group leads by stage
  const leadsByStage = React.useMemo(() => {
    const map: Record<LeadStage, Lead[]> = {
      New: [],
      Contacted: [],
      Qualified: [],
      "Site visit scheduled": [],
      Visited: [],
      Negotiation: [],
      Booking: [],
      Won: [],
      Lost: [],
    };
    for (const lead of filteredLeads) {
      const stage = (lead.status as LeadStage) || "New";
      if (map[stage]) {
        map[stage].push(lead);
      } else {
        map.New.push(lead);
      }
    }
    return map;
  }, [filteredLeads]);

  const handleAdvanceStage = async (leadId: string, nextStage: LeadStage) => {
    const currentLead = leads.find((l) => l.id === leadId);
    if (!currentLead) return;

    store.moveLeadStage(leadId, nextStage, "Sameer Khan", "SALES_AGENT");
    toast.success("Stage Advanced", {
      description: `${currentLead.name} moved to ${nextStage}.`,
    });

    try {
      await fetch(`/api/leads/${leadId}/stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newStage: nextStage,
          actorName: "Sameer Khan",
          actorRole: "SALES_AGENT",
        }),
      });
    } catch {
      // Offline fallback committed
    }
  };

  // Add Lead with Duplicate Interception
  const handleAddLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadName.trim() || !leadMobile.trim()) return;

    const normPhone = normalizePhone(leadMobile);

    // Duplicate Check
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

    createLeadWithReason();
  };

  const createLeadWithReason = async (forceCreateReason?: string) => {
    const newLead = store.addLead({
      name: leadName.trim(),
      mobile: leadMobile.trim(),
      email: leadEmail.trim() || undefined,
      bhk: leadBhk,
      locality: leadLocality,
      city: "Pune",
      budgetDisplay: leadBudget,
      source: leadSource,
      assignedAgent: leadAgent || activeAgent.name,
      status: "New",
      tags: [`${leadLocality} preference`, "Direct enquiry"],
      forceCreateReason: forceCreateReason || "Manual Agent Entry",
      notes: leadNotes.trim() || undefined,
    });

    toast.success("Lead Created Successfully", {
      description: `${newLead.name} added to pipeline in "New" stage.`,
    });

    // Reset form
    setLeadName("");
    setLeadMobile("");
    setLeadEmail("");
    setLeadNotes("");
    setAddDialogOpen(false);

    try {
      await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newLead.name,
          mobile: newLead.mobile,
          email: newLead.email,
          bhk: newLead.bhk,
          locality: newLead.locality,
          budgetDisplay: newLead.budgetDisplay,
          source: newLead.source,
          assignedAgent: newLead.assignedAgent,
          forceCreateReason: forceCreateReason || "Manual Agent Entry",
          allowDuplicate: true,
        }),
      });
    } catch {
      // Offline fallback committed
    }
  };

  const handleSelectLead = (lead: Lead) => {
    router.push(`/c/${companySlug}/dashboard/leads/${lead.id}`);
  };

  const handleViewExistingLead = (leadId: string) => {
    router.push(`/c/${companySlug}/dashboard/leads/${leadId}`);
  };

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
            Leads & Pipeline
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            9-stage opportunity board with quick stage advance, automated stage logging, and contact deduplication.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Role Scope Toggle */}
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
              Agent View ({activeAgent.firstName})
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
            onClick={() => setAddDialogOpen(true)}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="size-4" />
            <span>Add Lead</span>
          </Button>
        </div>
      </div>

      {/* 2. Filters Bar */}
      <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex flex-wrap items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3 top-2.5 size-4 text-[#5B6B65]" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filteredLeads.length > 0) {
                router.push(`/c/${companySlug}/dashboard/leads/${filteredLeads[0].id}`);
              }
            }}
            placeholder="Search leads by name, phone, locality, BHK... (Press Enter to open)"
            className="pl-9 h-9 text-xs bg-[#F6F7F5] border-[#E3E7E4]"
          />
        </div>

        {/* Filter Dropdowns */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Source Filter */}
          <div className="w-40">
            <Select value={sourceFilter} onValueChange={setSourceFilter}>
              <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs hover:border-[#0F766E] px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                <SelectValue placeholder="All Sources">
                  {sourceFilter === "all" ? "All Sources" : sourceFilter}
                </SelectValue>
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
                <SelectItem value="Instagram">Instagram</SelectItem>
                <SelectItem value="Google Ads">Google Ads</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Agent Filter (if in manager view) */}
          {roleView === "owner" && (
            <div className="w-40">
              <Select value={agentFilter} onValueChange={setAgentFilter}>
                <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs hover:border-[#0F766E] px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                  <SelectValue placeholder="All Agents">
                    {agentFilter === "all" ? "All Agents" : agentFilter}
                  </SelectValue>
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
          <div className="w-40">
            <Select value={budgetFilter} onValueChange={setBudgetFilter}>
              <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs hover:border-[#0F766E] px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                <SelectValue placeholder="All Budgets">
                  {budgetFilter === "all"
                    ? "All Budgets"
                    : budgetFilter === "under-80l"
                    ? "< ₹80 L"
                    : budgetFilter === "80l-1.5cr"
                    ? "₹80 L - ₹1.5 Cr"
                    : "> ₹1.5 Cr"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="bg-white border border-[#E3E7E4] shadow-lg rounded-xl z-50">
                <SelectItem value="all">All Budgets</SelectItem>
                <SelectItem value="under-80l">&lt; ₹80 L</SelectItem>
                <SelectItem value="80l-1.5cr">₹80 L - ₹1.5 Cr</SelectItem>
                <SelectItem value="above-1.5cr">&gt; ₹1.5 Cr</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <span className="text-xs font-semibold text-[#5B6B65] pl-1">
            {filteredLeads.length} leads
          </span>
        </div>
      </Card>

      {/* 3. Horizontal 9-Stage Kanban Board */}
      <div className="w-full min-w-0 flex-1 overflow-x-auto pb-6">
        <div className="flex gap-4 min-w-max pb-2">
          {ALL_LEAD_STAGES.map((stage) => (
            <KanbanColumn
              key={stage}
              stage={stage}
              leads={leadsByStage[stage] || []}
              onSelectLead={handleSelectLead}
              onAdvanceStage={handleAdvanceStage}
              defaultCollapsed={stage === "Won" || stage === "Lost"}
            />
          ))}
        </div>
      </div>

      {/* 4. Lead Side Drawer */}
      <LeadSidePanel
        lead={selectedLeadForPanel}
        open={sidePanelOpen}
        onOpenChange={(val) => {
          setSidePanelOpen(val)
          if (!val) setSelectedLeadForPanel(null)
        }}
      />

      {/* 5. Duplicate Contact Warning Dialog */}
      <DuplicateWarningDialog
        open={duplicateDialogOpen}
        onOpenChange={setDuplicateDialogOpen}
        contact={duplicateContact}
        existingLeads={duplicateLeads}
        onConfirmForceCreate={(reason) => createLeadWithReason(reason)}
        onViewExisting={handleViewExistingLead}
      />

      {/* 6. + Add Lead Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl shadow-xl">
          <form onSubmit={handleAddLeadSubmit}>
            <DialogHeader className="gap-1.5">
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Add New Lead
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Enter client contact details and property requirement. Automatic deduplication will verify mobile number.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3 py-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="lead-name" className="font-bold text-[#14211C]">
                    Client Name *
                  </Label>
                  <Input
                    id="lead-name"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    required
                    className="h-9 text-xs"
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
                    placeholder="10-digit phone"
                    required
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="lead-email" className="font-bold text-[#14211C]">
                  Email (Optional)
                </Label>
                <Input
                  id="lead-email"
                  type="email"
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="e.g. client@example.com"
                  className="h-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">BHK</Label>
                  <Select value={leadBhk} onValueChange={setLeadBhk}>
                    <SelectTrigger className="h-9 text-xs bg-white cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="1 BHK">1 BHK</SelectItem>
                      <SelectItem value="2 BHK">2 BHK</SelectItem>
                      <SelectItem value="3 BHK">3 BHK</SelectItem>
                      <SelectItem value="4 BHK">4 BHK</SelectItem>
                      <SelectItem value="Plot">Plot</SelectItem>
                      <SelectItem value="Villa">Villa</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Locality</Label>
                  <Select value={leadLocality} onValueChange={setLeadLocality}>
                    <SelectTrigger className="h-9 text-xs bg-white cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="Baner">Baner</SelectItem>
                      <SelectItem value="Wakad">Wakad</SelectItem>
                      <SelectItem value="Kharadi">Kharadi</SelectItem>
                      <SelectItem value="Hinjewadi">Hinjewadi</SelectItem>
                      <SelectItem value="Aundh">Aundh</SelectItem>
                      <SelectItem value="Hadapsar">Hadapsar</SelectItem>
                      <SelectItem value="Lonavala">Lonavala</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="lead-budget" className="font-bold text-[#14211C]">
                    Budget
                  </Label>
                  <Input
                    id="lead-budget"
                    value={leadBudget}
                    onChange={(e) => setLeadBudget(e.target.value)}
                    placeholder="₹1.2 Cr"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Source</Label>
                  <Select value={leadSource} onValueChange={(val: LeadSource) => setLeadSource(val)}>
                    <SelectTrigger className="h-9 text-xs bg-white cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="Facebook Ad">Facebook Ad</SelectItem>
                      <SelectItem value="99acres">99acres</SelectItem>
                      <SelectItem value="MagicBricks">MagicBricks</SelectItem>
                      <SelectItem value="WhatsApp">WhatsApp</SelectItem>
                      <SelectItem value="Website">Website</SelectItem>
                      <SelectItem value="Referral">Referral</SelectItem>
                      <SelectItem value="Walk-in">Walk-in</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Assign Agent</Label>
                  <Select value={leadAgent} onValueChange={setLeadAgent}>
                    <SelectTrigger className="h-9 text-xs bg-white cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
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
                  placeholder="e.g. Looking for ready possession flat with 2 parking spots"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddDialogOpen(false)}
                className="text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Create Lead
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
