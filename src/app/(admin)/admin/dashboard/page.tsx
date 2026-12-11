import * as React from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth-server";
import { getSuperAdminDashboardData } from "@/lib/actions/super-admin";
import SuperAdminPanel from "./super-admin-panel";

export const dynamic = "force-dynamic";

export default async function Page() {
  const adminSession = await getAdminSession();
  if (!adminSession || adminSession.role !== "SUPER_ADMIN") {
    redirect("/admin/login");
  }

  const data = await getSuperAdminDashboardData();

  return <SuperAdminPanel initialClinics={data.companies} />;
}
