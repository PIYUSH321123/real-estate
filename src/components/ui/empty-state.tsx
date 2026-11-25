import * as React from "react";
import { FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface EmptyStateProps {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon = FolderOpen,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center p-8 md:p-12 text-center rounded-2xl border-1.5 border-dashed border-[#D5E2DF] bg-white/70">
      <div className="size-12 rounded-2xl bg-[#E1EFEC] text-[#0B6A62] flex items-center justify-center mb-3">
        <Icon className="size-6" />
      </div>
      <h3 className="text-base font-bold text-[#14211C]">{title}</h3>
      <p className="text-xs text-[#5B6B65] max-w-sm mt-1 mb-4">{description}</p>
      {actionLabel && onAction && (
        <Button
          onClick={onAction}
          className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl text-xs h-9 px-4 cursor-pointer"
        >
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
