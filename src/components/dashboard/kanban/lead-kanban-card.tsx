"use client";

import * as React from "react";
import {
  Flame,
  ArrowRight,
  MessageSquare,
  Globe,
  Share2,
} from "lucide-react";
import { Lead, LeadStage, ALL_LEAD_STAGES } from "@/types/real-estate";
import { normalizeLeadStage } from "@/lib/services/lead-stage-rules";
import { formatLeadBudget } from "@/lib/utils/money-format";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface LeadKanbanCardProps {
  lead: Lead;
  onSelectLead: (lead: Lead) => void;
  onAdvanceStage: (leadId: string, nextStage: LeadStage) => void;
}

export function LeadKanbanCard({
  lead,
  onSelectLead,
  onAdvanceStage,
}: LeadKanbanCardProps) {
  // Next stage in standard pipeline order
  const currentIdx = ALL_LEAD_STAGES.indexOf(lead.status);
  const nextStage =
    currentIdx >= 0 && currentIdx < ALL_LEAD_STAGES.length - 1
      ? ALL_LEAD_STAGES[currentIdx + 1]
      : null;

  // Source icon helper
  const getSourceIcon = (source: string) => {
    switch (source) {
      case "Facebook Ad":
        return (
          <svg className="size-3 text-[#1877F2]" fill="currentColor" viewBox="0 0 24 24">
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
          </svg>
        );
      case "Instagram":
        return (
          <svg className="size-3 text-[#E4405F]" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
          </svg>
        );
      case "WhatsApp":
        return <MessageSquare className="size-3 text-[#25D366]" />;
      case "Website":
        return <Globe className="size-3 text-[#0F766E]" />;
      default:
        return <Share2 className="size-3 text-[#5B6B65]" />;
    }
  };

  return (
    <Card
      className="p-3 bg-white border border-[#E3E7E4] rounded-xl shadow-2xs hover:shadow-md transition-all select-none cursor-pointer flex flex-col gap-2.5"
      onClick={() => onSelectLead(lead)}
    >
      {/* Top Header: Name, Lead Score */}
      <div className="flex items-start justify-between gap-1.5">
        <span className="font-bold text-sm text-[#14211C] truncate hover:text-[#0F766E] transition-colors">
          {lead.name}
        </span>

        {/* Lead Score Flame Badge */}
        <span
          className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-bold ${lead.heat === "Hot"
            ? "bg-[#FBE0DC] text-[#8F2A1D]"
            : lead.heat === "Warm"
              ? "bg-[#FEF3C7] text-[#8A4B00]"
              : "bg-[#F1F5F9] text-[#64748B]"
            }`}
          title={`Score: ${lead.score}/100 (${lead.heat})`}
        >
          <Flame className="size-3 fill-current" />
          <span>{lead.score}</span>
        </span>
      </div>

      {/* Specifications: BHK · Locality · Budget */}
      <div className="text-xs font-semibold text-[#14211C] flex items-center justify-between gap-1">
        <span>
          {lead.bhk} · {lead.locality}
        </span>
        <span className="font-bold text-[#0F766E] shrink-0">
          {formatLeadBudget({
            budgetPaise: lead.budgetPaise,
            budgetDisplay: lead.budgetDisplay,
            budgetMax: lead.budgetMax,
            budgetMin: lead.budgetMin,
          })}
        </span>
      </div>

      {/* Tags / Subtext */}
      {lead.tags && lead.tags.length > 0 && (
        <div className="flex items-center gap-1 flex-wrap">
          {lead.tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#F6F7F5] text-[#5B6B65] border border-[#E3E7E4]"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Footer: Source Pill, Agent Initials, Advance Dropdown Button */}
      <div
        className="flex items-center justify-between pt-2 border-t border-[#EEF1EF] mt-0.5"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F6F7F5] text-[#5B6B65] border border-[#E3E7E4]">
          {getSourceIcon(lead.source)}
          <span>{lead.source}</span>
        </span>

        <div className="flex items-center gap-1.5">
          <span
            className="size-5 rounded-full bg-[#E3F2EF] text-[#0F766E] text-[10px] font-bold flex items-center justify-center shrink-0 border border-[#CCFBF1]"
            title={`Assigned to ${lead.assignedAgent}`}
          >
            {lead.assignedAgent
              .split(" ")
              .map((n) => n[0])
              .join("")}
          </span>

          {/* High-Contrast Stage Advance Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-[#E6F4F1] text-[#0F766E] hover:bg-[#0F766E] hover:text-white border border-[#B2DFDB] transition-all cursor-pointer shadow-2xs"
                title={nextStage ? `Advance to ${nextStage}` : "Move stage"}
              >
                <span>Advance</span>
                <ArrowRight className="size-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-48 bg-white border border-[#E3E7E4] rounded-xl shadow-lg p-1.5 z-50"
            >
              <DropdownMenuLabel className="text-[10px] font-bold uppercase text-[#5B6B65] px-2 py-1">
                Move Stage
              </DropdownMenuLabel>
              {ALL_LEAD_STAGES.filter(
                (stage) => normalizeLeadStage(stage) !== normalizeLeadStage(lead.status)
              ).map((stage) => (
                <DropdownMenuItem
                  key={stage}
                  onSelect={(e) => {
                    e.stopPropagation();
                    onAdvanceStage(lead.id, stage);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="text-xs font-semibold py-2 px-2.5 rounded-lg hover:bg-[#E6F4F1] hover:text-[#0F766E] cursor-pointer text-[#14211C] transition-colors flex items-center justify-between"
                >
                  <span>{stage}</span>
                  {stage === nextStage && (
                    <span className="text-[10px] font-bold text-[#0F766E] bg-[#E6F4F1] px-1.5 py-0.5 rounded">
                      Next →
                    </span>
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </Card>
  );
}
