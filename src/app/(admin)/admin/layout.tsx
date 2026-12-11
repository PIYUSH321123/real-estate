import * as React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

// UI Components
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

// App Components
import { AppSidebar } from "@/app/(admin)/admin/_navigation/app-sidebar";
import { getAdminSession } from "@/lib/auth-server";

export const metadata: Metadata = {
  title: "Sales Guru",
  description: "Sales Guru Application",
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
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-slate-50 dark:bg-slate-950">
        <SiteHeader />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
