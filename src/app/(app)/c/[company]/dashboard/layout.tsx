"use client"

import * as React from "react"
import { useParams, useRouter, usePathname } from "next/navigation"
import { Loader2, Menu, ShieldAlert } from "lucide-react"

// UI Components
import { SidebarInset, SidebarProvider, useSidebar } from "@/components/ui/sidebar"

// App Components
import { AppSidebar } from "@/app/(app)/c/[company]/dashboard/_navigation/app-sidebar"

export default function CompanyLayout({
    children,
}: Readonly<{
    children: React.ReactNode
}>) {
    const params = useParams()
    const router = useRouter()
    const pathname = usePathname()
    const company = (Array.isArray(params.company) ? params.company[0] : params.company) || "dashboard-realty-hub"

    const [authChecked, setAuthChecked] = React.useState(false)
    const [isAuthenticated, setIsAuthenticated] = React.useState(false)

    React.useEffect(() => {
        try {
            const stored = localStorage.getItem("gharsetu_active_agent")
            if (stored) {
                const parsed = JSON.parse(stored)
                if (parsed && (parsed.name || parsed.email)) {
                    setIsAuthenticated(true)
                    setAuthChecked(true)
                    return
                }
            }
            // Not authenticated: redirect to canonical login portal
            setIsAuthenticated(false)
            setAuthChecked(true)
            router.replace(`/c/${company}/login?redirect=${encodeURIComponent(pathname)}`)
        } catch {
            setIsAuthenticated(false)
            setAuthChecked(true)
            router.replace(`/c/${company}/login`)
        }
    }, [company, router, pathname])

    if (!authChecked) {
        return (
            <div className="min-h-screen bg-[#0F2F2A] text-white flex flex-col items-center justify-center p-6 text-center select-none">
                <Loader2 className="size-8 text-[#5EEAD4] animate-spin mb-3" />
                <div className="font-bold text-sm tracking-tight">Verifying Agent Authentication...</div>
                <div className="text-xs text-[#A7D7CD] mt-1">Gharsetu Realty Advisors LLP · Pune Hub</div>
            </div>
        )
    }

    if (!isAuthenticated) {
        return (
            <div className="min-h-screen bg-[#0F2F2A] text-white flex flex-col items-center justify-center p-6 text-center select-none">
                <ShieldAlert className="size-10 text-amber-400 mb-3" />
                <div className="font-bold text-base">Authentication Required</div>
                <p className="text-xs text-[#A7D7CD] mt-1 max-w-sm">
                    Access to the Real Estate CRM Dashboard requires an authenticated agent session. Redirecting to Agent Login...
                </p>
            </div>
        )
    }

    return (
        <SidebarProvider
            style={
                {
                    "--sidebar-width": "260px",
                    "--sidebar-width-icon": "64px",
                    "--header-height": "56px",
                } as React.CSSProperties
            }
        >
            <AppSidebar variant="inset" />
            <MySidebarInset>
                <SidebarTriggerButton />
                {children}
            </MySidebarInset>
        </SidebarProvider>
    )
}

function MySidebarInset({ children }: { children: React.ReactNode }) {
    return (
        <SidebarInset className="bg-[#F6F7F5] min-h-screen w-full min-w-0 overflow-x-hidden">
            {children}
        </SidebarInset>
    )
}

function SidebarTriggerButton() {
    const { open, openMobile, isMobile, setOpen, setOpenMobile } = useSidebar()
    const showTrigger = isMobile ? !openMobile : !open

    if (!showTrigger) return null

    return (
        <button
            onClick={() => {
                if (isMobile) {
                    setOpenMobile(true)
                } else {
                    setOpen(true)
                }
            }}
            className="fixed top-3 left-3 md:top-4 md:left-4 z-40 h-8 w-8 rounded-lg border border-[#E3E7E4] bg-white/95 backdrop-blur-md hover:bg-[#EEF1EF] text-[#14211C] flex items-center justify-center shadow-sm transition-all cursor-pointer shrink-0"
            title="Open Sidebar"
            aria-label="Open Sidebar"
        >
            <Menu className="h-4 w-4" />
        </button>
    )
}
