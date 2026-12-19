import * as React from "react"
import { redirect } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { getAdminSession } from "@/lib/auth-server"
import { getAdminSubscriptionsData } from "@/services/super-admin.service"
import { SITE_CONFIG } from "@/config/site-config"

export const dynamic = "force-dynamic"

const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
    }).format(amount)

const formatDate = (iso: string | null) => {
    if (!iso) return "—"
    return new Date(iso).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    })
}

export default async function SubscriptionsPage() {
    const adminSession = await getAdminSession()
    if (!adminSession || adminSession.role !== "SUPER_ADMIN") {
        redirect("/admin/login")
    }

    const { plans, subscriptions } = await getAdminSubscriptionsData()

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 p-6 md:p-10 font-sans transition-colors duration-200">
            <div className="mb-8">
                <p className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Billing Configuration
                </p>
                <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    Platform Subscriptions
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Live real estate SaaS subscription tiers and agency billing records from PostgreSQL.
                </p>
            </div>

            {plans.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 mb-8 text-center">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        No subscription plans configured in database
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Create a project or seed plans (`Basic`, `Pro`, `Growth`, `Enterprise`) to populate subscription tiers.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                    {plans.map((plan) => (
                        <div
                            key={plan.id}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between shadow-xs"
                        >
                            <div>
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-50 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-400 text-[10px] font-bold border border-cyan-200 dark:border-cyan-900 mb-3">
                                    Plan Tier
                                </div>
                                <h3 className="font-bold text-slate-900 dark:text-white text-base leading-tight mb-1">{plan.name}</h3>
                                <p className="text-xl font-extrabold text-cyan-600 dark:text-cyan-400 tracking-tight mb-2">
                                    {plan.isContactSales
                                        ? "Contact sales"
                                        : plan.price > 0
                                        ? `${formatCurrency(plan.price)}/mo`
                                        : plan.priceDisplay}
                                </p>
                                <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
                                    {plan.description || `${SITE_CONFIG.brandName} multi-tenant subscription tier.`}
                                </p>
                                {plan.features.length > 0 && (
                                    <ul className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1 mb-4 list-disc pl-4">
                                        {plan.features.map((feat, idx) => (
                                            <li key={idx}>{feat}</li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                                {plan.tenantCount} subscribed {plan.tenantCount === 1 ? "agency" : "agencies"}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4 border-b border-slate-200 dark:border-slate-800/80 pb-3">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Agency Billings</h3>
                    <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-0 text-[10px] font-bold px-2 py-0.5">
                        {subscriptions.length} tenants
                    </Badge>
                </div>

                {subscriptions.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                        No agency billing records found.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-500 font-semibold">
                                    <th className="pb-3 text-xs uppercase tracking-wider">Agency Name</th>
                                    <th className="pb-3 text-xs uppercase tracking-wider">Subscription Tier</th>
                                    <th className="pb-3 text-xs uppercase tracking-wider">Monthly Rate</th>
                                    <th className="pb-3 text-xs uppercase tracking-wider">Active Since</th>
                                    <th className="pb-3 text-xs uppercase tracking-wider">Next Renewal</th>
                                    <th className="pb-3 text-xs uppercase tracking-wider text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                                {subscriptions.map((sub) => (
                                    <tr key={sub.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/10 text-slate-700 dark:text-slate-300">
                                        <td className="py-4 font-bold text-slate-900 dark:text-white">
                                            {sub.companyName}
                                            <span className="ml-2 text-[10px] font-mono text-slate-400 font-normal">/{sub.companySlug}</span>
                                        </td>
                                        <td className="py-4">{sub.planName}</td>
                                        <td className="py-4 text-cyan-600 dark:text-cyan-400 font-semibold">
                                            {sub.monthlyPrice > 0
                                                ? `${formatCurrency(sub.monthlyPrice)}/mo`
                                                : sub.monthlyPriceDisplay}
                                        </td>
                                        <td className="py-4 text-slate-500 dark:text-slate-400">{formatDate(sub.activeSince)}</td>
                                        <td className="py-4 text-slate-500 dark:text-slate-400">{formatDate(sub.renewalDate)}</td>
                                        <td className="py-4 text-right">
                                            <Badge
                                                className={`rounded-lg border-0 text-[10px] font-bold px-2.5 py-0.5 ${
                                                    sub.status === "Active"
                                                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                                                        : "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400"
                                                }`}
                                            >
                                                {sub.status}
                                            </Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    )
}
