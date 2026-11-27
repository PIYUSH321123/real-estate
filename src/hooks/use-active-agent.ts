"use client";

import * as React from "react";
import { UserRole } from "@/types/real-estate";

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

export const INITIAL_AGENTS: AgentProfile[] = [
  {
    name: "Anita Rao",
    firstName: "Anita",
    email: "anita.rao@gharsetu.com",
    role: "Agency Owner / Admin",
    userRole: "ADMIN",
    territory: "All Agency Territories & Operations",
    phone: "+91 98220 55667",
    initials: "AR",
    bg: "bg-[#1E3A8A]",
    avatar: "/avatars/anita.jpg",
  },
  {
    name: "Sameer Khan",
    firstName: "Sameer",
    email: "sameer.khan@gharsetu.com",
    role: "Sales Manager / Team Lead",
    userRole: "SALES_MANAGER",
    territory: "Baner & Wakad Team",
    phone: "+91 98220 11223",
    initials: "SK",
    bg: "bg-[#0F766E]",
    avatar: "/avatars/sameer.jpg",
  },
  {
    name: "Pooja Iyer",
    firstName: "Pooja",
    email: "pooja.iyer@gharsetu.com",
    role: "Field Sales Consultant",
    userRole: "SALES_AGENT",
    territory: "Kharadi & Koregaon Park 3BHKs",
    phone: "+91 98220 33445",
    initials: "PI",
    bg: "bg-[#8A4B00]",
    avatar: "/avatars/pooja.jpg",
  },
  {
    name: "Rahul Sharma",
    firstName: "Rahul",
    email: "rahul.sharma@gharsetu.com",
    role: "Pre-sales / Telecaller",
    userRole: "TELECALLER",
    territory: "Inbound Meta & Web Queue",
    phone: "+91 78230 77952",
    initials: "RS",
    bg: "bg-[#0284C7]",
    avatar: "/avatars/rahul.jpg",
  },
  {
    name: "Rohit Jain",
    firstName: "Rohit",
    email: "rohit.jain@gharsetu.com",
    role: "Marketing Manager",
    userRole: "MARKETING",
    territory: "Meta, Google & Portals Campaigns",
    phone: "+91 98220 77889",
    initials: "RJ",
    bg: "bg-[#047857]",
    avatar: "/avatars/rohit.jpg",
  },
  {
    name: "Vikram Verma",
    firstName: "Vikram",
    email: "vikram.verma@apexrealty.in",
    role: "Channel Partner / Co-broker",
    userRole: "CHANNEL_PARTNER",
    territory: "Pune Broker Network (Apex Realty)",
    phone: "+91 99220 88990",
    initials: "VV",
    bg: "bg-[#7C3AED]",
    avatar: "/avatars/vikram.jpg",
  },
];

export const DEFAULT_AGENT: ActiveAgent = {
  name: "Sameer Khan",
  firstName: "Sameer",
  email: "sameer.khan@gharsetu.com",
  role: "Sales Manager / Team Lead",
  userRole: "SALES_MANAGER",
  territory: "Baner & Wakad Team",
  phone: "+91 98220 11223",
  avatar: "/avatars/sameer.jpg",
  initials: "SK",
  authenticated: true,
};

function parseStoredAgent(raw: string | null): ActiveAgent {
  if (!raw) return DEFAULT_AGENT;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== "object" || !p.name) return DEFAULT_AGENT;
    const name = String(p.name).trim();
    const firstName = name.split(" ")[0] || name;
    const initials = name
      .split(" ")
      .filter(Boolean)
      .map((part: string) => part[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "AG";

    return {
      name,
      firstName,
      email: p.email || `${name.toLowerCase().replace(/\s+/g, ".")}@gharsetu.com`,
      role: p.role || "Property Consultant",
      territory: p.territory || "Pune Hub",
      phone: p.phone || "+91 98220 11223",
      avatar: p.avatar || "/avatars/sameer.jpg",
      initials,
      authenticated: p.authenticated ?? true,
    };
  } catch {
    return DEFAULT_AGENT;
  }
}

