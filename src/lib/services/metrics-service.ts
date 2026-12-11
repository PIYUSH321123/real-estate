import {
  Lead,
  SiteVisit,
  FollowUpTask,
  Deal,
  DashboardMetrics,
  DailyChartPoint,
  ChannelMixPoint,
  UserRole,
} from "@/types/real-estate";

export interface MetricsOptions {
  period: "today" | "7d" | "30d";
  role: "agent" | "owner" | UserRole;
  currentUserName?: string;
}

export class MetricsService {
  /**
   * Compute unified dashboard KPIs, sidebar badges, and chart series.
   */
  static computeMetrics(
    leads: Lead[],
    siteVisits: SiteVisit[],
    followUps: FollowUpTask[],
    deals: Deal[],
    options: MetricsOptions
  ): DashboardMetrics {
    const isAgent = options.role === "agent" || options.role === "SALES_AGENT";
    const userName = (options.currentUserName || "").toLowerCase().trim();

    // 1. Role-scoping filter
    const scopedLeads = isAgent && userName
      ? leads.filter((l) => (l.assignedAgent || "").toLowerCase().trim() === userName)
      : isAgent
        ? []
        : leads;

    const scopedVisits = isAgent && userName
      ? siteVisits.filter((v) => (v.agentName || "").toLowerCase().trim() === userName)
      : isAgent
        ? []
        : siteVisits;

    const scopedFollowUps = isAgent && userName
      ? followUps.filter((t) => (t.agentName || "").toLowerCase().trim() === userName)
      : isAgent
        ? []
        : followUps;

    const scopedDeals = isAgent && userName
      ? deals.filter((d) => (d.agentName || "").toLowerCase().trim() === userName)
      : isAgent
        ? []
        : deals;

    // 2. Compute Follow-ups KPI & Badges
    const overdueTasks = scopedFollowUps.filter((t) => t.status === "Overdue");
    const dueTodayTasks = scopedFollowUps.filter((t) => t.status === "Due today");
    const totalDueOrOverdue = overdueTasks.length + dueTodayTasks.length;

    // 3. Compute Site Visits KPI
    const todayIso = new Date().toISOString().split("T")[0];
    const confirmedVisits = scopedVisits.filter((v) => v.status === "Confirmed");
    const todayVisits = scopedVisits.filter(
      (v) => v.date === todayIso || v.date.toLowerCase().includes("today")
    );

    // 4. Compute Pipeline Value & Active Deals
    const activePipelineLeads = scopedLeads.filter(
      (l) => l.status !== "Won" && l.status !== "Lost" && (l.status as string) !== "Closed"
    );
    const pipelineSum = activePipelineLeads.reduce((acc, curr) => {
      const rupeeVal =
        curr.budgetMax ||
        curr.budgetMin ||
        (curr.budgetPaise ? Number(curr.budgetPaise) / 100 : 0);
      return acc + (Number.isFinite(rupeeVal) ? rupeeVal : 0);
    }, 0);

    const pipelineDisplay =
      pipelineSum >= 10000000
        ? `₹${(pipelineSum / 10000000).toFixed(2)} Cr`
        : pipelineSum > 0
          ? `₹${Math.round(pipelineSum / 100000)} L`
          : "₹0";

    const activeNegotiations = scopedLeads.filter((l) => l.status === "Negotiation").length;

    // 5. Compute Period-scoped New Leads
    let periodLeadCount = scopedLeads.length;
    let periodChangePct = 0;
    if (scopedLeads.length === 0) {
      periodLeadCount = 0;
      periodChangePct = 0;
    } else if (options.period === "today") {
      const todayStr = new Date().toDateString();
      const yestStr = new Date(Date.now() - 86400000).toDateString();
      periodLeadCount = scopedLeads.filter((l) => new Date(l.createdAt).toDateString() === todayStr).length;
      const yestCount = scopedLeads.filter((l) => new Date(l.createdAt).toDateString() === yestStr).length;
      periodChangePct = yestCount > 0 ? Math.round(((periodLeadCount - yestCount) / yestCount) * 100) : 0;
    } else if (options.period === "7d") {
      const sevenDaysAgo = Date.now() - 7 * 86400000;
      const fourteenDaysAgo = Date.now() - 14 * 86400000;
      periodLeadCount = scopedLeads.filter((l) => new Date(l.createdAt).getTime() >= sevenDaysAgo).length;
      const prev7 = scopedLeads.filter((l) => {
        const ts = new Date(l.createdAt).getTime();
        return ts >= fourteenDaysAgo && ts < sevenDaysAgo;
      }).length;
      periodChangePct = prev7 > 0 ? Math.round(((periodLeadCount - prev7) / prev7) * 100) : 0;
    }

    // 6. Sidebar Badges (One source of truth!)
    const activeLeadsBadge = scopedLeads.filter(
      (l) => l.status !== "Won" && l.status !== "Lost" && (l.status as string) !== "Closed"
    ).length;
    const followUpsBadgeText = overdueTasks.length > 0 ? `${overdueTasks.length} overdue` : `${totalDueOrOverdue}`;
    const siteVisitsBadge = todayVisits.length > 0 ? todayVisits.length : confirmedVisits.length;

    // 7. Dynamic "Leads this week" chart points (Mon to Sun)
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const todayDayIndex = (new Date().getDay() + 6) % 7; // Monday = 0
    const leadsThisWeek: DailyChartPoint[] = days.map((day, idx) => ({
      day,
      current: 0,
      previous: 0,
      isToday: idx === todayDayIndex,
    }));

    if (scopedLeads.length > 0) {
      scopedLeads.forEach((l) => {
        const created = new Date(l.createdAt);
        const dayIdx = (created.getDay() + 6) % 7;
        if (dayIdx >= 0 && dayIdx < leadsThisWeek.length) {
          leadsThisWeek[dayIdx].current += 1;
        }
      });
    }

    // 8. Inbound Channel Mix
    const channelCounts: Record<string, number> = {
      Ads: 0,
      Portals: 0,
      WhatsApp: 0,
      "Walk-in": 0,
    };

    scopedLeads.forEach((l) => {
      const src = l.source || "Website";
      let key = "Portals";
      if (src.includes("Ad") || src.includes("Facebook") || src.includes("Instagram")) key = "Ads";
      else if (src.includes("WhatsApp")) key = "WhatsApp";
      else if (src.includes("Walk-in") || src.includes("Referral")) key = "Walk-in";
      else if (src.includes("Website")) key = "Website";
      else key = "Portals";

      channelCounts[key] = (channelCounts[key] || 0) + 1;
    });

    const totalChannels = Object.values(channelCounts).reduce((a, b) => a + b, 0);
    const inboundChannelMix: ChannelMixPoint[] = [
      {
        channel: "Ads",
        count: channelCounts["Ads"] || 0,
        pct: totalChannels > 0 ? Math.round(((channelCounts["Ads"] || 0) / totalChannels) * 100) : 0,
      },
      {
        channel: "Portals",
        count: channelCounts["Portals"] || 0,
        pct: totalChannels > 0 ? Math.round(((channelCounts["Portals"] || 0) / totalChannels) * 100) : 0,
      },
      {
        channel: "WhatsApp",
        count: channelCounts["WhatsApp"] || 0,
        pct: totalChannels > 0 ? Math.round(((channelCounts["WhatsApp"] || 0) / totalChannels) * 100) : 0,
      },
      {
        channel: "Walk-in",
        count: channelCounts["Walk-in"] || 0,
        pct: totalChannels > 0 ? Math.round(((channelCounts["Walk-in"] || 0) / totalChannels) * 100) : 0,
      },
    ];

    // Normalize percentages to sum to 100
    const currentSum = inboundChannelMix.reduce((a, b) => a + b.pct, 0);
    if (currentSum > 0 && currentSum !== 100) {
      inboundChannelMix[0].pct += 100 - currentSum;
    }

    return {
      kpis: {
        newLeads: {
          count: periodLeadCount,
          changePct: periodChangePct,
          subtitle: `${periodLeadCount} in pipeline (${options.period.toUpperCase()})`,
        },
        siteVisits: {
          count: confirmedVisits.length,
          todayCount: todayVisits.length,
          subtitle: `${todayVisits.length} scheduled today`,
        },
        followUps: {
          count: totalDueOrOverdue,
          overdueCount: overdueTasks.length,
          subtitle: `${overdueTasks.length} overdue tasks pending`,
        },
        pipelineValue: {
          amount: pipelineSum,
          display: pipelineDisplay,
          activeDeals: activeNegotiations,
          subtitle: `${activeNegotiations} deals in active negotiation`,
        },
      },
      badges: {
        leads: activeLeadsBadge,
        followUps: followUpsBadgeText,
        siteVisits: siteVisitsBadge,
      },
      leadsThisWeek,
      inboundChannelMix,
    };
  }
}
