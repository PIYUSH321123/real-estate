"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ConfirmActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  busy = false,
  onConfirm,
}: ConfirmActionDialogProps) {
  const isBusy = loading || busy;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] bg-white border border-[#E3E7E4] rounded-2xl shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[#14211C]">{title}</DialogTitle>
          <DialogDescription className="text-xs text-[#5B6B65] leading-relaxed">
            {description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isBusy}
            className="text-xs font-bold"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            disabled={isBusy}
            onClick={onConfirm}
            className={`text-xs font-bold text-white ${
              destructive
                ? "bg-[#DC2626] hover:bg-[#B91C1C]"
                : "bg-[#0F766E] hover:bg-[#0d655e]"
            }`}
          >
            {isBusy ? "Processing..." : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
