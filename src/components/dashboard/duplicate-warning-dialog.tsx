"use client";

import * as React from "react";
import { AlertTriangle, User, ExternalLink } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Contact, Lead } from "@/types/real-estate";
import { formatPhoneDisplay } from "@/lib/utils/phone-normalize";
import { SITE_CONFIG } from "@/config/site-config";

interface DuplicateWarningDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: Contact | null;
  existingLeads?: Lead[];
  onConfirmForceCreate: (reason: string) => void;
  onViewExisting: (leadId: string) => void;
}

export function DuplicateWarningDialog({
  open,
  onOpenChange,
  contact,
  existingLeads = [],
  onConfirmForceCreate,
  onViewExisting,
}: DuplicateWarningDialogProps) {
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setReason("");
      setError("");
    }
    onOpenChange(nextOpen);
  };

  const handleForceCreate = () => {
    if (!reason.trim()) {
      setError("Please provide a justification for creating a secondary lead.");
      return;
    }
    onConfirmForceCreate(reason.trim());
    handleDialogOpenChange(false);
  };

  if (!contact) return null;

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl shadow-xl">
        <DialogHeader className="gap-2">
          <div className="flex items-center gap-2.5 text-[#D97706]">
            <div className="p-2 rounded-xl bg-[#FEF3C7] text-[#D97706]">
              <AlertTriangle className="size-5" />
            </div>
            <DialogTitle className="text-lg font-bold text-[#14211C]">
              Duplicate Contact Detected
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-[#5B6B65]">
            A client with this phone number already exists in {SITE_CONFIG.brandName}.
          </DialogDescription>
        </DialogHeader>

        {/* Existing Contact Summary Card */}
        <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
              <User className="size-4 text-[#0F766E]" />
              {contact.name}
            </span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
              Existing Client
            </span>
          </div>
          <div className="text-xs text-[#5B6B65] flex flex-col gap-0.5">
            <div>
              <b>Phone:</b> {formatPhoneDisplay(contact.phone)}
            </div>
            {contact.email && (
              <div>
                <b>Email:</b> {contact.email}
              </div>
            )}
            <div>
              <b>City:</b> {contact.city}
            </div>
          </div>
        </div>

        {/* Active Existing Leads List */}
        {existingLeads.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold text-[#5B6B65] uppercase tracking-wider">
              Active Inquiries ({existingLeads.length})
            </span>
            <div className="max-h-36 overflow-y-auto flex flex-col gap-1.5 pr-1">
              {existingLeads.map((l) => (
                <div
                  key={l.id}
                  className="p-2 rounded-lg border border-[#EEF1EF] bg-white flex items-center justify-between text-xs hover:border-[#0F766E] transition-colors"
                >
                  <div>
                    <span className="font-bold text-[#14211C]">
                      {l.bhk} · {l.locality}
                    </span>
                    <span className="text-[#5B6B65] ml-1.5 font-medium">({l.budgetDisplay})</span>
                    <div className="text-[11px] text-[#0F766E] font-semibold mt-0.5">
                      Stage: {l.status} · Assigned to {l.assignedAgent}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      onOpenChange(false);
                      onViewExisting(l.id);
                    }}
                    className="h-7 text-xs font-semibold text-[#0F766E] hover:bg-[#E3F2EF] px-2 flex items-center gap-1 cursor-pointer"
                  >
                    <span>View</span>
                    <ExternalLink className="size-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Create Anyway Justification Input */}
        <div className="flex flex-col gap-1.5 pt-2 border-t border-[#EEF1EF]">
          <Label htmlFor="force-reason" className="text-xs font-bold text-[#14211C]">
            Create Separate Lead Anyway?
          </Label>
          <Input
            id="force-reason"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. New inquiry for spouse or commercial investment"
            className="text-xs h-9"
          />
          {error && <span className="text-xs text-rose-600 font-medium">{error}</span>}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="text-xs cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleForceCreate}
            className="bg-[#D97706] hover:bg-[#b45309] text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            Create Anyway
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
