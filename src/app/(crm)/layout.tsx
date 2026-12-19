"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { Loader2, Menu, ShieldAlert } from "lucide-react"

import { SidebarInset, SidebarProvider, useSidebar } from "@/components/ui/sidebar"
import { AppSidebar } from "@/app/(crm)/_navigation/app-sidebar"
import { setActiveAgentSession } from "@/hooks/use-active-agent"
import { SITE_CONFIG } from "@/config/site-config"

export default function CrmWorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const pathname = usePathname()

  const [authChecked, setAuthChecked] = React.useState(false)
  const [isAuthenticated, setIsAuthenticated] = React.useState(false)

  React.useEffect(() => {
    let active = true

    const verifyAuth = async () => {
      try {
        // Always verify authoritative HTTP-only `session` cookie with the server
        const res = await fetch("/api/auth/agent-session", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        })

        if (res.ok) {
          const data = await res.json()
          if (data.authenticated && data.user) {
            setActiveAgentSession({
              name: data.user.name,
              email: data.user.email,
              role: data.user.role,
              userRole: data.user.role,
            })
            if (active) {
              setIsAuthenticated(true)
              setAuthChecked(true)
            }
            return
          }
        }

        // Clear any stale client session state if server authentication fails
        try {
          localStorage.removeItem("gharsetu_active_agent")
          localStorage.removeItem("sg-user")
        } catch {}

        if (active) {
          setIsAuthenticated(false)
          setAuthChecked(true)
          const target = `/login?reauth=1&redirect=${encodeURIComponent(pathname || "/dashboard")}`
          window.location.replace(target)
        }
      } catch {
        if (active) {
          setIsAuthenticated(false)
          setAuthChecked(true)
          window.location.replace("/login?reauth=1")
        }
      }
    }

    verifyAuth()
    return () => {
      active = false
    }
  }, [pathname])

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0F2F2A] text-white flex flex-col items-center justify-center p-6 text-center select-none">
        <Loader2 className="size-8 text-[#5EEAD4] animate-spin mb-3" />
        <div className="font-bold text-sm tracking-tight">Verifying Authentication...</div>
      </div>
    )
  }

  if (!isAuthenticated) {
    const loginHref = `/login?reauth=1&redirect=${encodeURIComponent(pathname || "/dashboard")}`
    return (
      <div className="min-h-screen bg-[#0F2F2A] text-white flex flex-col items-center justify-center p-6 text-center select-none">
        <ShieldAlert className="size-10 text-amber-400 mb-3" />
        <div className="font-bold text-base">Authentication Required</div>
        <p className="text-xs text-[#A7D7CD] mt-1 max-w-sm">
          Please sign in to access your {SITE_CONFIG.brandName} workspace. Redirecting...
        </p>
        <a
          href={loginHref}
          className="mt-4 inline-flex items-center px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D655E] text-white text-xs font-semibold transition-colors"
        >
          Go to Sign In
        </a>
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
