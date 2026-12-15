import * as React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/app/(admin)/admin/_navigation/app-sidebar";
import { getAdminSession } from "@/lib/auth-server";
import { SITE_CONFIG } from "@/config/site-config";

export const metadata: Metadata = {
  title: {
    default: `${SITE_CONFIG.brandName} Admin`,
    template: `%s | ${SITE_CONFIG.brandName} Admin`,
  },
  description: `Platform administration and multi-tenant controls for ${SITE_CONFIG.brandName}.`,
};

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const adminSession = await getAdminSession();
  if (!adminSession || adminSession.role !== "SUPER_ADMIN") {
    redirect("/admin/login");
  }

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <AppSidebar
        variant="inset"
        adminUser={{
          name: adminSession.name || "Super Admin",
          email: adminSession.email,
        }}
      />
      <SidebarInset className="bg-slate-50 dark:bg-slate-950">
        <SiteHeader />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
