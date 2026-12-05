"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  Bell,
  CalendarCheck,
  Check,
  CheckCheck,
  Clock,
  Coins,
  FileText,
  Flame,
  Info,
  MessageSquare,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useCrmStore } from "@/hooks/use-crm-store";
import { useActiveAgent } from "@/hooks/use-active-agent";
import { NotificationItem, NotificationType } from "@/types/real-estate";
import { toast } from "sonner";

export default function NotificationsPage() {
  const router = useRouter();
  const activeAgent = useActiveAgent();
  const { notifications, store } = useCrmStore();
  const [filterTab, setFilterTab] = React.useState<"all" | "unread" | "urgent" | "tasks" | "leads" | "money" | "matches">("all");
  const [dailyDigestEnabled, setDailyDigestEnabled] = React.useState(true);

  const filteredNotifications = React.useMemo(() => {
    return notifications.filter((n) => {
      if (filterTab === "unread" && n.isRead) return false;
      if (filterTab === "urgent" && n.severity !== "urgent") return false;
      if (filterTab === "tasks" && n.type !== "task_overdue" && n.type !== "task_assigned" && (n.type as string) !== "task") return false;
      if (filterTab === "leads" && n.type !== "hot_lead_inbound" && (n.type as string) !== "lead") return false;
      if (filterTab === "money" && (n.type as string) !== "money") return false;
      if (filterTab === "matches" && (n.type as string) !== "match") return false;
      return true;
    });
  }, [notifications, filterTab]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleMarkAllRead = () => {
    store.markAllNotificationsRead();
    toast.success("All Notifications Marked Read");
    fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    }).catch(() => {});
  };

  const handleMarkSingleRead = (id: string, linkUrl?: string) => {
    store.markNotificationRead(id);
    fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => {});
    if (linkUrl) {
      const resolved = linkUrl.replace(/^\/c\/[^/]+\/dashboard/, "") || "/dashboard";
      router.push(resolved.startsWith("/") ? resolved : `/${resolved}`);
    }
  };

  const getNotificationIcon = (type: NotificationType) => {
    switch (type) {
      case "task_overdue":
        return <AlertCircle className="size-4 text-[#8F2A1D]" />;
      case "hot_lead_inbound":
        return <Flame className="size-4 text-[#8F2A1D] fill-current" />;
      case "site_visit_reminder":
        return <CalendarCheck className="size-4 text-[#0F766E]" />;
      case "sla_breach":
        return <ShieldAlert className="size-4 text-[#D97706]" />;
      case "money":
        return <Coins className="size-4 text-[#8F2A1D]" />;
      case "match":
        return <Sparkles className="size-4 text-[#0F766E]" />;
      case "document":
        return <FileText className="size-4 text-[#0F766E]" />;
      default:
        return <Info className="size-4 text-[#5B6B65]" />;
    }
  };

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
            Notification Center
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Real-time alerts for overdue tasks, hot buyer inquiries, and response SLA escalations.
          </p>
        </div>

        {unreadCount > 0 && (
          <Button
            onClick={handleMarkAllRead}
            variant="outline"
            className="text-xs font-bold border-[#E3E7E4] hover:bg-white text-[#14211C] flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <CheckCheck className="size-3.5 text-[#0F766E]" />
            <span>Mark all read</span>
          </Button>
        )}
      </div>

      {/* 2. Filter Pills */}
      <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-[#E3E7E4] shadow-2xs w-fit overflow-x-auto max-w-full">
        {[
          { id: "all", label: `All Alerts (${notifications.length})` },
          { id: "unread", label: `Unread (${unreadCount})` },
          { id: "urgent", label: "Urgent" },
          { id: "tasks", label: "Tasks" },
          { id: "leads", label: "Buyer Inquiries" },
          { id: "money", label: "Payouts" },
          { id: "matches", label: "Matches" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id as typeof filterTab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              filterTab === tab.id
                ? "bg-[#0F766E] text-white shadow-xs"
                : "text-[#5B6B65] hover:text-[#14211C]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3. Notifications List */}
      <div className="flex flex-col gap-3">
        {filteredNotifications.map((notif) => (
          <Card
            key={notif.id}
            onClick={() => handleMarkSingleRead(notif.id, notif.linkUrl)}
            className={`p-4 bg-white border rounded-2xl transition-all cursor-pointer hover:shadow-md flex items-start justify-between gap-4 ${
              !notif.isRead
                ? "border-[#0F766E]/40 shadow-xs ring-1 ring-[#0F766E]/10"
                : "border-[#E3E7E4] opacity-80"
            }`}
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  notif.severity === "urgent"
                    ? "bg-[#FBE0DC]"
                    : notif.severity === "warning"
                    ? "bg-[#FEF3C7]"
                    : "bg-[#E3F2EF]"
                }`}
              >
                {getNotificationIcon(notif.type)}
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm text-[#14211C]">
                    {notif.title}
                  </span>
                  {!notif.isRead && (
                    <span className="size-2 rounded-full bg-[#0F766E]" />
                  )}
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full uppercase ${
                      notif.severity === "urgent"
                        ? "bg-[#FBE0DC] text-[#8F2A1D]"
                        : notif.severity === "warning"
                        ? "bg-[#FEF3C7] text-[#8A4B00]"
                        : "bg-[#F1F5F9] text-[#64748B]"
                    }`}
                  >
                    {notif.severity}
                  </span>
                </div>

                <p className="text-xs text-[#5B6B65] leading-relaxed">
                  {notif.message}
                </p>

                <div className="text-[11px] text-[#9BA8A4] pt-0.5">
                  {notif.createdAt
                    ? `${new Date(notif.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })} · ${new Date(notif.createdAt).toLocaleDateString([], { month: "short", day: "numeric" })}`
                    : notif.timeAgo || "Recently"}
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="text-[11px] font-bold text-[#0F766E] border-[#CCFBF1] hover:bg-[#E3F2EF] shrink-0"
              onClick={(e) => {
                e.stopPropagation();
                handleMarkSingleRead(notif.id, notif.linkUrl);
              }}
            >
              View →
            </Button>
          </Card>
        ))}

        {filteredNotifications.length === 0 && (
          <Card className="p-12 text-center bg-white border border-[#E3E7E4] rounded-2xl flex flex-col items-center justify-center gap-2">
            <Bell className="size-8 text-[#0F766E]/40" />
            <h3 className="font-bold text-base text-[#14211C]">No notifications</h3>
            <p className="text-xs text-[#5B6B65]">
              You are all caught up! No alerts match your current filter.
            </p>
          </Card>
        )}
      </div>

      {/* 4. Daily Morning WhatsApp Digest Config (Screen 20 Spec) */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-[#E3F2EF] text-[#0F766E] shrink-0">
            <MessageSquare className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm text-[#14211C]">Daily Morning WhatsApp Digest</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Scheduled 8:30 AM
              </span>
            </div>
            <p className="text-xs text-[#5B6B65] mt-0.5 max-w-xl">
              Sends {activeAgent.name || "the active user"} an automated WhatsApp summary of today&apos;s site visits, overdue buyer tasks, and top inquiries before business hours.
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={() => {
            setDailyDigestEnabled(!dailyDigestEnabled);
            toast.success(
              dailyDigestEnabled
                ? "Daily WhatsApp Digest paused"
                : "Daily WhatsApp Digest enabled for 8:30 AM"
            );
          }}
          variant={dailyDigestEnabled ? "default" : "outline"}
          className={`text-xs font-bold rounded-xl px-4 py-2 cursor-pointer transition-all ${
            dailyDigestEnabled
              ? "bg-[#0F766E] hover:bg-[#0d655e] text-white"
              : "border-[#E3E7E4] text-[#5B6B65]"
          }`}
        >
          {dailyDigestEnabled ? "Active (8:30 AM)" : "Enable Digest"}
        </Button>
      </Card>
    </div>
  );
}
