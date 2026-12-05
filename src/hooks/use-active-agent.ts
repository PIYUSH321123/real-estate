"use client";

import * as React from "react";
import { UserRole } from "@/types/real-estate";
import { crmStore } from "@/lib/store/crm-store";

export interface ActiveAgent {
  name: string;
  firstName: string;
  email: string;
  role: string;
  userRole?: UserRole;
  territory: string;
  phone: string;
  avatar: string;
  initials: string;
  authenticated: boolean;
}

export interface AgentProfile {
  name: string;
  firstName: string;
  email: string;
  role: string;
  userRole?: UserRole;
  territory: string;
  phone: string;
  initials: string;
  bg?: string;
  avatar?: string;
}

// Team directory is hydrated dynamically from authenticated workspace / API rather than hard-coded demo users.
export const INITIAL_AGENTS: AgentProfile[] = [];

export const DEFAULT_AGENT: ActiveAgent = {
  name: "",
  firstName: "",
  email: "",
  role: "",
  userRole: undefined,
  territory: "",
  phone: "",
  avatar: "",
  initials: "",
  authenticated: false,
};

function parseStoredAgent(raw: string | null): ActiveAgent {
  if (!raw) return DEFAULT_AGENT;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== "object" || !p.name) return DEFAULT_AGENT;
    const name = String(p.name).trim();
    const firstName = name.split(" ")[0] || name;
    const initials =
      name
        .split(" ")
        .filter(Boolean)
        .map((part: string) => part[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "";

    return {
      name,
      firstName,
      email: p.email || "",
      role: p.role || "Property Consultant",
      userRole: p.userRole,
      territory: p.territory || "",
      phone: p.phone || "",
      avatar: p.avatar || "",
      initials,
      authenticated: Boolean(p.authenticated),
    };
  } catch {
    return DEFAULT_AGENT;
  }
}

export function getRegisteredAgents(): AgentProfile[] {
  if (typeof window === "undefined") return INITIAL_AGENTS;

  const map = new Map<string, AgentProfile>();

  try {
    const stored = localStorage.getItem("gharsetu_agents");
    if (stored) {
      const parsed: AgentProfile[] = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        for (const ag of parsed) {
          if (ag && typeof ag.name === "string" && ag.name.trim()) {
            map.set(ag.name.toLowerCase().trim(), {
              name: ag.name.trim(),
              firstName: ag.name.trim().split(" ")[0] || ag.name.trim(),
              email: ag.email || "",
              role: ag.role || "Property Consultant",
              userRole: ag.userRole,
              territory: ag.territory || "",
              phone: ag.phone || "",
              initials:
                ag.name
                  .trim()
                  .split(" ")
                  .filter(Boolean)
                  .map((p) => p[0])
                  .join("")
                  .toUpperCase()
                  .slice(0, 2) || "AG",
              bg: ag.bg || "bg-[#0F766E]",
              avatar: ag.avatar || "",
            });
          }
        }
      }
    }
  } catch {}

  const currentUser = crmStore.currentUser;
  if (currentUser && currentUser.name) {
    const key = currentUser.name.toLowerCase().trim();
    if (!map.has(key)) {
      map.set(key, {
        name: currentUser.name,
        firstName: currentUser.name.split(" ")[0] || currentUser.name,
        email: currentUser.email || "",
        role: currentUser.role || "ADMIN",
        userRole: currentUser.role,
        territory: "",
        phone: "",
        initials:
          currentUser.name
            .trim()
            .split(" ")
            .filter(Boolean)
            .map((p) => p[0])
            .join("")
            .toUpperCase()
            .slice(0, 2) || "U",
        bg: "bg-[#0F766E]",
        avatar: "",
      });
    }
  }

  for (const s of crmStore.agentMiniSites) {
    if (s.agentName && !map.has(s.agentName.toLowerCase().trim())) {
      map.set(s.agentName.toLowerCase().trim(), {
        name: s.agentName,
        firstName: s.agentName.split(" ")[0] || s.agentName,
        email: s.agentEmail || "",
        role: "Sales Agent",
        territory: "",
        phone: s.whatsappPhone || "",
        initials:
          s.agentName
            .trim()
            .split(" ")
            .filter(Boolean)
            .map((p) => p[0])
            .join("")
            .toUpperCase()
            .slice(0, 2) || "AG",
        bg: "bg-[#0F766E]",
        avatar: "",
      });
    }
  }

  return Array.from(map.values());
}

