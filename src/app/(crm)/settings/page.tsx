"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Globe,
  Layers,
  Lock,
  MessageSquare,
  PhoneCall,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ToggleLeft,
  ToggleRight,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ConfirmActionDialog } from "@/components/ui/confirm-dialog"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { toast } from "sonner"
import {
  AgencyProfileData,
  AgencyProfileSchema,
  DEFAULT_AGENCY_PROFILE,
  MAHARERA_AGENT_REGEX,
  normalizeMahaRera,
} from "@/lib/validation/agency-profile"

interface IntegrationItem {
  key: string
  name: string
  status: "Connected" | "Not configured" | "Planned"
  detail: string
  callbackUrl?: string
  isLocalhostUrl?: boolean
}

interface TelephonyStatus {
  status: "connected" | "partial" | "not_connected"
  voiceConfigured: boolean
  softphoneConfigured: boolean
  dltSmsConfigured: boolean
  whatsappConfigured: boolean
  checks: Record<string, boolean>
  missingItems: string[]
}

interface SubscriptionInfo {
  workspaceStatus: string
  planName: string | null
  planPriceInr: number | null
  planDescription: string | null
  renewalDate: string | null
  activeSeatsCount: number
  members: Array<{ id: string; name: string; role: string }>
}

interface SettingsApiResponse {
  success: boolean
  company: { id: string; slug: string; status: string }
  profile: AgencyProfileData
  integrationsSummary: {
    connectedCount: number
    totalCount: number
    items: IntegrationItem[]
    whatsappTemplateVerified: boolean
  }
  telephony: TelephonyStatus
  subscription: SubscriptionInfo
}

type ProfileFieldErrors = Partial<Record<keyof AgencyProfileData, string>>

// Read-only permission matrix derived directly from src/lib/auth/rbac.ts
const READONLY_RBAC_ROWS: Array<{
  label: string
  desc: string
  apiStatus: string
  roles: { ADMIN: boolean; SALES_MANAGER: boolean; SALES_AGENT: boolean; TELECALLER: boolean }
}> = [
  {
    label: "Reassign Team Leads",
    desc: "Enforced on /api/leads, /api/leads/bulk-assign, /v1/leads/[id]/assign",
    apiStatus: "Enforced",
    roles: { ADMIN: true, SALES_MANAGER: true, SALES_AGENT: false, TELECALLER: false },
  },
  {
    label: "Export Client Database (CSV/JSON)",
    desc: "Admin only — password re-entry, 3/hr rate limit & AuditLog enforced",
    apiStatus: "Enforced",
    roles: { ADMIN: true, SALES_MANAGER: false, SALES_AGENT: false, TELECALLER: false },
  },
  {
    label: "View Brokerage & Deals",
    desc: "Enforced on /api/commissions & /v1/deals (Admin/Manager all, Agent own)",
    apiStatus: "Enforced",
    roles: { ADMIN: true, SALES_MANAGER: true, SALES_AGENT: true, TELECALLER: false },
  },
  {
    label: "Approve / Manage Commission Payouts",
    desc: "Enforced on PATCH /api/commissions & PATCH /api/referrals",
    apiStatus: "Enforced",
    roles: { ADMIN: true, SALES_MANAGER: false, SALES_AGENT: false, TELECALLER: false },
  },
  {
    label: "View Unassigned Lead Pool",
    desc: "Defined in RBAC map (not yet enforced on dedicated API filter)",
    apiStatus: "Not yet enforced",
    roles: { ADMIN: true, SALES_MANAGER: false, SALES_AGENT: false, TELECALLER: true },
  },
  {
    label: "Permanent Record Deletion",
    desc: "Defined in RBAC map (hard-delete routes not exposed)",
    apiStatus: "No route",
    roles: { ADMIN: true, SALES_MANAGER: false, SALES_AGENT: false, TELECALLER: false },
  },
]

