"use client"

import * as React from "react"
import Link from "next/link"
import {
  CommandIcon,
  CreditCardIcon,
  FolderIcon,
  LayoutDashboardIcon,
} from "lucide-react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

import { NavMain } from "@/app/(admin)/admin/_navigation/nav-main"
import { NavUser } from "@/app/(admin)/admin/_navigation/nav-user"
import { SITE_CONFIG } from "@/config/site-config"

const navMain = [
  {
    title: "Dashboard",
    url: "/admin/dashboard",
    icon: <LayoutDashboardIcon />,
  },
  {
    title: "Projects",
    url: "/admin/projects",
    icon: <FolderIcon />,
  },
  {
    title: "Subscription",
    url: "/admin/subscription",
    icon: <CreditCardIcon />,
  },
]

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  adminUser?: {
    name: string
    email: string
  }
}

export function AppSidebar({ adminUser, ...props }: AppSidebarProps) {
  const user = adminUser || {
    name: "Super Admin",
    email: "admin@platform.local",
  }

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              className="data-[slot=sidebar-menu-button]:p-1.5!"
            >
              <Link href="/admin/dashboard">
                <CommandIcon className="size-5!" />
                <span className="text-base font-semibold">{SITE_CONFIG.brandName}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  )
}
