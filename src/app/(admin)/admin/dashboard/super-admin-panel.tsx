"use client"

import * as React from "react"
import { useState, useTransition } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Card } from "@/components/ui/card"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogClose,
} from "@/components/ui/dialog"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Building2,
    ShieldAlert,
    Activity,
    CheckCircle,
    Users,
    DollarSign,
    Sparkles,
    Lock,
    Unlock,
    Loader2,
    Home,
} from "lucide-react"
import { toast } from "sonner"
import { toggleClinicModule, updateClinicStatus } from "@/lib/actions/super-admin"
import { CreateProjectDialog } from "@/app/(admin)/admin/projects/create-project-dialog"
import type { AdminCompanySummary } from "@/services/super-admin.service"

interface SuperAdminPanelProps {
    initialClinics: AdminCompanySummary[]
}

const MODULE_LABELS: Record<keyof AdminCompanySummary["accessConfig"], string> = {
    leadManagement: "Leads",
    activityManagement: "Audit",
    marketing: "Ads",
    appointments: "Visits",
    billing: "Deals",
}

const colors = [
    {
        light: "bg-indigo-50 text-indigo-700 border-indigo-200",
        dark: "dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60",
    },
    {
        light: "bg-purple-50 text-purple-700 border-purple-200",
        dark: "dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800/60",
    },
    {
        light: "bg-emerald-50 text-emerald-700 border-emerald-200",
        dark: "dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
    },
    {
        light: "bg-rose-50 text-rose-700 border-rose-200",
        dark: "dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
    },
    {
        light: "bg-cyan-50 text-cyan-700 border-cyan-200",
        dark: "dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/60",
    },
]

const getAgencyColor = (id: string) => {
    let sum = 0
    for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i)
    return colors[sum % colors.length]
}

const getInitials = (name: string) => {
    const parts = name.split(" ").filter(Boolean)
    if (parts.length >= 2) {
        return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase()
    }
    return name.substring(0, 2).toUpperCase()
}

