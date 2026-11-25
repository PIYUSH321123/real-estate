import * as React from "react";

export function SkeletonKpiCard() {
  return (
    <div className="bg-white p-4 rounded-2xl border border-[#E3E7E4] shadow-xs flex flex-col gap-2 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-3.5 bg-[#E3E7E4] rounded-md w-24"></div>
        <div className="size-8 bg-[#EEF1EF] rounded-lg"></div>
      </div>
      <div className="h-7 bg-[#E3E7E4] rounded-md w-28 my-1"></div>
      <div className="h-3 bg-[#EEF1EF] rounded-md w-36"></div>
    </div>
  );
}

export function SkeletonTableRow() {
  return (
    <tr className="animate-pulse border-b border-[#EEF1EF]">
      <td className="p-3.5"><div className="h-4 bg-[#E3E7E4] rounded w-32"></div></td>
      <td className="p-3.5"><div className="h-4 bg-[#EEF1EF] rounded w-24"></div></td>
      <td className="p-3.5"><div className="h-4 bg-[#E3E7E4] rounded w-20"></div></td>
      <td className="p-3.5"><div className="h-4 bg-[#EEF1EF] rounded w-16"></div></td>
      <td className="p-3.5"><div className="h-6 bg-[#E3E7E4] rounded-full w-20"></div></td>
    </tr>
  );
}

export function SkeletonKanbanCard() {
  return (
    <div className="bg-white p-3.5 rounded-xl border border-[#E3E7E4] shadow-xs flex flex-col gap-2.5 animate-pulse">
      <div className="flex justify-between items-center">
        <div className="h-4 bg-[#E3E7E4] rounded w-28"></div>
        <div className="h-4 bg-[#EEF1EF] rounded-full w-12"></div>
      </div>
      <div className="h-3 bg-[#EEF1EF] rounded w-40"></div>
      <div className="h-3 bg-[#EEF1EF] rounded w-24"></div>
      <div className="flex justify-between items-center pt-2 border-t border-[#F6F7F5]">
        <div className="h-5 bg-[#EEF1EF] rounded-md w-16"></div>
        <div className="h-6 bg-[#0F766E]/20 rounded-md w-20"></div>
      </div>
    </div>
  );
}
