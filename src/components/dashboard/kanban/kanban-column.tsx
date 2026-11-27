"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, Trophy, XCircle } from "lucide-react";
import { Lead, LeadStage } from "@/types/real-estate";
import { LeadKanbanCard } from "./lead-kanban-card";

interface KanbanColumnProps {
  stage: LeadStage;
  leads: Lead[];
  onSelectLead: (lead: Lead) => void;
  onAdvanceStage: (leadId: string, nextStage: LeadStage) => void;
  defaultCollapsed?: boolean;
}

export function KanbanColumn({
  stage,
  leads,
  onSelectLead,
  onAdvanceStage,
  defaultCollapsed = false,
}: KanbanColumnProps) {
  const isTerminal = stage === "Won" || stage === "Lost";
  const [collapsed, setCollapsed] = React.useState(defaultCollapsed && isTerminal);

  // Compute total value in ₹ Cr or L
  const totalValue = leads.reduce((sum, l) => {
    return sum + (l.budgetMax || l.budgetMin || 8500000);
  }, 0);

  const valueDisplay =
    totalValue >= 10000000
      ? `₹${(totalValue / 10000000).toFixed(1)} Cr`
      : totalValue > 0
      ? `₹${Math.round(totalValue / 100000)} L`
      : "₹0";

  // Stage indicator color
  const getStageBadgeColor = (s: LeadStage) => {
    switch (s) {
      case "New":
        return "bg-slate-100 text-slate-700 border-slate-200";
      case "Contacted":
        return "bg-sky-50 text-sky-700 border-sky-200";
      case "Qualified":
        return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "Site Visit Scheduled":
      case "Site visit scheduled":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Site Visit Done":
      case "Visited":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Negotiation":
        return "bg-purple-50 text-purple-700 border-purple-200";
      case "Booked / Won":
      case "Booking":
      case "Won":
        return "bg-emerald-100 text-emerald-900 border-emerald-300";
      case "Nurture":
        return "bg-orange-50 text-orange-700 border-orange-200";
      case "Lost":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  if (collapsed) {
    return (
      <div
        onClick={() => setCollapsed(false)}
        className="w-14 shrink-0 rounded-2xl border border-[#E3E7E4] bg-white p-3 flex flex-col items-center justify-between cursor-pointer hover:border-[#0F766E] transition-all select-none"
        title={`Click to expand ${stage} column`}
      >
        <div className="flex flex-col items-center gap-2">
          {stage === "Won" ? (
            <Trophy className="size-4 text-emerald-600" />
          ) : (
            <XCircle className="size-4 text-rose-500" />
          )}
          <span className="text-xs font-bold text-[#14211C] [writing-mode:vertical-rl] rotate-180 tracking-wider">
            {stage}
          </span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="size-6 rounded-full bg-[#E3F2EF] text-[#0F766E] text-xs font-bold flex items-center justify-center">
            {leads.length}
          </span>
          <ChevronRight className="size-3.5 text-[#5B6B65]" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-72 shrink-0 flex flex-col rounded-2xl border border-[#E3E7E4] bg-[#F8F9F8] max-h-[calc(100vh-220px)] transition-all shadow-2xs">
      {/* Column Header */}
      <div className="p-3 border-b border-[#E3E7E4] bg-white rounded-t-2xl flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-xs text-[#14211C] truncate">{stage}</span>
          <span
            className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full border ${getStageBadgeColor(
              stage
            )}`}
          >
            {leads.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold text-[#5B6B65]">{valueDisplay}</span>
          {isTerminal && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="p-1 text-[#5B6B65] hover:text-[#14211C] rounded hover:bg-[#F6F7F5] cursor-pointer"
              title={`Collapse ${stage} column`}
            >
              <ChevronDown className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Leads Card List */}
      <div className="flex-1 p-2.5 overflow-y-auto flex flex-col gap-2.5 min-h-[140px]">
        {leads.map((lead) => (
          <LeadKanbanCard
            key={lead.id}
            lead={lead}
            onSelectLead={onSelectLead}
            onAdvanceStage={onAdvanceStage}
          />
        ))}

        {leads.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 border-2 border-dashed border-[#E3E7E4] rounded-xl text-center">
            <span className="text-xs font-medium text-[#9BA8A4]">No leads in this stage</span>
          </div>
        )}
      </div>
    </div>
  );
}