export function getRegisteredAgents(): AgentProfile[] {
  if (typeof window === "undefined") return INITIAL_AGENTS;

  const map = new Map<string, AgentProfile>();
  // 1. Load initial verified agents
  for (const ag of INITIAL_AGENTS) {
    map.set(ag.name.toLowerCase().trim(), ag);
  }

  // 2. Load stored agents from localStorage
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
              email: ag.email || `${ag.name.toLowerCase().replace(/\s+/g, ".")}@gharsetu.com`,
              role: ag.role || "Property Consultant",
              territory: ag.territory || "Pune Central",
              phone: ag.phone || "+91 98220 11223",
              initials: ag.name
                .trim()
                .split(" ")
                .filter(Boolean)
                .map((p) => p[0])
                .join("")
                .toUpperCase()
                .slice(0, 2) || "AG",
              bg: ag.bg || "bg-[#0F766E]",
              avatar: ag.avatar || "/avatars/sameer.jpg",
            });
          }
        }
      }
    }
  } catch {}

  // 3. Include active agent if not already present
  try {
    const activeRaw = localStorage.getItem("gharsetu_active_agent");
    if (activeRaw) {
      const parsed = JSON.parse(activeRaw);
      if (parsed && typeof parsed.name === "string" && parsed.name.trim()) {
        const key = parsed.name.toLowerCase().trim();
        if (!map.has(key)) {
          map.set(key, {
            name: parsed.name.trim(),
            firstName: parsed.name.trim().split(" ")[0] || parsed.name.trim(),
            email: parsed.email || `${parsed.name.toLowerCase().replace(/\s+/g, ".")}@gharsetu.com`,
            role: parsed.role || "Property Consultant",
            territory: parsed.territory || "Pune Central",
            phone: parsed.phone || "+91 98220 11223",
            initials: parsed.name
              .trim()
              .split(" ")
              .filter(Boolean)
              .map((p: string) => p[0])
              .join("")
              .toUpperCase()
              .slice(0, 2) || "AG",
            bg: "bg-[#0F766E]",
            avatar: parsed.avatar || "/avatars/sameer.jpg",
          });
        }
      }
    }
  } catch {}

  return Array.from(map.values());
}

export function useActiveAgent(): ActiveAgent {
  const [agent, setAgent] = React.useState<ActiveAgent>(() => {
    if (typeof window === "undefined") return DEFAULT_AGENT;
    return parseStoredAgent(localStorage.getItem("gharsetu_active_agent"));
  });

  React.useEffect(() => {
    const handleSync = () => {
      setAgent(parseStoredAgent(localStorage.getItem("gharsetu_active_agent")));
    };

    handleSync();
    window.addEventListener("storage", handleSync);
    window.addEventListener("gharsetu_agent_changed", handleSync);

    return () => {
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
  const initials = name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "AG";

  const session: ActiveAgent = {
    name,
    firstName,
    email: agentData.email || `${name.toLowerCase().replace(/\s+/g, ".")}@gharsetu.com`,
    role: agentData.role || "Property Consultant",
    territory: agentData.territory || "Pune Hub",
    phone: agentData.phone || "+91 98220 11223",
    avatar: agentData.avatar || "/avatars/sameer.jpg",
    initials,
    authenticated: true,
  };

  try {
    localStorage.setItem("gharsetu_active_agent", JSON.stringify(session));
    localStorage.setItem("sg-user", JSON.stringify(session));
    document.cookie = `gharsetu_agent=${encodeURIComponent(session.name)}; path=/; max-age=604800`;

    // Also persist into the registered agents roster
    const currentList = getRegisteredAgents();
    const existingIndex = currentList.findIndex(
      (a) => a.name.toLowerCase().trim() === name.toLowerCase().trim()
    );
    const newEntry: AgentProfile = {
      name,
      firstName,
      email: session.email,
      role: session.role,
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