export default function SettingsPage() {
  const activeAgent = useActiveAgent()
  const isAdmin = String(activeAgent.role || "").toUpperCase() === "ADMIN"

  const [isLoading, setIsLoading] = React.useState<boolean>(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = React.useState<number>(0)

  // Saved vs edited agency profile state
  const [savedProfile, setSavedProfile] =
    React.useState<AgencyProfileData>(DEFAULT_AGENCY_PROFILE)
  const [draftProfile, setDraftProfile] =
    React.useState<AgencyProfileData>(DEFAULT_AGENCY_PROFILE)
  const [fieldErrors, setFieldErrors] = React.useState<ProfileFieldErrors>({})
  const [isSaving, setIsSaving] = React.useState<boolean>(false)
  const [discardConfirmOpen, setDiscardConfirmOpen] = React.useState<boolean>(false)

  // Server-driven workspace, integrations, telephony, and subscription metadata
  const [companyInfo, setCompanyInfo] = React.useState<{
    slug: string
    status: string
  } | null>(null)
  const [integrationsSummary, setIntegrationsSummary] = React.useState<
    SettingsApiResponse["integrationsSummary"] | null
  >(null)
  const [telephony, setTelephony] = React.useState<TelephonyStatus | null>(null)
  const [subscription, setSubscription] = React.useState<SubscriptionInfo | null>(null)

  React.useEffect(() => {
    const controller = new AbortController()
    fetch("/api/settings", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(body?.error || `Failed to load settings (${res.status})`)
        }
        return body as SettingsApiResponse
      })
      .then((data) => {
        setCompanyInfo({ slug: data.company.slug, status: data.company.status })
        setSavedProfile(data.profile)
        setDraftProfile(data.profile)
        setIntegrationsSummary(data.integrationsSummary)
        setTelephony(data.telephony)
        setSubscription(data.subscription)
        setFieldErrors({})
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setLoadError(
          err instanceof Error ? err.message : "Failed to load settings."
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => controller.abort()
  }, [reloadNonce])

  const isDirty = React.useMemo(
    () => JSON.stringify(draftProfile) !== JSON.stringify(savedProfile),
    [draftProfile, savedProfile]
  )

  // Browser tab / navigation guard when unsaved changes exist
  React.useEffect(() => {
    if (!isDirty) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [isDirty])

  const triggerReload = () => {
    setIsLoading(true)
    setLoadError(null)
    setReloadNonce((n) => n + 1)
  }

  const updateField = <K extends keyof AgencyProfileData>(
    key: K,
    value: AgencyProfileData[K]
  ) => {
    setDraftProfile((prev) => ({ ...prev, [key]: value }))
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const normalizedDraftRera = normalizeMahaRera(draftProfile.reraNumber)
  const reraFormatPassed =
    normalizedDraftRera.length > 0 && MAHARERA_AGENT_REGEX.test(normalizedDraftRera)

  const normalizedSavedRera = normalizeMahaRera(savedProfile.reraNumber)
  const reraSavedAndValid =
    normalizedSavedRera.length > 0 && MAHARERA_AGENT_REGEX.test(normalizedSavedRera)

  const validateClientProfile = (): AgencyProfileData | null => {
    const parsed = AgencyProfileSchema.safeParse(draftProfile)
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors
      const mapped: ProfileFieldErrors = {}
      for (const [k, msgs] of Object.entries(errs)) {
        if (msgs && msgs.length > 0) {
          mapped[k as keyof AgencyProfileData] = msgs[0]
        }
      }
      setFieldErrors(mapped)
      return null
    }
    setFieldErrors({})
    return parsed.data
  }

  const handleSave = async () => {
    if (!isAdmin) {
      toast.error("Only workspace administrators may modify agency settings.")
      return
    }
    const validated = validateClientProfile()
    if (!validated) {
      toast.error("Fix the highlighted validation errors before saving.")
      return
    }

    setIsSaving(true)
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: validated }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (payload?.details && typeof payload.details === "object") {
          const serverErrors: ProfileFieldErrors = {}
          for (const [k, msgs] of Object.entries(
            payload.details as Record<string, string[] | undefined>
          )) {
            if (msgs && msgs.length > 0) {
              serverErrors[k as keyof AgencyProfileData] = msgs[0]
            }
          }
          setFieldErrors(serverErrors)
        }
        throw new Error(payload?.error || "Failed to save agency settings.")
      }

      const persisted = (payload.profile as AgencyProfileData) || validated
      setSavedProfile(persisted)
      setDraftProfile(persisted)
      setFieldErrors({})
      toast.success("Details saved", {
        description: "Agency profile, compliance preferences, and language settings updated.",
      })
    } catch (err: unknown) {
      toast.error("Save Failed", {
        description: err instanceof Error ? err.message : "Could not save settings.",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleConfirmDiscard = () => {
    setDraftProfile(savedProfile)
    setFieldErrors({})
    setDiscardConfirmOpen(false)
    toast.info("Reverted unsaved changes.")
  }

  const handleCopyMetaUrl = (url: string | undefined, isLocalhost?: boolean) => {
    if (!url) {
      toast.error("Production APP_BASE_URL or NEXT_PUBLIC_APP_URL is not configured.")
      return
    }
    if (isLocalhost) {
      toast.warning("Localhost URL copied — set APP_BASE_URL for production Meta OAuth", {
        description: url,
      })
    } else {
      toast.success("OAuth Callback URL Copied", { description: url })
    }
    navigator.clipboard.writeText(url)
  }

  return (
    <div className="flex-1 p-4 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E3F2EF] text-[#0F766E] border border-[#CFE3DE]">
              <ShieldCheck className="size-3.5" />
              {reraSavedAndValid ? "RERA Details Saved" : "RERA Profile"}
            </span>
            <span className="text-xs text-[#5B6B65]">
              ·{" "}
              {isLoading
                ? "Loading workspace..."
                : loadError
                  ? "Load error"
                  : companyInfo
                    ? `Workspace: ${companyInfo.slug} (${companyInfo.status})`
                    : "Workspace: —"}
            </span>
            {isDirty && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                Unsaved changes
              </span>
            )}
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
            Settings &amp; Agency RERA Profile
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Configure legal profile, telephony &amp; integration readiness, read-only RBAC permissions, and outreach language.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              href="/settings/setup"
              className="h-9 px-3 text-xs font-semibold border border-[#CCD4CE] bg-white text-[#14211C] hover:bg-[#F6F7F5] rounded-md inline-flex items-center gap-1.5"
            >
              Setup Checklist
            </Link>
          )}
          {isDirty && (
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => setDiscardConfirmOpen(true)}
              className="h-9 px-3 text-xs border-[#CCD4CE] bg-white text-[#5B6B65] hover:text-[#14211C] cursor-pointer"
            >
              <RotateCcw className="size-3.5 mr-1.5" />
              Discard
            </Button>
          )}
          <Button
            type="button"
            onClick={handleSave}
            disabled={!isAdmin || !isDirty || isSaving || isLoading}
            className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-4 flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="size-4" />
            <span>{isSaving ? "Saving..." : "Save Changes"}</span>
          </Button>
        </div>
      </div>

      {/* Role Notice & Error Banner */}
      {!isAdmin && !isLoading && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3.5 flex items-center gap-2.5 text-xs text-[#92400E]">
          <Lock className="size-4 shrink-0 text-[#D97706]" />
          <span>
            Viewing in read-only mode. Only <strong>ADMIN</strong> users can update agency settings.
          </span>
        </div>
      )}

      {loadError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-[#B91C1C]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={triggerReload}
            className="h-7 px-3 text-xs bg-white border-[#FECACA] text-[#B91C1C] cursor-pointer"
          >
            <RefreshCw className="size-3 mr-1" />
            Retry
          </Button>
        </div>
      )}

      {/* Grid: Agency Profile & Cloud Integrations + Telephony */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ================= CARD 1: AGENCY RERA LEGAL PROFILE ================= */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
            <div className="flex items-center gap-2.5">
              <Building2 className="size-5 text-[#0F766E]" />
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Agency Legal &amp; RERA Profile
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  Self-declared agency credentials used on invoices and brochures.
                </p>
              </div>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                reraSavedAndValid
                  ? "bg-[#E3F2EF] text-[#0F766E]"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {reraSavedAndValid ? "Details saved" : "Self-Declared"}
            </span>
          </div>

          {isLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={`pskel-${i}`} className="h-9 bg-[#EEF1EF] animate-pulse rounded" />
              ))}
            </div>
          ) : (
            <div className="space-y-3.5 text-xs">
              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                  Registered Legal Entity Name *
                </Label>
                <Input
                  value={draftProfile.legalName}
                  onChange={(e) => updateField("legalName", e.target.value)}
                  disabled={!isAdmin || isSaving}
                  placeholder="Legal agency name"
                  className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                />
                {fieldErrors.legalName && (
                  <p className="text-[11px] text-[#B91C1C] mt-1">{fieldErrors.legalName}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                    MahaRERA Agent Reg No.
                  </Label>
                  <div className="relative">
                    <Input
                      value={draftProfile.reraNumber}
                      onChange={(e) => updateField("reraNumber", e.target.value)}
                      disabled={!isAdmin || isSaving}
                      placeholder="e.g. A52100012345"
                      className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C] font-mono font-semibold pr-8"
                    />
                    {reraFormatPassed && (
                      <span
                        title="Format check passed (not government-verified)"
                        className="absolute right-2.5 top-2.5 inline-flex"
                      >
                        <BadgeCheck className="size-4 text-[#0F766E]" />
                      </span>
                    )}
                  </div>
                  {reraFormatPassed && !fieldErrors.reraNumber && (
                    <p className="text-[11px] text-[#0F766E] mt-1">
                      Format check passed (government lookup not performed)
                    </p>
                  )}
                  {fieldErrors.reraNumber && (
                    <p className="text-[11px] text-[#B91C1C] mt-1">
                      {fieldErrors.reraNumber}
                    </p>
                  )}
                </div>

                <div>
                  <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                    GSTIN (15-char w/ Checksum)
                  </Label>
                  <Input
                    value={draftProfile.gstin}
                    onChange={(e) =>
                      updateField("gstin", e.target.value.toUpperCase())
                    }
                    disabled={!isAdmin || isSaving}
                    placeholder="27ABCDE1234F1Z5"
                    maxLength={15}
                    className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C] font-mono"
                  />
                  {fieldErrors.gstin && (
                    <p className="text-[11px] text-[#B91C1C] mt-1">{fieldErrors.gstin}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                    Principal Broker / Signatory
                  </Label>
                  <Input
                    value={draftProfile.principalBroker}
                    onChange={(e) => updateField("principalBroker", e.target.value)}
                    disabled={!isAdmin || isSaving}
                    placeholder="Authorised signatory name"
                    className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                  />
                  {fieldErrors.principalBroker && (
                    <p className="text-[11px] text-[#B91C1C] mt-1">
                      {fieldErrors.principalBroker}
                    </p>
                  )}
                </div>

                <div>
                  <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                    Agency Official Phone (+91 + 10 digits)
                  </Label>
                  <Input
                    value={draftProfile.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    disabled={!isAdmin || isSaving}
                    placeholder="+919822012345"
                    className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C] font-mono"
                  />
                  {fieldErrors.phone && (
                    <p className="text-[11px] text-[#B91C1C] mt-1">{fieldErrors.phone}</p>
                  )}
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                  Workspace Outbound Caller ID (+91 DID / TRAI 1600 Series, Optional)
                </Label>
                <Input
                  value={draftProfile.outboundCallerId || ""}
                  onChange={(e) => updateField("outboundCallerId", e.target.value)}
                  disabled={!isAdmin || isSaving}
                  placeholder="+911600XXXXXX or +9120XXXXXXXX (defaults to TWILIO_PHONE_NUMBER)"
                  className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C] font-mono"
                />
                {fieldErrors.outboundCallerId && (
                  <p className="text-[11px] text-[#B91C1C] mt-1">{fieldErrors.outboundCallerId}</p>
                )}
              </div>

              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                  Official Contact Email
                </Label>
                <Input
                  type="email"
                  value={draftProfile.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  disabled={!isAdmin || isSaving}
                  placeholder="compliance@agency.com"
                  className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                />
                {fieldErrors.email && (
                  <p className="text-[11px] text-[#B91C1C] mt-1">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                  Office HQ Address
                </Label>
                <Textarea
                  value={draftProfile.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  disabled={!isAdmin || isSaving}
                  placeholder="Registered office street, city, and PIN"
                  className="text-xs min-h-[60px] bg-white border-[#CCD4CE] text-[#14211C]"
                />
                {fieldErrors.address && (
                  <p className="text-[11px] text-[#B91C1C] mt-1">{fieldErrors.address}</p>
                )}
              </div>

              <div className="p-3 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <QrCode className="size-4 text-[#0F766E] shrink-0" />
                  <div>
                    <div className="font-bold text-[#14211C]">
                      MahaRERA Brochure Watermark Preference
                    </div>
                    <div className="text-[11px] text-[#5B6B65]">
                      {reraSavedAndValid
                        ? `Configured to reference ${normalizedSavedRera} on exported brochures.`
                        : "Enter and save a valid RERA number above to stamp on outgoing brochures."}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!isAdmin || isSaving}
                  onClick={() =>
                    updateField("autoWatermarkRera", !draftProfile.autoWatermarkRera)
                  }
                  className="text-[#0F766E] cursor-pointer disabled:opacity-50"
                >
                  {draftProfile.autoWatermarkRera ? (
                    <ToggleRight className="size-6 text-[#0F766E]" />
                  ) : (
                    <ToggleLeft className="size-6 text-gray-400" />
                  )}
                </button>
              </div>
            </div>
          )}
        </Card>

        {/* Right Column Stack: Cloud Integrations + Telephony Readiness */}
        <div className="space-y-6">
          {/* ================= CARD 2: CLOUD INTEGRATIONS ================= */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <div className="flex items-center gap-2.5">
                <Layers className="size-5 text-[#0F766E]" />
                <div>
                  <h3 className="font-bold text-base text-[#14211C]">
                    Cloud Integrations &amp; Connectors
                  </h3>
                  <p className="text-xs text-[#5B6B65]">
                    Status derived directly from database integrations and server environment.
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  integrationsSummary && integrationsSummary.connectedCount > 0
                    ? "bg-[#E3F2EF] text-[#0F766E]"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {integrationsSummary
                  ? `${integrationsSummary.connectedCount} Connected`
                  : "—"}
              </span>
            </div>

            {isLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={`iskel-${i}`} className="h-12 bg-[#EEF1EF] animate-pulse rounded-lg" />
                ))}
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                {(integrationsSummary?.items || []).map((item) => {
                  const icon =
                    item.key === "whatsapp_cloud" ? (
                      <MessageSquare className="size-4 text-emerald-600 shrink-0" />
                    ) : item.key === "meta_ads" ? (
                      <Sparkles className="size-4 text-blue-600 shrink-0" />
                    ) : item.key === "portals" ? (
                      <Globe className="size-4 text-amber-600 shrink-0" />
                    ) : (
                      <Calendar className="size-4 text-rose-600 shrink-0" />
                    )

                  const badgeStyle =
                    item.status === "Connected"
                      ? "bg-[#E3F2EF] text-[#0F766E]"
                      : item.status === "Not configured"
                        ? "bg-[#FFFBEB] text-[#B45309]"
                        : "bg-slate-100 text-slate-600"

                  return (
                    <div
                      key={item.key}
                      className="p-3 bg-[#F8FAF9] border border-[#E3E7E4] rounded-lg flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {icon}
                        <div className="min-w-0">
                          <div className="font-bold text-[#14211C] flex flex-wrap items-center gap-1.5">
                            <span>{item.name}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${badgeStyle}`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#5B6B65] truncate">
                            {item.detail}
                          </div>
                        </div>
                      </div>

                      {item.key === "meta_ads" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!item.callbackUrl}
                          onClick={() =>
                            handleCopyMetaUrl(item.callbackUrl, item.isLocalhostUrl)
                          }
                          className="h-7 text-[11px] bg-white text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] cursor-pointer shrink-0 flex items-center gap-1"
                        >
                          <Copy className="size-3" />
                          Copy URL
                        </Button>
                      ) : item.status === "Planned" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled
                          className="h-7 text-[11px] bg-white text-[#5B6B65] border border-[#CCD4CE] opacity-60 shrink-0"
                        >
                          Coming soon
                        </Button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}
          </Card>

          {/* ================= TELEPHONY (TWILIO) READINESS CARD ================= */}
          <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-3.5">
            <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
              <div className="flex items-center gap-2.5">
                <PhoneCall className="size-5 text-[#0F766E]" />
                <div>
                  <h3 className="font-bold text-base text-[#14211C]">
                    Telephony (Twilio) Configuration
                  </h3>
                  <p className="text-xs text-[#5B6B65]">
                    Server environment key booleans only — credentials are never exposed.
                  </p>
                </div>
              </div>
              {telephony ? (
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    telephony.status === "connected"
                      ? "bg-[#E3F2EF] text-[#0F766E]"
                      : telephony.status === "partial"
                        ? "bg-[#FFFBEB] text-[#B45309]"
                        : "bg-[#FEF2F2] text-[#B91C1C]"
                  }`}
                >
                  {telephony.status === "connected"
                    ? "Connected"
                    : telephony.status === "partial"
                      ? "Partial"
                      : "Not connected"}
                </span>
              ) : (
                <span className="text-[11px] text-[#5B6B65]">—</span>
              )}
            </div>

            {isLoading ? (
              <div className="h-20 bg-[#EEF1EF] animate-pulse rounded-lg" />
            ) : telephony ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Voice Webhooks", ok: telephony.voiceConfigured },
                    { label: "Browser Softphone", ok: telephony.softphoneConfigured },
                    { label: "WhatsApp Sender", ok: telephony.whatsappConfigured },
                    { label: "India DLT SMS", ok: telephony.dltSmsConfigured },
                  ].map((cap) => (
                    <div
                      key={cap.label}
                      className="p-2.5 rounded-lg bg-[#F8FAF9] border border-[#E3E7E4] flex items-center justify-between"
                    >
                      <span className="font-semibold text-[#14211C]">{cap.label}</span>
                      <span
                        className={`text-[10px] font-bold ${
                          cap.ok ? "text-[#0F766E]" : "text-[#B45309]"
                        }`}
                      >
                        {cap.ok ? "Ready" : "Missing"}
                      </span>
                    </div>
                  ))}
                </div>

                {telephony.missingItems.length > 0 && (
                  <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E] space-y-1">
                    <div className="font-bold">Missing Environment Variables:</div>
                    <div className="font-mono break-all">
                      {telephony.missingItems.join(", ")}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </Card>
        </div>
      </div>

      {/* ================= SECTION 3: READ-ONLY RBAC PERMISSIONS MATRIX ================= */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-[#EEF1EF] pb-3">
          <div className="flex items-center gap-2.5">
            <Lock className="size-5 text-[#0F766E]" />
            <div>
              <h3 className="font-bold text-base text-[#14211C]">
                Role-Based Access Control (RBAC) Matrix
              </h3>
              <p className="text-xs text-[#5B6B65]">
                Server-defined role permissions across workspace endpoints.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700">
            Default permissions (read-only)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8FAF9] text-[#5B6B65] border-b border-[#E3E7E4]">
                <th className="py-2.5 px-3 font-semibold">CRM Capability / Permission</th>
                <th className="py-2.5 px-3 font-semibold text-center">API Enforcement</th>
                <th className="py-2.5 px-3 font-semibold text-center">ADMIN</th>
                <th className="py-2.5 px-3 font-semibold text-center">SALES_MANAGER</th>
                <th className="py-2.5 px-3 font-semibold text-center">SALES_AGENT</th>
                <th className="py-2.5 px-3 font-semibold text-center">TELECALLER</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1EF]">
              {READONLY_RBAC_ROWS.map((row) => (
                <tr key={row.label} className="hover:bg-[#F9FAF9]">
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#14211C]">{row.label}</div>
                    <div className="text-[11px] text-[#5B6B65]">{row.desc}</div>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        row.apiStatus === "Enforced"
                          ? "bg-[#E3F2EF] text-[#0F766E]"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {row.apiStatus}
                    </span>
                  </td>
                  {(["ADMIN", "SALES_MANAGER", "SALES_AGENT", "TELECALLER"] as const).map(
                    (role) => {
                      const allowed = row.roles[role]
                      return (
                        <td key={role} className="py-3 px-3 text-center">
                          <span
                            className={`inline-flex items-center justify-center size-6 rounded-md ${
                              allowed
                                ? "bg-[#E3F2EF] text-[#0F766E]"
                                : "bg-[#F1F3F2] text-[#64748B]"
                            }`}
                          >
                            {allowed ? (
                              <Check className="size-3.5 stroke-[2.5]" />
                            ) : (
                              <span>—</span>
                            )}
                          </span>
                        </td>
                      )
                    }
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Grid: Multi-Lingual & Subscription Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ================= CARD 4: MULTI-LINGUAL MESSAGING ================= */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
            <div className="flex items-center gap-2.5">
              <Globe className="size-5 text-[#0F766E]" />
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Multi-Lingual Messaging &amp; Templates
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  Default language preference saved per organisation.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <Label className="text-xs font-semibold text-[#14211C] mb-1 block">
                Default Customer Outreach Language
              </Label>
              <Select
                disabled={!isAdmin || isSaving || isLoading}
                value={draftProfile.defaultLanguage}
                onValueChange={(val) =>
                  updateField("defaultLanguage", val as "en" | "hi" | "mr")
                }
              >
                <SelectTrigger className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border-[#CCD4CE]">
                  <SelectItem value="en" className="text-xs">
                    English (Primary)
                  </SelectItem>
                  <SelectItem value="mr" className="text-xs">
                    Marathi · मराठी (Regional)
                  </SelectItem>
                  <SelectItem value="hi" className="text-xs">
                    Hindi · हिंदी (National)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#E3E7E4] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-[#14211C]">
                  {draftProfile.defaultLanguage === "mr"
                    ? "मराठी Template Preview"
                    : draftProfile.defaultLanguage === "hi"
                      ? "हिंदी Template Preview"
                      : "English Template Preview"}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] font-semibold px-2 py-0.5 rounded">
                  <ShieldAlert className="size-3" />
                  {integrationsSummary?.whatsappTemplateVerified
                    ? "Approved"
                    : "Not verified"}
                </span>
              </div>

              <div className="p-2.5 bg-white rounded border border-[#CCD4CE] text-[#334155] text-[11px] leading-relaxed font-sans">
                {draftProfile.defaultLanguage === "mr" ? (
                  <>
                    &ldquo;नमस्कार <strong>{"{{client_name}}"}</strong> जी, आपण विचारणा केलेल्या{" "}
                    <strong>{"{{property_title}}"}</strong> चे माहितीपत्रक पाठवत आहोत. MahaRERA Reg:{" "}
                    <strong>{"{{rera_id}}"}</strong>. आज साइट व्हिजिट करायची आहे का?&rdquo;
                  </>
                ) : draftProfile.defaultLanguage === "hi" ? (
                  <>
                    &ldquo;नमस्ते <strong>{"{{client_name}}"}</strong> जी,{" "}
                    <strong>{"{{property_title}}"}</strong> का ब्रोशर संलग्न है। MahaRERA Reg:{" "}
                    <strong>{"{{rera_id}}"}</strong>। क्या हम साइट विजिट शेड्यूल करें?&rdquo;
                  </>
                ) : (
                  <>
                    &ldquo;Hello <strong>{"{{client_name}}"}</strong>, thank you for reaching out. Here is the brochure for{" "}
                    <strong>{"{{property_title}}"}</strong>. RERA Reg:{" "}
                    <strong>{"{{rera_id}}"}</strong>. Would you like to schedule a site visit?&rdquo;
                  </>
                )}
              </div>
              <p className="text-[11px] text-[#5B6B65]">
                Meta / DLT template approval is not polled automatically; confirm template approval directly in your Meta/Twilio Business Manager before live dispatch.
              </p>
            </div>
          </div>
        </Card>

        {/* ================= CARD 5: SUBSCRIPTION & TEAM SEATS ================= */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
            <div className="flex items-center gap-2.5">
              <CreditCard className="size-5 text-[#0F766E]" />
              <div>
                <h3 className="font-bold text-base text-[#14211C]">
                  Subscription &amp; Team Seats
                </h3>
                <p className="text-xs text-[#5B6B65]">
                  Workspace plan and active seats read directly from database.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {subscription ? subscription.workspaceStatus : "—"}
            </span>
          </div>

          {isLoading ? (
            <div className="h-32 bg-[#EEF1EF] animate-pulse rounded-lg" />
          ) : subscription ? (
            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-[#F8FAF9] border border-[#E3E7E4] rounded-xl flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-[#14211C]">
                    {subscription.planName
                      ? `${subscription.planName} Plan`
                      : "Plan not assigned"}
                  </div>
                  <div className="text-[11px] text-[#5B6B65] mt-0.5">
                    {subscription.planDescription ||
                      "Plan tier and billing cycle are managed by your platform administrator."}
                  </div>
                  {subscription.renewalDate && (
                    <div className="text-[11px] text-[#5B6B65] mt-1">
                      Renewal:{" "}
                      {new Date(subscription.renewalDate).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </div>
                  )}
                </div>
                {subscription.planName && subscription.planPriceInr !== null && (
                  <div className="text-right shrink-0">
                    <div className="text-sm font-extrabold text-[#0F766E]">
                      ₹{subscription.planPriceInr.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[10px] text-[#5B6B65]">per cycle</div>
                  </div>
                )}
              </div>

              <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#E3E7E4] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#14211C]">
                    Active Workspace Users
                  </span>
                  <span className="text-[#0F766E] font-bold">
                    {subscription.activeSeatsCount}{" "}
                    {subscription.activeSeatsCount === 1 ? "Active Seat" : "Active Seats"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                  {subscription.members.length === 0 ? (
                    <span className="text-[#5B6B65]">No active seats found.</span>
                  ) : (
                    subscription.members.map((m) => (
                      <span
                        key={m.id}
                        className="px-2 py-0.5 rounded bg-white border border-[#CCD4CE] text-[#14211C] inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="size-3 text-[#0F766E]" />
                        {m.name} ({m.role})
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 text-xs text-[#5B6B65]">Subscription metadata unavailable.</div>
          )}
        </Card>
      </div>

      <ConfirmActionDialog
        open={discardConfirmOpen}
        onOpenChange={setDiscardConfirmOpen}
        title="Discard Unsaved Changes?"
        description="You have unsaved edits in Agency Settings & RERA Profile. Discard them and restore the last saved values?"
        confirmLabel="Discard Changes"
        destructive
        onConfirm={handleConfirmDiscard}
      />
    </div>
  )
}
