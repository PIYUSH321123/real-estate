"use client"

import * as React from "react"
import Link from "next/link"
import {
    ChevronDown,
    ChevronRight,
} from "lucide-react"

import { NavUser } from "@/app/(crm)/_navigation/nav-user"
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarTrigger,
    useSidebar,
} from "@/components/ui/sidebar"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { usePathname } from "next/navigation"
import { useCrmStore } from "@/hooks/use-crm-store"
import { MetricsService } from "@/lib/services/metrics-service"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { canAccessSidebarModule } from "@/lib/auth/rbac"
import { SITE_CONFIG } from "@/config/site-config"
import { CRM_SIDEBAR_GROUPS, CRM_UTILITY_NAV } from "@/config/crm-nav"
import { UserRole } from "@/types/real-estate"

const SIDEBAR_GROUPS = CRM_SIDEBAR_GROUPS

export function AppSidebar({
    ...props
}: React.ComponentProps<typeof Sidebar>) {
    const pathname = usePathname()
    const { open, state } = useSidebar()
    const isIconOnly = state === "collapsed"

    // Reactive store subscription and unified metrics calculation
    const { leads, siteVisits, followUps, deals, properties, currentUser } = useCrmStore()
    const mounted = React.useSyncExternalStore(
        () => () => {},
        () => true,
        () => false
    )

    // Persisted expanded group states
    const [collapsedGroups, setCollapsedGroups] = React.useState<Record<string, boolean>>(() => {
        if (typeof window === "undefined") return {}
        try {
            const stored = localStorage.getItem("gharsetu_sidebar_collapsed_groups")
            return stored ? JSON.parse(stored) : {}
        } catch {
            return {}
        }
    })

    const activeAgent = useActiveAgent()

    // Filter sidebar navigation items based on active role (Page 6 Permission Matrix)
    const visibleGroups = React.useMemo(() => {
        const role = (activeAgent.userRole || "ADMIN") as UserRole
        return SIDEBAR_GROUPS.map((group) => {
            const items = group.items.filter((item) => {
                const moduleId = item.url.split("/").pop() || ""
                return canAccessSidebarModule(role, moduleId)
            })
            return { ...group, items }
        }).filter((group) => group.items.length > 0)
    }, [activeAgent.userRole])

    const metrics = React.useMemo(() => {
        const effectiveRole =
            currentUser?.role === "ADMIN" || currentUser?.role === "SALES_MANAGER"
                ? "owner"
                : "agent"
        return MetricsService.computeMetrics(leads, siteVisits, followUps, deals, {
            period: "7d",
            role: effectiveRole,
            currentUserName: currentUser?.name || activeAgent.name,
        })
    }, [leads, siteVisits, followUps, deals, currentUser, activeAgent.name])

    const toggleGroup = (groupId: string) => {
        setCollapsedGroups((prev) => {
            const updated = { ...prev, [groupId]: !prev[groupId] }
            try {
                localStorage.setItem("gharsetu_sidebar_collapsed_groups", JSON.stringify(updated))
            } catch {
                // ignore
            }
            return updated
        })
    }

    return (
        <TooltipProvider delayDuration={150}>
            <Sidebar variant="inset" className="bg-[#0F2F2A] [&_[data-slot=sidebar-inner]]:bg-[#0F2F2A] text-[#CFE3DE] border-r-0 select-none shadow-md" {...props}>
                {/* Header */}
                <SidebarHeader className="border-b border-[#17564D]/50 pb-3 pt-3 bg-[#0F2F2A]">
                    <div className="flex items-center justify-between px-2">
                        <Link
                            href="/dashboard"
                            className="flex items-center gap-2.5 w-full group-data-[collapsible=icon]:justify-center"
                        >
                            <div className="flex aspect-square size-9 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-white font-black text-base shadow-sm ring-1 ring-[#5EEAD4]/20">
                                {SITE_CONFIG.brandName.charAt(0).toUpperCase()}
                            </div>
                            <div className="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                                <span className="truncate font-extrabold text-white text-[15px] tracking-tight">
                                    {SITE_CONFIG.brandName}
                                </span>
                                <span className="truncate text-xs text-[#99C7BE]">
                                    {activeAgent.role || "CRM Workspace"}
                                </span>
                            </div>
                        </Link>
                        <SidebarTrigger className="hidden md:flex ml-auto h-7 w-7 rounded-lg hover:bg-[#17564D] text-[#CFE3DE] group-data-[collapsible=icon]:hidden cursor-pointer" />
                    </div>
                </SidebarHeader>

                {/* Content: Grouped Navigation */}
                <SidebarContent className="bg-[#0F2F2A] px-2 py-2 gap-2 overflow-y-auto">
                    {visibleGroups.map((group) => {
                        const isGroupCollapsed = !!collapsedGroups[group.id]

                        return (
                            <SidebarGroup key={group.id} className="p-0">
                                <div
                                    onClick={() => toggleGroup(group.id)}
                                    className="flex items-center justify-between px-2 py-1 text-[#8FBDB4] hover:text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer group-data-[collapsible=icon]:hidden transition-colors rounded-md hover:bg-[#17564D]/30"
                                >
                                    <span>{group.label}</span>
                                    {isGroupCollapsed ? (
                                        <ChevronRight className="size-3 text-[#8FBDB4]" />
                                    ) : (
                                        <ChevronDown className="size-3 text-[#8FBDB4]" />
                                    )}
                                </div>

                                {!isGroupCollapsed && (
                                    <SidebarGroupContent className="mt-0.5">
                                        <SidebarMenu className="gap-0.5">
                                            {group.items.map((item) => {
                                                const resolvedUrl = item.url
                                                const isActive =
                                                    pathname === resolvedUrl ||
                                                    (item.url !== "/dashboard" && pathname.startsWith(resolvedUrl))
                                                const Icon = item.icon
                                                const liveBadge = mounted
                                                    ? (item.title === "Leads & Pipeline"
                                                        ? String(metrics.badges.leads)
                                                        : item.title === "Site Visits"
                                                        ? String(metrics.badges.siteVisits)
                                                        : item.title === "Follow-ups"
                                                        ? String(metrics.badges.followUps)
                                                        : item.title === "Properties"
                                                        ? String(properties.length)
                                                        : undefined)
                                                    : undefined

                                                const buttonContent = (
                                                    <SidebarMenuButton
                                                        asChild
                                                        isActive={isActive}
                                                        className={`rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-all relative ${
                                                            isActive
                                                                ? "bg-[#17564D] text-white font-semibold shadow-xs"
                                                                : "text-[#CFE3DE] hover:bg-[#17564D]/50 hover:text-white"
                                                        }`}
                                                    >
                                                        <Link href={resolvedUrl} className="flex items-center gap-2.5 w-full">
                                                            {/* Active indicator bar */}
                                                            {isActive && (
                                                                <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#5EEAD4] rounded-r" />
                                                            )}
                                                            <Icon
                                                                className={`size-4 shrink-0 ${
                                                                    isActive ? "text-[#5EEAD4]" : "text-[#A7D7CD]"
                                                                }`}
                                                            />
                                                            <span className="truncate flex-1 group-data-[collapsible=icon]:hidden">
                                                                {item.title}
                                                            </span>
                                                            {liveBadge && (
                                                                <span
                                                                    suppressHydrationWarning
                                                                    className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-[#0F766E] text-[#E3F2EF] group-data-[collapsible=icon]:hidden"
                                                                >
                                                                    {liveBadge}
                                                                </span>
                                                            )}
                                                        </Link>
                                                    </SidebarMenuButton>
                                                )

                                                if (isIconOnly) {
                                                    return (
                                                        <SidebarMenuItem key={item.title}>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>{buttonContent}</TooltipTrigger>
                                                                <TooltipContent side="right" className="bg-[#0F2F2A] text-white border-[#17564D] text-xs font-semibold">
                                                                    {item.title} {liveBadge ? `(${liveBadge})` : ""}
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </SidebarMenuItem>
                                                    )
                                                }

                                                return (
                                                    <SidebarMenuItem key={item.title}>
                                                        {buttonContent}
                                                    </SidebarMenuItem>
                                                )
                                            })}
                                        </SidebarMenu>
                                    </SidebarGroupContent>
                                )}
                            </SidebarGroup>
                        )
                    })}

                    {/* Bottom Utility Group */}
                    <SidebarGroup className="mt-2 pt-2 border-t border-[#17564D]/40 p-0">
                        <SidebarMenu className="gap-0.5">
                            {CRM_UTILITY_NAV.map((item) => {
                                const Icon = item.icon
                                const isActive = pathname === item.url || pathname.startsWith(`${item.url}/`)
                                const isMobileItem = item.url === "/mobile-agent"
                                return (
                                    <SidebarMenuItem key={item.url}>
                                        <SidebarMenuButton
                                            asChild
                                            isActive={isActive}
                                            className={`rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-all relative ${
                                                isActive
                                                    ? "bg-[#17564D] text-white font-semibold shadow-xs"
                                                    : "text-[#CFE3DE] hover:bg-[#17564D]/50 hover:text-white"
                                            }`}
                                        >
                                            <Link href={item.url} className="flex items-center gap-2.5">
                                                {isActive && (
                                                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#5EEAD4] rounded-r" />
                                                )}
                                                <Icon
                                                    className={`size-4 shrink-0 ${
                                                        isMobileItem
                                                            ? "text-[#F59E0B]"
                                                            : isActive
                                                            ? "text-[#5EEAD4]"
                                                            : "text-[#A7D7CD]"
                                                    }`}
                                                />
                                                <span className="truncate group-data-[collapsible=icon]:hidden">
                                                    {item.title}
                                                </span>
                                            </Link>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                )
                            })}
                        </SidebarMenu>
                    </SidebarGroup>
                </SidebarContent>

                {/* Footer User */}
                <SidebarFooter className="border-t border-[#17564D]/50 bg-[#0F2F2A] p-2">
                    <NavUser user={{ name: activeAgent.name, email: activeAgent.email, avatar: activeAgent.avatar }} />
                </SidebarFooter>
            </Sidebar>
        </TooltipProvider>
    )
}
