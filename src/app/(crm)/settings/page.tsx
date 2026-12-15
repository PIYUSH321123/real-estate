"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  AlertCircle,
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  FileSpreadsheet,
  Globe,
  Key,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  QrCode,
  RefreshCw,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  User,
  Users,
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
import { toast } from "sonner"
import { useAgentList } from "@/hooks/use-active-agent"

export default function SettingsPage() {
  const params = useParams()
  const companySlug = (Array.isArray(params.company) ? params.company[0] : params.company) || (process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG || "")
  const agents = useAgentList()

  // Agency Profile State
  const [isLoadingSettings, setIsLoadingSettings] = React.useState(true)
  const [settingsError, setSettingsError] = React.useState<string | null>(null)
  const [isSavingSettings, setIsSavingSettings] = React.useState(false)
  const [agencyName, setAgencyName] = React.useState("")
  const [reraNumber, setReraNumber] = React.useState("")
  const [gstin, setGstin] = React.useState("")
  const [principalBroker, setPrincipalBroker] = React.useState("")
  const [supportPhone, setSupportPhone] = React.useState("")
  const [supportEmail, setSupportEmail] = React.useState("")
  const [address, setAddress] = React.useState("")
  const [autoWatermarkRera, setAutoWatermarkRera] = React.useState(true)

  React.useEffect(() => {
    let active = true
    fetch("/api/settings", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || "Failed to load settings")
        if (active && data.company) {
          setAgencyName(data.company.name || "")
          setReraNumber(data.company.reraId || "")
          setSupportPhone(data.company.phone || "")
          setSupportEmail(data.company.email || "")
          setSettingsError(null)
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setSettingsError(err instanceof Error ? err.message : "Failed to load settings")
        }
      })
      .finally(() => {
        if (active) setIsLoadingSettings(false)
      })
    return () => {
      active = false
    }
  }, [])

  // Cloud API States
  const [whatsappConnected, setWhatsappConnected] = React.useState(true)
  const [metaWebhookConnected, setMetaWebhookConnected] = React.useState(true)
  const [portalsConnected, setPortalsConnected] = React.useState(true)
  const [gcalConnected, setGcalConnected] = React.useState(true)

  // Language & Template Settings
  const [defaultLanguage, setDefaultLanguage] = React.useState<"en" | "hi" | "mr">("en")

  // RBAC Matrix Permissions
  const [permissions, setPermissions] = React.useState({
    owner: { viewUnassigned: true, reassignLeads: true, exportData: true, issueInvoices: true, viewCommissions: true, deleteRecords: true },
    manager: { viewUnassigned: true, reassignLeads: true, exportData: true, issueInvoices: true, viewCommissions: true, deleteRecords: false },
    agent: { viewUnassigned: false, reassignLeads: false, exportData: false, issueInvoices: false, viewCommissions: true, deleteRecords: false },
    telecaller: { viewUnassigned: true, reassignLeads: false, exportData: false, issueInvoices: false, viewCommissions: false, deleteRecords: false },
  })

  // Selected Plan
  const [selectedPlan, setSelectedPlan] = React.useState("agency")

  const togglePermission = (role: keyof typeof permissions, key: keyof typeof permissions.owner) => {
    setPermissions((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        [key]: !prev[role][key],
      },
    }))
  }

  const handleSave = async () => {
    setIsSavingSettings(true)
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(agencyName.trim() ? { name: agencyName.trim() } : {}),
          reraId: reraNumber.trim() || null,
          phone: supportPhone.trim() || null,
          email: supportEmail.trim() || null,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || "Failed to save agency settings")
      }
      setSettingsError(null)
      toast.success("Settings & MahaRERA Profile Saved", {
        description: "Agency profile persisted to PostgreSQL.",
      })
    } catch (err: unknown) {
      toast.error("Save Failed", {
        description: err instanceof Error ? err.message : "Could not save settings.",
      })
    } finally {
      setIsSavingSettings(false)
    }
  }

  const copyWebhookUrl = (url: string) => {
    navigator.clipboard.writeText(url)
    toast.success("Endpoint Copied to Clipboard", {
      description: url,
    })
  }

  return (
    <div className="flex-1 p-4 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E3F2EF] text-[#0F766E] border border-[#CFE3DE]">
              <ShieldCheck className="size-3.5" />
              {reraNumber ? "RERA Registered" : "RERA Profile"}
            </span>
            <span className="text-xs text-[#5B6B65]">
              · {isLoadingSettings ? "Loading workspace..." : settingsError ? settingsError : `Workspace: ${companySlug || "Active"}`}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
            Settings &amp; Agency RERA Profile
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Configure MahaRERA agency credentials, cloud webhooks, role data isolation, and multi-lingual messaging templates.
          </p>
        </div>

        <Button
          onClick={handleSave}
          disabled={isSavingSettings || isLoadingSettings}
          className="bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs h-9 px-4 flex items-center gap-2 shadow-sm cursor-pointer"
        >
          <Save className="size-4" />
          <span>{isSavingSettings ? "Saving..." : "Save Changes"}</span>
        </Button>
      </div>

      {/* Grid: Agency Profile & Cloud Integrations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ================= CARD 1: AGENCY RERA LEGAL PROFILE ================= */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
            <div className="flex items-center gap-2.5">
              <Building2 className="size-5 text-[#0F766E]" />
              <div>
                <h3 className="font-bold text-base text-[#14211C]">Agency Legal &amp; RERA Profile</h3>
                <p className="text-xs text-[#5B6B65]">Official credentials printed on client invoices and property brochures.</p>
              </div>
            </div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
              Verified
            </span>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Registered Legal Entity Name</Label>
              <Input
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">MahaRERA Agent Reg No.</Label>
                <div className="relative">
                  <Input
                    value={reraNumber}
                    onChange={(e) => setReraNumber(e.target.value)}
                    className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C] font-mono font-semibold"
                  />
                  <BadgeCheck className="size-4 text-[#0F766E] absolute right-2.5 top-2.5" />
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">GSTIN (Maharashtra 27)</Label>
                <Input
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C] font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Principal Broker / Signatory</Label>
                <Input
                  value={principalBroker}
                  onChange={(e) => setPrincipalBroker(e.target.value)}
                  className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Agency Official Phone</Label>
                <Input
                  value={supportPhone}
                  onChange={(e) => setSupportPhone(e.target.value)}
                  className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Office HQ Address</Label>
              <Textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="text-xs min-h-[60px] bg-white border-[#CCD4CE] text-[#14211C]"
              />
            </div>

            {/* Auto Watermark Checkbox */}
            <div className="p-3 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <QrCode className="size-4 text-[#0F766E] shrink-0" />
                <div>
                  <div className="font-bold text-[#14211C]">Mandatory MahaRERA Watermark &amp; QR</div>
                  <div className="text-[11px] text-[#5B6B65]">
                    Stamp Reg. {reraNumber} and verify QR code on all outgoing PDF brochures.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAutoWatermarkRera(!autoWatermarkRera)}
                className="text-[#0F766E] cursor-pointer"
              >
                {autoWatermarkRera ? (
                  <ToggleRight className="size-6 text-[#0F766E]" />
                ) : (
                  <ToggleLeft className="size-6 text-gray-400" />
                )}
              </button>
            </div>
          </div>
        </Card>

        {/* ================= CARD 2: CLOUD INTEGRATIONS ================= */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
            <div className="flex items-center gap-2.5">
              <Layers className="size-5 text-[#0F766E]" />
              <div>
                <h3 className="font-bold text-base text-[#14211C]">Cloud Integrations &amp; Webhooks</h3>
                <p className="text-xs text-[#5B6B65]">Real-time connectivity to WhatsApp Cloud API, Meta Ads, and Portals.</p>
              </div>
            </div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
              4 Connected
            </span>
          </div>

          <div className="space-y-3 text-xs">
            {/* WhatsApp Cloud API */}
            <div className="p-3 bg-[#F8FAF9] border border-[#E3E7E4] rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="size-4 text-emerald-600 shrink-0" />
                <div>
                  <div className="font-bold text-[#14211C] flex items-center gap-1.5">
                    <span>WhatsApp Cloud API</span>
                    <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-semibold">
                      {supportPhone ? "Configured" : "Not Configured"}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5B6B65]">
                    {supportPhone ? `Sender configured (${supportPhone})` : "Configure TWILIO_WHATSAPP_NUMBER in environment"}
                  </div>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled
                title="Coming soon"
                className="h-7 text-[11px] bg-white text-[#5B6B65] border border-[#CCD4CE] opacity-70"
              >
                Coming soon
              </Button>
            </div>

            {/* Meta Ads Webhook */}
            <div className="p-3 bg-[#F8FAF9] border border-[#E3E7E4] rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sparkles className="size-4 text-blue-600 shrink-0" />
                <div>
                  <div className="font-bold text-[#14211C] flex items-center gap-1.5">
                    <span>Meta Lead Ads Webhook</span>
                    <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded font-semibold">
                      OAuth Ready
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5B6B65]">Instant lead ingestion from FB/IG lead forms</div>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyWebhookUrl(`${process.env.NEXT_PUBLIC_APP_URL || window.location.origin}/api/webhooks/meta-ads?tenant=${companySlug}`)}
                className="h-7 text-[11px] bg-white text-[#14211C] hover:text-[#14211C] hover:bg-[#EEF1EF] border border-[#CCD4CE] cursor-pointer flex items-center gap-1"
              >
                <Copy className="size-3" />
                Copy URL
              </Button>
            </div>

            {/* 99acres & MagicBricks */}
            <div className="p-3 bg-[#F8FAF9] border border-[#E3E7E4] rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Globe className="size-4 text-amber-600 shrink-0" />
                <div>
                  <div className="font-bold text-[#14211C] flex items-center gap-1.5">
                    <span>99acres &amp; MagicBricks Sync</span>
                    <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-semibold">
                      Planned
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5B6B65]">Manage portal connectors under Integrations</div>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled
                title="Coming soon"
                className="h-7 text-[11px] bg-white text-[#5B6B65] border border-[#CCD4CE] opacity-70"
              >
                Coming soon
              </Button>
            </div>

            {/* Google Calendar & Maps */}
            <div className="p-3 bg-[#F8FAF9] border border-[#E3E7E4] rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Calendar className="size-4 text-rose-600 shrink-0" />
                <div>
                  <div className="font-bold text-[#14211C] flex items-center gap-1.5">
                    <span>Google Calendar &amp; Maps API</span>
                    <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-semibold">
                      Planned
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5B6B65]">Route Optimizer &amp; Site visit event dispatch</div>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled
                title="Coming soon"
                className="h-7 text-[11px] bg-white text-[#5B6B65] border border-[#CCD4CE] opacity-70"
              >
                Coming soon
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {/* ================= SECTION 3: RBAC PERMISSIONS MATRIX ================= */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-[#EEF1EF] pb-3">
          <div className="flex items-center gap-2.5">
            <Lock className="size-5 text-[#0F766E]" />
            <div>
              <h3 className="font-bold text-base text-[#14211C]">Role-Based Access Control (RBAC) Data Matrix</h3>
              <p className="text-xs text-[#5B6B65]">
                Strict data isolation ensures property consultants and telecallers cannot breach lead pools or export client databases.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded bg-[#E3F2EF] text-[#0B4F49]">
            DPDP Data Isolation Active
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8FAF9] text-[#5B6B65] border-b border-[#E3E7E4]">
                <th className="py-2.5 px-3 font-semibold">CRM Capability / Permission</th>
                <th className="py-2.5 px-3 font-semibold text-center">Agency Owner</th>
                <th className="py-2.5 px-3 font-semibold text-center">Sales Manager</th>
                <th className="py-2.5 px-3 font-semibold text-center">Property Consultant</th>
                <th className="py-2.5 px-3 font-semibold text-center">Telecaller</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1EF]">
              {[
                { key: "viewUnassigned" as const, label: "View Unassigned Lead Pool", desc: "Access raw inbound portal leads" },
                { key: "reassignLeads" as const, label: "Reassign Team Leads", desc: "Move leads between consultants" },
                { key: "exportData" as const, label: "Export Client Database (CSV)", desc: "Requires 2FA under DPDP Act" },
                { key: "issueInvoices" as const, label: "Generate GST Tax Invoices", desc: "Official billing & token receipts" },
                { key: "viewCommissions" as const, label: "View Brokerage & Deals", desc: "Commercial deal payout terms" },
                { key: "deleteRecords" as const, label: "Permanent Record Deletion", desc: "Hard purge of contacts & leads" },
              ].map((perm) => (
                <tr key={perm.key} className="hover:bg-[#F9FAF9] transition-colors">
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#14211C]">{perm.label}</div>
                    <div className="text-[11px] text-[#5B6B65]">{perm.desc}</div>
                  </td>

                  {(["owner", "manager", "agent", "telecaller"] as const).map((role) => {
                    const isEnabled = permissions[role][perm.key]
                    return (
                      <td key={role} className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => togglePermission(role, perm.key)}
                          className={`inline-flex items-center justify-center size-6 rounded-md transition-all cursor-pointer ${
                            isEnabled
                              ? "bg-[#0F766E] text-white shadow-xs"
                              : "bg-[#F1F3F2] text-gray-400 hover:bg-[#E3E7E4]"
                          }`}
                        >
                          {isEnabled ? <Check className="size-3.5 stroke-[3]" /> : <span className="text-xs">✕</span>}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Grid: Multi-Lingual & Plan Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ================= CARD 4: MULTI-LINGUAL MESSAGING ================= */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
            <div className="flex items-center gap-2.5">
              <Globe className="size-5 text-[#0F766E]" />
              <div>
                <h3 className="font-bold text-base text-[#14211C]">Multi-Lingual Messaging &amp; Templates</h3>
                <p className="text-xs text-[#5B6B65]">Deliver localized WhatsApp brochures in English, Hindi, and Marathi.</p>
              </div>
            </div>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <Label className="text-xs font-semibold text-[#14211C] mb-1 block">Default Customer Outreach Language</Label>
              <Select value={defaultLanguage} onValueChange={(val) => setDefaultLanguage(val as "en" | "hi" | "mr")}>
                <SelectTrigger className="h-9 text-xs bg-white border-[#CCD4CE] text-[#14211C]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border-[#CCD4CE]">
                  <SelectItem value="en" className="text-xs cursor-pointer">English (Primary)</SelectItem>
                  <SelectItem value="mr" className="text-xs cursor-pointer">Marathi · मराठी (Maharashtra Regional)</SelectItem>
                  <SelectItem value="hi" className="text-xs cursor-pointer">Hindi · हिंदी (National)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Template Preview */}
            <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#E3E7E4] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-[#14211C]">
                  {defaultLanguage === "mr"
                    ? "मराठी WhatsApp संदेश पूर्वावलोकन"
                    : defaultLanguage === "hi"
                    ? "हिंदी WhatsApp संदेश पूर्वावलोकन"
                    : "English WhatsApp Message Preview"}
                </span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded">
                  Meta Template Approved
                </span>
              </div>

              <div className="p-2.5 bg-white rounded border border-[#CCD4CE] text-[#334155] text-[11px] leading-relaxed font-sans">
                {defaultLanguage === "mr" ? (
                  <>
                    &ldquo;नमस्कार <strong>{"{{client_name}}"}</strong> जी, आपण विचारणा केलेल्या <strong>{"{{property_title}}"}</strong> चे अधिकृत MahaRERA माहितीपत्रक पाठवत आहोत. MahaRERA नोंदणी: <strong>{"{{rera_id}}"}</strong>. आज साइट व्हिजिट करायची आहे का?&rdquo;
                  </>
                ) : defaultLanguage === "hi" ? (
                  <>
                    &ldquo;नमस्ते <strong>{"{{client_name}}"}</strong> जी, <strong>{"{{property_title}}"}</strong> का आधिकारिक MahaRERA ब्रोशर संलग्न है। MahaRERA Reg: <strong>{"{{rera_id}}"}</strong>। क्या हम साइट विजिट शेड्यूल करें?&rdquo;
                  </>
                ) : (
                  <>
                    &ldquo;Hello <strong>{"{{client_name}}"}</strong>, thank you for reaching out. Here is the verified e-brochure for <strong>{"{{property_title}}"}</strong>. RERA Reg: <strong>{"{{rera_id}}"}</strong>. Would you like to schedule an accompanied site visit?&rdquo;
                  </>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* ================= CARD 5: SUBSCRIPTION PLANS & SEATS ================= */}
        <Card className="p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#EEF1EF] pb-3">
            <div className="flex items-center gap-2.5">
              <CreditCard className="size-5 text-[#0F766E]" />
              <div>
                <h3 className="font-bold text-base text-[#14211C]">Subscription &amp; Team Seats</h3>
                <p className="text-xs text-[#5B6B65]">Plan features, billing cycle, and active licensed users.</p>
              </div>
            </div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0B4F49]">
              Active Pro
            </span>
          </div>

          <div className="space-y-3 text-xs">
            {/* Active Plan Pill */}
            <div className="p-3.5 bg-[#F1F8F6] border border-[#0F766E] rounded-xl flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 font-bold text-sm text-[#0F766E]">
                  <span>Agency Elite Pro</span>
                  <span className="text-[10px] bg-[#E3F2EF] text-[#0B4F49] px-2 py-0.5 rounded font-bold">
                    Current Plan
                  </span>
                </div>
                <div className="text-[11px] text-[#5B6B65] mt-0.5">
                  10 Agent Seats · Multi-touch CAC attribution · Co-broking network · WhatsApp API included
                </div>
              </div>
              <div className="text-right">
                <span className="font-black text-sm text-[#0F766E]">₹ 7,999</span>
                <span className="text-[10px] text-[#5B6B65] block">/ month</span>
              </div>
            </div>

            {/* Seat Utilization Bar */}
            <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#E3E7E4] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#14211C]">Active Workspace Users</span>
                <span className="text-[#0F766E] font-bold">{agents.length} Active Member{agents.length === 1 ? "" : "s"}</span>
              </div>
              <div className="w-full bg-[#E3E7E4] h-2 rounded-full overflow-hidden">
                <div className="bg-[#0F766E] h-full rounded-full" style={{ width: `${Math.min(100, agents.length * 10)}%` }} />
              </div>
              <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                {agents.length === 0 ? (
                  <span className="text-[#5B6B65]">No active team members loaded yet.</span>
                ) : (
                  agents.map((ag) => (
                    <span key={ag.name} className="px-2 py-0.5 rounded bg-white border border-[#CCD4CE] text-[#14211C]">
                      {ag.name} ({ag.role})
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="pt-2 text-center text-xs text-[#5B6B65]">
              Billing &amp; subscription status is managed by your workspace administrator.
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