export default function SuperAdminPanel({ initialClinics }: SuperAdminPanelProps) {
    const [agencies, setAgencies] = useState<AdminCompanySummary[]>(initialClinics)
    const [activities, setActivities] = useState<Array<{ title: string; meta: string }>>(() =>
        initialClinics.slice(0, 5).map((agency) => ({
            title: `Agency ${agency.status === "Active" ? "active" : agency.status.toLowerCase()}`,
            meta: `${agency.name} · ${agency.leadsCount} leads · ${agency.propertiesCount} properties`,
        }))
    )

    const [isPending, startTransition] = useTransition()
    const [suspendOpen, setSuspendOpen] = useState(false)
    const [selectedAgencyToSuspend, setSelectedAgencyToSuspend] = useState("")
    const [loadingModule, setLoadingModule] = useState<string | null>(null)

    const addActivity = (title: string, meta: string) => {
        setActivities((prev) => [{ title, meta }, ...prev].slice(0, 8))
    }

    const handleToggleModule = (
        companyId: string,
        moduleKey: keyof AdminCompanySummary["accessConfig"]
    ) => {
        const agency = agencies.find((a) => a.id === companyId)
        if (!agency || agency.status === "Suspended") return

        const nextValue = !agency.accessConfig[moduleKey]
        const loadingKey = `${companyId}-${moduleKey}`
        setLoadingModule(loadingKey)

        startTransition(async () => {
            const res = await toggleClinicModule(companyId, moduleKey, nextValue)
            setLoadingModule(null)
            if (res.success) {
                setAgencies((prev) =>
                    prev.map((a) =>
                        a.id === companyId
                            ? {
                                  ...a,
                                  accessConfig: {
                                      ...a.accessConfig,
                                      [moduleKey]: nextValue,
                                  },
                              }
                            : a
                    )
                )
                toast.success(`Updated ${MODULE_LABELS[moduleKey]} access for ${agency.name}`)
                addActivity(
                    `Module ${nextValue ? "enabled" : "disabled"}: ${MODULE_LABELS[moduleKey]}`,
                    `${agency.name} · Just now`
                )
            } else {
                toast.error(res.error || "Failed to update module access.")
            }
        })
    }

    const handleToggleStatus = (companyId: string, currentStatus: string) => {
        const nextStatus = currentStatus === "Active" ? "Suspended" : "Active"
        const agency = agencies.find((a) => a.id === companyId)
        if (!agency) return

        startTransition(async () => {
            const res = await updateClinicStatus(companyId, nextStatus)
            if (res.success) {
                setAgencies((prev) =>
                    prev.map((a) => (a.id === companyId ? { ...a, status: nextStatus } : a))
                )
                toast.success(`Agency "${agency.name}" is now ${nextStatus}`)
                addActivity("Agency status updated", `${agency.name} · ${nextStatus} · Just now`)

                if (suspendOpen) {
                    setSuspendOpen(false)
                }
            } else {
                toast.error(res.error || "Failed to update agency status.")
            }
        })
    }

    const totalAgencies = agencies.length
    const activeAgencies = agencies.filter((a) => a.status === "Active").length
    const totalStaffCount = agencies.reduce((sum, a) => sum + a.staff, 0)
    const totalLeadsCount = agencies.reduce((sum, a) => sum + a.leadsCount, 0)
    const totalPropertiesCount = agencies.reduce((sum, a) => sum + a.propertiesCount, 0)
    const computedMrrValue = agencies
        .filter((a) => a.status === "Active")
        .reduce((sum, a) => sum + a.planPrice, 0)
    const computedMrr = new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
    }).format(computedMrrValue)

    const formatCount = (count: number) => {
        if (count >= 1000) {
            return `${(count / 1000).toFixed(1)}K`
        }
        return count.toString()
    }

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 p-6 md:p-10 font-sans transition-colors duration-200">
            {/* Top Bar Header */}
            <div className="flex items-center justify-between flex-wrap gap-4 mb-8">
                <div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 mb-2 border border-emerald-200/50 dark:border-emerald-800/30">
                        <Activity className="h-3 w-3 text-emerald-600 dark:text-emerald-400 animate-pulse" /> Platform Administration
                    </div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                        Super Admin Panel <Sparkles className="h-5 w-5 text-yellow-500 dark:text-yellow-400" />
                    </h1>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-xs">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                        Platform Online
                    </div>

                    <CreateProjectDialog />
                </div>
            </div>

            {/* Stat Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                {[
                    {
                        label: "Total Agencies",
                        value: totalAgencies.toString(),
                        delta: `${activeAgencies} active tenants`,
                        icon: Building2,
                        color: "text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-950/40",
                    },
                    {
                        label: "Leads & Properties",
                        value: `${formatCount(totalLeadsCount)} / ${formatCount(totalPropertiesCount)}`,
                        delta: "Buyer leads / listings",
                        icon: Home,
                        color: "text-purple-600 bg-purple-50 dark:text-purple-400 dark:bg-purple-950/40",
                    },
                    {
                        label: "Active Team Seats",
                        value: formatCount(totalStaffCount),
                        delta: "Agents, managers & admins",
                        icon: Users,
                        color: "text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40",
                    },
                    {
                        label: "Platform MRR",
                        value: computedMrr,
                        delta: "From active subscription plans",
                        icon: DollarSign,
                        color: "text-amber-600 bg-amber-50 dark:text-yellow-400 dark:bg-yellow-950/40",
                    },
                ].map((stat) => (
                    <Card
                        key={stat.label}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between shadow-xs transition-all hover:border-slate-300 dark:hover:border-slate-700/80"
                    >
                        <div className="space-y-1.5">
                            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{stat.label}</p>
                            <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">{stat.value}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{stat.delta}</p>
                        </div>
                        <div className={`p-3.5 rounded-xl ${stat.color}`}>
                            <stat.icon className="h-5 w-5" />
                        </div>
                    </Card>
                ))}
            </div>

            {/* Main Area Split */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Agencies Directory (2/3 Width) */}
                <div className="lg:col-span-2 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                        <div>
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Registered Real Estate Agencies</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Configure tenant status and CRM module access rules.</p>
                        </div>
                        <Badge className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200/30 dark:border-emerald-800/30 text-[10px] font-bold px-2.5 py-1">
                            {totalAgencies} registered
                        </Badge>
                    </div>

                    {agencies.length === 0 ? (
                        <Card className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center">
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                No real estate agencies found in database
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                Create a tenant project above to onboard an agency workspace.
                            </p>
                        </Card>
                    ) : (
                        <div className="flex flex-col gap-3">
                            {agencies.map((agency) => {
                                const isSuspended = agency.status === "Suspended"
                                const avatarColor = getAgencyColor(agency.id)

                                return (
                                    <Card
                                        key={agency.id}
                                        className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all hover:border-slate-300 dark:hover:border-slate-700 ${
                                            isSuspended ? "opacity-60 grayscale-[40%]" : ""
                                        }`}
                                    >
                                        <div className="flex items-center gap-4">
                                            <div
                                                className={`h-11 w-11 rounded-xl flex items-center justify-center text-sm font-extrabold shadow-xs border border-slate-200 dark:border-white/5 ${
                                                    isSuspended ? "bg-slate-200 text-slate-500" : `${avatarColor.light} ${avatarColor.dark}`
                                                }`}
                                            >
                                                {getInitials(agency.name)}
                                            </div>
                                            <div>
                                                <p className="font-bold text-slate-900 dark:text-white text-sm sm:text-base flex items-center gap-2 flex-wrap">
                                                    {agency.name}
                                                    <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 font-normal">/{agency.slug}</span>
                                                    {agency.planName && (
                                                        <Badge variant="outline" className="text-[10px] font-semibold">
                                                            {agency.planName}
                                                        </Badge>
                                                    )}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                                    <span className="font-semibold text-slate-700 dark:text-slate-300">{agency.staff}</span> staff ·{" "}
                                                    <span className="font-semibold text-slate-700 dark:text-slate-300">{agency.leadsCount}</span> leads ·{" "}
                                                    <span className="font-semibold text-slate-700 dark:text-slate-300">{agency.propertiesCount}</span> properties
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between sm:justify-end gap-5 border-t border-slate-100 dark:border-slate-800/50 pt-3 sm:pt-0 sm:border-0">
                                            {!isSuspended ? (
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider hidden md:inline">
                                                        Modules:
                                                    </span>
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        {(Object.keys(agency.accessConfig) as Array<keyof AdminCompanySummary["accessConfig"]>).map((key) => {
                                                            const isEnabled = agency.accessConfig[key]
                                                            const isLoading = loadingModule === `${agency.id}-${key}`

                                                            return (
                                                                <button
                                                                    key={key}
                                                                    type="button"
                                                                    disabled={isPending || isSuspended}
                                                                    onClick={() => handleToggleModule(agency.id, key)}
                                                                    title={`Toggle ${MODULE_LABELS[key]}`}
                                                                    className={`group flex items-center justify-center px-2 py-1 rounded-lg border text-[10px] font-bold transition-all cursor-pointer ${
                                                                        isEnabled
                                                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/80 dark:hover:bg-emerald-900/40"
                                                                            : "bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100 dark:bg-slate-900/60 dark:text-slate-500 dark:border-slate-800 dark:hover:bg-slate-800/50"
                                                                    }`}
                                                                >
                                                                    {isLoading ? (
                                                                        <Loader2 className="h-3 w-3 animate-spin" />
                                                                    ) : (
                                                                        <span>{MODULE_LABELS[key]}</span>
                                                                    )}
                                                                </button>
                                                            )
                                                        })}
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="text-xs font-semibold text-slate-400 dark:text-slate-500 italic flex items-center gap-1.5">
                                                    <Lock className="h-3.5 w-3.5" /> All modules locked
                                                </div>
                                            )}

                                            <div className="flex items-center gap-2">
                                                <Badge
                                                    className={`rounded-lg border-0 px-2.5 py-1 text-[10px] font-bold ${
                                                        !isSuspended
                                                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                                                            : "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400"
                                                    }`}
                                                >
                                                    {agency.status}
                                                </Badge>

                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    title={isSuspended ? "Reactivate Agency" : "Suspend Agency"}
                                                    onClick={() => handleToggleStatus(agency.id, agency.status)}
                                                    className={`h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                                                        isSuspended ? "text-emerald-600 dark:text-emerald-400 hover:text-emerald-500" : "text-rose-600 dark:text-rose-400 hover:text-rose-500"
                                                    }`}
                                                >
                                                    {isSuspended ? <Unlock className="h-4.5 w-4.5" /> : <Lock className="h-4.5 w-4.5" />}
                                                </Button>
                                            </div>
                                        </div>
                                    </Card>
                                )
                            })}
                        </div>
                    )}
                </div>

                {/* Sidebar (Activity + Danger Zone) */}
                <div className="space-y-6">
                    <div>
                        <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider mb-3 flex items-center gap-2">
                            <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Platform Activity
                        </h3>
                        <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3 shadow-xs">
                            {activities.length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    No recent agency updates recorded in this session.
                                </p>
                            ) : (
                                activities.map((item, i) => (
                                    <div
                                        key={`${item.title}-${i}`}
                                        className={`flex gap-3 items-start ${i > 0 ? "border-t border-slate-100 dark:border-slate-800/40 pt-3" : ""}`}
                                    >
                                        <div className="h-6 w-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mt-0.5">
                                            <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />
                                        </div>
                                        <div className="space-y-0.5">
                                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{item.title}</p>
                                            <p className="text-[10px] text-slate-400 dark:text-slate-500">{item.meta}</p>
                                        </div>
                                    </div>
                                ))
                            )}
                        </Card>
                    </div>

                    <div>
                        <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                            <ShieldAlert className="h-4 w-4" /> Danger Zone
                        </h3>
                        <Card className="rounded-2xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/10 dark:bg-rose-950/10 p-5 space-y-4">
                            <div>
                                <h4 className="text-xs font-bold text-rose-700 dark:text-rose-300 uppercase tracking-wider">Deactivate Agency Workspace</h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                                    Suspending an agency locks out all associated staff accounts and blocks CRM &amp; public inquiry access.
                                </p>
                            </div>

                            <Dialog open={suspendOpen} onOpenChange={setSuspendOpen}>
                                <DialogTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className="w-full h-10 border-rose-200 dark:border-rose-900 bg-white hover:bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-300 dark:hover:bg-rose-900 dark:hover:text-white rounded-xl text-xs font-bold cursor-pointer transition-all"
                                    >
                                        Suspend Agency Account
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-[425px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200">
                                    <DialogHeader>
                                        <DialogTitle className="text-slate-900 dark:text-white font-bold flex items-center gap-2">
                                            <ShieldAlert className="h-5 w-5 text-rose-500" /> Suspend Organization
                                        </DialogTitle>
                                        <DialogDescription className="text-slate-500 dark:text-slate-400 text-xs">
                                            Select an active real estate agency to suspend. All staff sessions will be rejected immediately.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="py-4 space-y-1.5">
                                        <Label htmlFor="agency-select" className="text-xs font-semibold text-slate-500 dark:text-slate-400">Agency Name</Label>
                                        <Select
                                            value={selectedAgencyToSuspend}
                                            onValueChange={(val) => setSelectedAgencyToSuspend(val)}
                                        >
                                            <SelectTrigger
                                                id="agency-select"
                                                className="w-full h-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white px-3 text-sm"
                                            >
                                                <SelectValue placeholder="-- Select Active Agency --" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-xl">
                                                {agencies
                                                    .filter((a) => a.status === "Active")
                                                    .map((a) => (
                                                        <SelectItem
                                                            key={a.id}
                                                            value={a.id}
                                                            className="cursor-pointer rounded-lg text-slate-900 dark:text-white"
                                                        >
                                                            {a.name}
                                                        </SelectItem>
                                                    ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <DialogFooter>
                                        <DialogClose asChild>
                                            <Button type="button" variant="ghost" className="h-10 text-xs rounded-xl">
                                                Cancel
                                            </Button>
                                        </DialogClose>
                                        <Button
                                            disabled={!selectedAgencyToSuspend}
                                            onClick={() => {
                                                if (selectedAgencyToSuspend) {
                                                    handleToggleStatus(selectedAgencyToSuspend, "Active")
                                                }
                                            }}
                                            className="h-10 text-xs font-bold rounded-xl bg-rose-500 hover:bg-rose-600 text-white cursor-pointer"
                                        >
                                            Suspend Account
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </Card>
                    </div>
                </div>
            </div>
        </div>
    )
}
