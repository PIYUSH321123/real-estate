"use client";

import * as React from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { handleSmartCall, handleSmartWhatsApp } from "@/lib/utils/contact-actions";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Filter,
  MessageSquare,
  MoreVertical,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  User,
  Users,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCrmStore } from "@/hooks/use-crm-store";
import { useActiveAgent, useAgentList } from "@/hooks/use-active-agent";
import {
  FollowUpTask,
  TaskPriority,
  TaskStatus,
  TaskType,
} from "@/types/real-estate";
import { toast } from "sonner";

function FollowUpsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const filterQuery = searchParams.get("filter");

  const { followUps, leads, store } = useCrmStore();

  React.useEffect(() => {
    store.syncFromServer();
    store.evaluateAutomationRules();
  }, [store]);

  const activeAgent = useActiveAgent();
  const agents = useAgentList();

  // View scoping: Manager / Owner View vs Agent View
  const [roleView, setRoleView] = React.useState<"agent" | "owner">("owner");

  // Filtering
  const queryKey = filterQuery || "";
  const derivedFilterTab =
    queryKey === "overdue" ||
    queryKey === "today" ||
    queryKey === "upcoming" ||
    queryKey === "completed"
      ? queryKey
      : "all";
  const [statusTabOverride, setStatusTabOverride] = React.useState<{
    query: string;
    tab: "all" | "today" | "overdue" | "upcoming" | "completed";
  } | null>(null);
  const statusTab =
    statusTabOverride && statusTabOverride.query === queryKey
      ? statusTabOverride.tab
      : derivedFilterTab;
  const setStatusTab = (tab: "all" | "today" | "overdue" | "upcoming" | "completed") => {
    setStatusTabOverride({ query: queryKey, tab });
  };
  const [priorityFilter, setPriorityFilter] = React.useState("all");
  const [agentFilter, setAgentFilter] = React.useState("all");
  const [searchTerm, setSearchTerm] = React.useState("");

  // Add Task Modal
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [selectedLeadId, setSelectedLeadId] = React.useState("");
  const [taskLeadName, setTaskLeadName] = React.useState("");
  const [taskDesc, setTaskDesc] = React.useState("");
  const [taskType, setTaskType] = React.useState<TaskType>("call");
  const [taskPriority, setTaskPriority] = React.useState<TaskPriority>("High");
  const [taskAgentOverride, setTaskAgentOverride] = React.useState<string | null>(null);
  const taskAgent = taskAgentOverride ?? activeAgent.name;
  const setTaskAgent = setTaskAgentOverride;
  const [taskDate, setTaskDate] = React.useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [taskTime, setTaskTime] = React.useState("Today 3:00 PM");

  // Dynamic Scorecards from Store
  const scorecards = React.useMemo(() => {
    return store.getAgentScorecards();
  }, [store, followUps]);

  // Scoped Tasks based on Agent vs Manager
  const scopedTasks = React.useMemo(() => {
    if (roleView === "agent") {
      return followUps.filter(
        (t) =>
          (t.agentName || "").toLowerCase().trim() === activeAgent.name.toLowerCase().trim() ||
          (t.agentName || "").toLowerCase().includes(activeAgent.firstName.toLowerCase()) ||
          !t.agentName
      );
    }
    return followUps;
  }, [followUps, roleView, activeAgent.name, activeAgent.firstName]);

  // Filtered Tasks
  const filteredTasks = React.useMemo(() => {
    return scopedTasks.filter((t) => {
      // 1. Status Tab filter
      if (statusTab === "today" && t.status !== "Due today") return false;
      if (statusTab === "overdue" && t.status !== "Overdue") return false;
      if (statusTab === "upcoming" && t.status !== "Upcoming") return false;
      if (statusTab === "completed" && t.status !== "Completed") return false;

      // 2. Priority filter
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;

      // 3. Agent filter
      if (
        agentFilter !== "all" &&
        (t.agentName || "").toLowerCase().trim() !== agentFilter.toLowerCase().trim()
      ) {
        return false;
      }

      // 4. Search query
      const term = searchTerm.toLowerCase().trim();
      if (term) {
        const matchName = (t.leadName || "").toLowerCase().includes(term);
        const matchTask = (t.task || "").toLowerCase().includes(term);
        const matchAgent = (t.agentName || "").toLowerCase().includes(term);
        if (!matchName && !matchTask && !matchAgent) return false;
      }

      return true;
    });
  }, [scopedTasks, statusTab, priorityFilter, searchTerm]);

  // KPI Metrics
  const dueTodayCount = scopedTasks.filter((t) => t.status === "Due today").length;
  const overdueCount = scopedTasks.filter((t) => t.status === "Overdue").length;
  const completedCount = scopedTasks.filter((t) => t.status === "Completed").length;
  const avgTurnaround =
    completedCount + overdueCount === 0
      ? 0
      : Math.round((completedCount / (completedCount + overdueCount)) * 100);

  // Quick Action: Mark Task Done
  const handleMarkDone = async (task: FollowUpTask) => {
    const actor = activeAgent.name || "User";
    const updated = await store.completeTask(task.id, actor, activeAgent.userRole || "SALES_AGENT");
    if (!updated) return;
    toast.success("Task Marked as Completed", {
      description: `Follow-up for ${task.leadName} has been logged in lead activities.`,
    });
  };

  // Quick Action: Snooze Task
  const handleSnooze = async (task: FollowUpTask, preset: "4h" | "tomorrow" | "next_week") => {
    const actor = activeAgent.name || "User";
    const updated = await store.snoozeTask(task.id, preset, actor);
    if (!updated) return;
    const label =
      preset === "4h"
        ? "4 hours"
        : preset === "tomorrow"
        ? "Tomorrow 10:00 AM"
        : "Next week";
    toast.info("Task Snoozed", {
      description: `Follow-up for ${task.leadName} rescheduled to ${label}.`,
    });
  };

  // Quick Action: Add New Task
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskLeadName.trim() || !taskDesc.trim()) return;

    const matchedLead = leads.find(
      (l) => l.name.toLowerCase() === taskLeadName.toLowerCase().trim()
    );

    const created = await store.createFollowUp({
      leadId: matchedLead?.id || selectedLeadId || "",
      leadName: taskLeadName.trim(),
      leadMobile: matchedLead?.mobile,
      leadBhk: matchedLead?.bhk,
      leadLocality: matchedLead?.locality,
      task: taskDesc.trim(),
      taskType,
      priority: taskPriority,
      agentName: taskAgent,
      dueDate: taskDate,
      dueTime: taskTime || "Today",
      status: "Due today",
    });
    if (!created) return;

    toast.success("Follow-up Task Scheduled", {
      description: `${created.task} assigned to ${created.agentName}.`,
    });

    // Reset form
    setTaskLeadName("");
    setTaskDesc("");
    setDialogOpen(false);
  };

  // Task type icon helper
  const getTaskTypeIcon = (type?: TaskType) => {
    switch (type) {
      case "whatsapp":
        return <MessageSquare className="size-3.5 text-[#25D366]" />;
      case "site_visit_prep":
        return <Calendar className="size-3.5 text-[#0F766E]" />;
      case "stale_revival":
        return <Sparkles className="size-3.5 text-[#D97706]" />;
      case "call":
      default:
        return <Phone className="size-3.5 text-[#0F766E]" />;
    }
  };

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
            Agent Follow-up Tracker
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Monitor agent responsiveness, overdue communications, and on-time task execution.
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

          {/* Add Task Button */}
          <Button
            onClick={() => setDialogOpen(true)}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="size-4" />
            <span>Add task</span>
          </Button>
        </div>
      </div>

      {/* 2. KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-xs font-bold text-[#5B6B65]">Due today</div>
          <div className="text-3xl font-black text-[#14211C] my-1">
            {dueTodayCount}
          </div>
          <span className="text-xs text-[#0F766E] font-semibold flex items-center gap-1">
            <Clock className="size-3" />
            {roleView === "agent" ? `Assigned to ${activeAgent.firstName || "me"}` : "Across team"}
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-xs font-bold text-[#5B6B65]">Overdue</div>
          <div className="text-3xl font-black text-[#8F2A1D] my-1">
            {overdueCount}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FBE0DC] text-[#8F2A1D]">
            <AlertCircle className="size-3" />
            Requires urgent action
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-xs font-bold text-[#5B6B65]">Done this week</div>
          <div className="text-3xl font-black text-[#14211C] my-1">
            {completedCount}
          </div>
          <span className="text-xs text-[#0B4F49] font-bold flex items-center gap-1">
            <CheckCircle2 className="size-3 text-[#0F766E]" />
            {avgTurnaround}% average turnaround
          </span>
        </Card>
      </div>

      {/* 3. Main Split View: Scorecard & Task Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (1 col): Dynamic Agent Scorecard */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="font-bold text-base text-[#14211C]">Agent scorecard</h2>
              <p className="text-xs text-[#5B6B65]">Ranked by on-time completion %</p>
            </div>
            <TrendingUp className="size-4 text-[#0F766E]" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                  <th className="py-2.5 px-2 font-bold">Agent</th>
                  <th className="py-2.5 px-2 font-bold text-center">Open</th>
                  <th className="py-2.5 px-2 font-bold text-center">Overdue</th>
                  <th className="py-2.5 px-2 font-bold text-right">On-time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1EF]">
                {scorecards.map((agent) => (
                  <tr key={agent.id} className="hover:bg-[#F9FAF9] transition-colors">
                    <td className="py-3 px-2 font-bold text-[#14211C] flex items-center gap-2">
                      <div className="size-6 rounded-full bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center text-[10px] font-black border border-[#CCFBF1]">
                        {agent.name.split(" ").map((n) => n[0]).join("")}
                      </div>
                      <div className="truncate">
                        <span className="block truncate font-bold text-[12px]">{agent.name}</span>
                        <span className="block text-[10px] text-[#5B6B65] font-normal truncate">
                          {agent.closedDeals} deals ({agent.revenueGenerated})
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center text-[#5B6B65] font-bold">
                      {agent.openTasks}
                    </td>
                    <td className="py-3 px-2 text-center">
                      {agent.overdueTasks > 0 ? (
                        <span className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FBE0DC] text-[#8F2A1D]">
                          {agent.overdueTasks}
                        </span>
                      ) : (
                        <span className="text-[#9BA8A4] font-semibold">0</span>
                      )}
                    </td>
                    <td className="py-3 px-2 text-right">
                      <span
                        className={`font-black text-xs ${
                          agent.onTimeRate >= 90
                            ? "text-[#0F766E]"
                            : agent.onTimeRate >= 70
                            ? "text-[#8A4B00]"
                            : "text-[#8F2A1D]"
                        }`}
                      >
                        {agent.onTimeRate}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Right Column (2 cols): Interactive Task Queue */}
        <Card className="lg:col-span-2 p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex flex-col gap-4">
          {/* Queue Top Bar: Status Tabs & Search */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            {/* Status Pills */}
            <div className="flex items-center gap-1.5 bg-[#F6F7F5] p-1 rounded-xl border border-[#E3E7E4] overflow-x-auto w-full sm:w-auto">
              {[
                { id: "all", label: "All Tasks" },
                { id: "today", label: `Due Today (${dueTodayCount})` },
                { id: "overdue", label: `Overdue (${overdueCount})` },
                { id: "upcoming", label: "Upcoming" },
                { id: "completed", label: `Done (${completedCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusTab(tab.id as typeof statusTab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    statusTab === tab.id
                      ? "bg-[#0F766E] text-white shadow-xs"
                      : "text-[#5B6B65] hover:text-[#14211C]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {/* Agent Filter (if in manager view) */}
              {roleView === "owner" && (
                <div className="w-36 shrink-0">
                  <Select value={agentFilter} onValueChange={setAgentFilter}>
                    <SelectTrigger className="w-full h-8 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-lg">
                      <SelectValue placeholder="All Agents">
                        {agentFilter === "all" ? "All Agents" : agentFilter}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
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

              {/* Priority Filter */}
              <div className="w-36 shrink-0">
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="w-full h-8 text-xs font-semibold bg-white border border-[#D1D5DB] rounded-lg">
                    <SelectValue placeholder="All Priorities">
                      {priorityFilter === "all" ? "All Priorities" : `${priorityFilter} Priority`}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
                    <SelectItem value="all">All Priorities</SelectItem>
                    <SelectItem value="High">High Priority</SelectItem>
                    <SelectItem value="Medium">Medium Priority</SelectItem>
                    <SelectItem value="Low">Low Priority</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Search bar */}
          <div className="relative w-full">
            <Search className="absolute left-3 top-2.5 size-4 text-[#5B6B65]" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search tasks by client name, action, or agent..."
              className="pl-9 h-9 text-xs bg-[#F6F7F5] border-[#E3E7E4] rounded-xl"
            />
          </div>

          {/* Tasks List Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                  <th className="py-2.5 px-3 font-bold">Client / Lead</th>
                  <th className="py-2.5 px-3 font-bold">Action Item</th>
                  <th className="py-2.5 px-3 font-bold">Agent</th>
                  <th className="py-2.5 px-3 font-bold">Deadline</th>
                  <th className="py-2.5 px-3 font-bold text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1EF]">
                {filteredTasks.map((t) => (
                  <tr
                    key={t.id}
                    className={`hover:bg-[#F9FAF9] transition-colors ${
                      t.status === "Completed" ? "opacity-60 bg-[#FAFAFA]" : ""
                    }`}
                  >
                    {/* Client Name & Phone */}
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#14211C] hover:text-[#0F766E] transition-colors cursor-pointer">
                        {t.leadName}
                      </div>
                      <div className="text-[11px] text-[#5B6B65] flex items-center gap-1.5">
                        {t.leadMobile || "Phone unavailable"}
                        {t.leadBhk && (
                          <span className="text-[10px] bg-[#EEF1EF] px-1 rounded">
                            {t.leadBhk}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Task Description & Type */}
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 font-semibold text-[#14211C]">
                        {getTaskTypeIcon(t.taskType)}
                        <span className="truncate max-w-[220px]">{t.task}</span>
                      </div>
                      {t.priority && (
                        <span
                          className={`inline-block text-[9px] font-bold uppercase px-1 rounded mt-0.5 ${
                            t.priority === "High"
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}
                        >
                          {t.priority}
                        </span>
                      )}
                    </td>

                    {/* Agent */}
                    <td className="py-3 px-3">
                      <span className="font-semibold text-[#14211C]">
                        {t.agentName.split(" ")[0]}
                      </span>
                    </td>

                    {/* Deadline Status Badge */}
                    <td className="py-3 px-3">
                      {t.status === "Overdue" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FBE0DC] text-[#8F2A1D]">
                          <AlertCircle className="size-3" />
                          Overdue {t.overdueDays ? `${t.overdueDays}d` : ""}
                        </span>
                      ) : t.status === "Completed" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          <Check className="size-3" />
                          Done
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#E3F2EF] text-[#0B4F49]">
                          <Clock className="size-3" />
                          {t.dueTime || t.dueDate}
                        </span>
                      )}
                    </td>

                    {/* Inline Quick Action Buttons */}
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Mark Done Button */}
                        {t.status !== "Completed" && (
                          <button
                            type="button"
                            onClick={() => handleMarkDone(t)}
                            className="p-1.5 rounded-lg bg-[#E6F4F1] hover:bg-[#0F766E] text-[#0F766E] hover:text-white transition-all cursor-pointer"
                            title="Mark task done"
                          >
                            <Check className="size-3.5" />
                          </button>
                        )}

                        {/* WhatsApp Shortcut */}
                        {t.leadMobile && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSmartWhatsApp({
                                phone: t.leadMobile,
                                leadId: t.leadId,
                                navigate: (path) => router.push(path),
                              })
                            }
                            className="p-1.5 rounded-lg bg-[#F6F7F5] hover:bg-[#25D366]/10 text-[#5B6B65] hover:text-[#25D366] transition-colors cursor-pointer"
                            title="WhatsApp buyer"
                          >
                            <MessageSquare className="size-3.5" />
                          </button>
                        )}

                        {/* Phone Call Shortcut */}
                        {t.leadMobile && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSmartCall({
                                phone: t.leadMobile,
                                leadId: t.leadId,
                                navigate: (path) => router.push(path),
                              })
                            }
                            className="p-1.5 rounded-lg bg-[#F6F7F5] hover:bg-[#0F766E]/10 text-[#5B6B65] hover:text-[#0F766E] transition-colors cursor-pointer"
                            title="Call buyer"
                          >
                            <Phone className="size-3.5" />
                          </button>
                        )}

                        {/* Snooze & More Dropdown */}
                        {t.status !== "Completed" && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="p-1.5 rounded-lg bg-[#F6F7F5] hover:bg-[#EEF1EF] text-[#5B6B65] cursor-pointer"
                                title="Snooze or options"
                              >
                                <MoreVertical className="size-3.5" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48 bg-white border border-[#E3E7E4] shadow-xl rounded-xl p-1.5 z-50">
                              <DropdownMenuLabel className="text-[10px] font-bold uppercase text-[#5B6B65] px-2.5 py-1">
                                Snooze Task
                              </DropdownMenuLabel>
                              <DropdownMenuItem
                                onSelect={() => handleSnooze(t, "4h")}
                                onClick={() => handleSnooze(t, "4h")}
                                className="text-xs font-semibold py-2 px-2.5 rounded-lg hover:bg-[#E6F4F1] hover:text-[#0F766E] cursor-pointer text-[#14211C] transition-colors"
                              >
                                <span>+4 Hours later</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() => handleSnooze(t, "tomorrow")}
                                onClick={() => handleSnooze(t, "tomorrow")}
                                className="text-xs font-semibold py-2 px-2.5 rounded-lg hover:bg-[#E6F4F1] hover:text-[#0F766E] cursor-pointer text-[#14211C] transition-colors"
                              >
                                <span>Tomorrow 10:00 AM</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() => handleSnooze(t, "next_week")}
                                onClick={() => handleSnooze(t, "next_week")}
                                className="text-xs font-semibold py-2 px-2.5 rounded-lg hover:bg-[#E6F4F1] hover:text-[#0F766E] cursor-pointer text-[#14211C] transition-colors"
                              >
                                <span>Next Week (+7 days)</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}

                {filteredTasks.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-[#9BA8A4]">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <CheckCircle2 className="size-8 text-[#0F766E]/40" />
                        <span className="font-bold text-sm text-[#14211C]">
                          No tasks in this view
                        </span>
                        <span className="text-xs text-[#5B6B65]">
                          All clear! No pending follow-ups matching current filters.
                        </span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* 4. Add Task Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl shadow-xl">
          <form onSubmit={handleCreateTask}>
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Schedule Follow-up Task
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Assign an automated or manual follow-up action to keep buyer communication on-time.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3 py-4 text-xs">
              <div className="space-y-1">
                <Label htmlFor="lead-name" className="font-bold text-[#14211C]">
                  Client / Lead Name *
                </Label>
                <Input
                  id="lead-name"
                  value={taskLeadName}
                  onChange={(e) => setTaskLeadName(e.target.value)}
                  placeholder="Client full name"
                  required
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="task-desc" className="font-bold text-[#14211C]">
                  Task Action / Note *
                </Label>
                <Input
                  id="task-desc"
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="e.g. Discuss revised payment plan on WhatsApp"
                  required
                  className="h-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Task Type</Label>
                  <Select value={taskType} onValueChange={(v) => setTaskType(v as TaskType)}>
                    <SelectTrigger className="h-9 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
                      <SelectItem value="call">Phone Call</SelectItem>
                      <SelectItem value="whatsapp">WhatsApp Follow-up</SelectItem>
                      <SelectItem value="site_visit_prep">Site Visit Prep</SelectItem>
                      <SelectItem value="document_collect">Document Collection</SelectItem>
                      <SelectItem value="stale_revival">Stale Buyer Revival</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Priority</Label>
                  <Select value={taskPriority} onValueChange={(v) => setTaskPriority(v as TaskPriority)}>
                    <SelectTrigger className="h-9 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
                      <SelectItem value="High">High Priority</SelectItem>
                      <SelectItem value="Medium">Medium Priority</SelectItem>
                      <SelectItem value="Low">Low Priority</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Assigned Agent</Label>
                  <Select value={taskAgent} onValueChange={setTaskAgent}>
                    <SelectTrigger className="h-9 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
                      {agents.map((ag) => (
                        <SelectItem key={ag.name} value={ag.name}>
                          {ag.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="due-date" className="font-bold text-[#14211C]">Due Date</Label>
                  <Input
                    id="due-date"
                    type="date"
                    value={taskDate}
                    onChange={(e) => setTaskDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold text-xs"
              >
                Create Task
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function FollowUpsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex-1 w-full min-w-0 p-8 bg-[#F6F7F5] min-h-screen text-[#5B6B65] text-sm">
          Loading follow-up engine...
        </div>
      }
    >
      <FollowUpsContent />
    </React.Suspense>
  );
}