function getEffectiveActiveAgent(): ActiveAgent {
  const currentUser = crmStore.currentUser;
  if (currentUser && currentUser.name) {
    const name = currentUser.name.trim();
    const firstName = name.split(" ")[0] || name;
    const initials =
      name
        .split(" ")
        .filter(Boolean)
        .map((p) => p[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "U";
    return {
      name,
      firstName,
      email: currentUser.email || "",
      role: currentUser.role || "ADMIN",
      userRole: currentUser.role,
      territory: "",
      phone: "",
      avatar: "",
      initials,
      authenticated: true,
    };
  }
  if (typeof window === "undefined") return DEFAULT_AGENT;
  return parseStoredAgent(localStorage.getItem("gharsetu_active_agent"));
}

export function useActiveAgent(): ActiveAgent {
  const [agent, setAgent] = React.useState<ActiveAgent>(() => getEffectiveActiveAgent());

  React.useEffect(() => {
    const handleSync = () => {
      setAgent(getEffectiveActiveAgent());
    };

    handleSync();
    const unsubStore = crmStore.subscribe(handleSync);
    window.addEventListener("storage", handleSync);
    window.addEventListener("gharsetu_agent_changed", handleSync);

    return () => {
      unsubStore();
      window.removeEventListener("storage", handleSync);
      window.removeEventListener("gharsetu_agent_changed", handleSync);
    };
  }, []);

  return agent;
}

export function useAgentList(): AgentProfile[] {
  const [agents, setAgents] = React.useState<AgentProfile[]>(() => {
    return getRegisteredAgents();
  });

  React.useEffect(() => {
    const handleSync = () => {
      setAgents(getRegisteredAgents());
    };

    handleSync();
    window.addEventListener("storage", handleSync);
    window.addEventListener("gharsetu_agent_changed", handleSync);

    return () => {
      window.removeEventListener("storage", handleSync);
      window.removeEventListener("gharsetu_agent_changed", handleSync);
    };
  }, []);

  return agents;
}

export function setActiveAgentSession(agentData: Partial<ActiveAgent> & { name: string }) {
  if (typeof window === "undefined") return;
  const name = agentData.name.trim();
  const firstName = name.split(" ")[0] || name;
  const initials =
    name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "AG";

  const session: ActiveAgent = {
    name,
    firstName,
    email: agentData.email || "",
    role: agentData.role || "Property Consultant",
    userRole: agentData.userRole,
    territory: agentData.territory || "",
    phone: agentData.phone || "",
    avatar: agentData.avatar || "",
    initials,
    authenticated: true,
  };

  try {
    localStorage.setItem("gharsetu_active_agent", JSON.stringify(session));
    localStorage.setItem("sg-user", JSON.stringify(session));
    document.cookie = `gharsetu_agent=${encodeURIComponent(session.name)}; path=/; max-age=604800`;

    const currentList = getRegisteredAgents();
    const existingIndex = currentList.findIndex(
      (a) => a.name.toLowerCase().trim() === name.toLowerCase().trim()
    );
    const newEntry: AgentProfile = {
      name,
      firstName,
      email: session.email,
      role: session.role,
      userRole: session.userRole,
      territory: session.territory,
      phone: session.phone,
      initials,
      bg: "bg-[#0F766E]",
      avatar: session.avatar,
    };

    if (existingIndex >= 0) {
      currentList[existingIndex] = newEntry;
    } else {
      currentList.push(newEntry);
    }
    localStorage.setItem("gharsetu_agents", JSON.stringify(currentList));

    window.dispatchEvent(new Event("gharsetu_agent_changed"));
  } catch (err) {
    console.warn("Failed to store agent session:", err);
  }
}
