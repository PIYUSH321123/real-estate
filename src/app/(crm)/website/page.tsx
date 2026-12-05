"use client"

import * as React from "react"
import Link from "next/link"
import {
  Check,
  ExternalLink,
  Globe,
  MessageSquare,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { useCrmStore } from "@/hooks/use-crm-store"
import { generateUniqueSlug, normalizeEditableSlug } from "@/lib/utils/slugify"
import { toast } from "sonner"

export default function AgentMiniWebsitePage() {
  const activeAgent = useActiveAgent()
  const { properties } = useCrmStore()

  const [template, setTemplate] = React.useState("Clean")
  const [slug, setSlug] = React.useState("")
  const [headline, setHeadline] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [appOrigin, setAppOrigin] = React.useState(
    process.env.NEXT_PUBLIC_APP_URL || ""
  )

  React.useEffect(() => {
    if (typeof window !== "undefined" && !appOrigin) {
      setAppOrigin(window.location.origin)
    }
  }, [appOrigin])

  React.useEffect(() => {
    let active = true
    async function loadSite() {
      try {
        const res = await fetch("/api/agent-sites", { cache: "no-store" })
        if (res.ok) {
          const data = await res.json()
          if (active && data.site) {
            setSlug(data.site.slug || "")
            setTemplate(data.site.template || "Clean")
            setHeadline(data.site.headline || "")
            return
          }
        }
      } catch {
        // Fallback to generated slug from authenticated agent
      }
      if (active && activeAgent.name) {
        setSlug((prev) => prev || generateUniqueSlug(activeAgent.name, [], "agent"))
      }
    }
    loadSite()
    return () => {
      active = false
    }
  }, [activeAgent.name])

  const effectiveSlug =
    normalizeEditableSlug(slug) ||
    generateUniqueSlug(activeAgent.name || "advisor", [], "agent")
  const livePath = `/agents/${effectiveSlug}`
  const liveFullUrl = appOrigin ? `${appOrigin.replace(/\/$/, "")}${livePath}` : livePath

  const handlePublish = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/agent-sites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: effectiveSlug,
          template,
          headline: headline || `${activeAgent.name || "Advisor"} · Property Advisory`,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (data.suggestedSlug) {
          setSlug(data.suggestedSlug)
        }
        toast.error(data.error || "Could not update mini-site slug")
        return
      }
      if (data.site?.slug) setSlug(data.site.slug)
      toast.success("Mini-Website Published!", {
        description: `Live at ${liveFullUrl}. All form entries route directly to your leads pipeline.`,
      })
    } catch {
      toast.error("Failed to save mini-site settings.")
    } finally {
      setSaving(false)
    }
  }

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(
      `Hello! View my verified property portfolio at ${liveFullUrl}`
    )
    window.open(`https://wa.me/?text=${text}`, "_blank")
  }

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
            Agent Mini-website
          </h1>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Personal digital storefront for consultants to showcase verified listings and capture buyer inquiries.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            onClick={handleShareWhatsApp}
            className="border-[#0F766E] text-[#0F766E] hover:bg-[#E3F2EF] font-semibold text-xs h-9 px-3"
          >
            <MessageSquare className="size-3.5 mr-1" />
            Send on WhatsApp
          </Button>
          <Button
            onClick={handlePublish}
            disabled={saving}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-semibold rounded-lg px-4 py-2 flex items-center gap-2 shadow-sm text-xs h-9 cursor-pointer"
          >
            <Globe className="size-4" />
            <span>{saving ? "Publishing..." : "Publish site"}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 p-5 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="font-semibold text-base text-[#14211C] border-b border-[#EEF1EF] pb-3 mb-4">
              Site settings
            </h3>

            <div className="flex flex-col gap-4 text-xs">
              <div className="grid gap-1.5">
                <Label className="text-[#5B6B65]">Design Template</Label>
                <div className="flex gap-2">
                  {["Clean", "Bold", "Classic"].map((t) => (
                    <Button
                      key={t}
                      type="button"
                      variant={template === t ? "default" : "outline"}
                      onClick={() => setTemplate(t)}
                      className={`flex-1 text-xs h-8 ${
                        template === t
                          ? "bg-[#0F766E] text-white"
                          : "border-[#E3E7E4] text-[#14211C]"
                      }`}
                    >
                      {t}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="address" className="text-[#5B6B65]">Editable Mini-Site Slug</Label>
                <div className="flex items-center gap-1 bg-[#F6F7F5] border border-[#E3E7E4] rounded-lg px-3 py-1.5">
                  <span className="text-[#5B6B65]">/agents/</span>
                  <input
                    id="address"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                    placeholder="your-unique-slug"
                    className="font-bold text-[#14211C] bg-transparent outline-none w-full"
                  />
                </div>
              </div>

              <div className="p-3 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4]">
                <div className="font-bold text-[#14211C] mb-1">Listings shown</div>
                <div className="text-[#5B6B65]">
                  {properties.length} inventory units picked from your catalog. Automatically syncs price adjustments.
                </div>
              </div>

              <div className="p-3 bg-[#F6F7F5] rounded-lg border border-[#E3E7E4]">
                <div className="font-bold text-[#14211C] mb-1">Lead capture fields</div>
                <div className="text-[#5B6B65]">
                  Client Name · Mobile Number · Preferred Configuration
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 bg-[#F1F8F6] border border-[#CFE3DE] rounded-lg mt-6 text-[11px] text-[#0B4F49] flex items-center justify-between gap-2">
            <span>
              Every form entry automatically becomes a lead with source <strong>Website</strong>.
            </span>
            <Link href={livePath} className="font-bold underline shrink-0 inline-flex items-center gap-1">
              <span>Preview</span>
              <ExternalLink className="size-3" />
            </Link>
          </div>
        </Card>

        <Card className="lg:col-span-7 p-6 bg-white border border-[#E3E7E4] rounded-xl shadow-xs flex flex-col justify-between">
          <div className="border border-[#E3E7E4] rounded-xl overflow-hidden shadow-xs">
            <div className="bg-[#ECEFED] px-4 py-2 border-b border-[#E3E7E4] flex items-center justify-between text-xs text-[#5B6B65]">
              <div className="flex items-center gap-1.5">
                <div className="size-2.5 rounded-full bg-[#E3544D]" />
                <div className="size-2.5 rounded-full bg-[#E5B537]" />
                <div className="size-2.5 rounded-full bg-[#57C344]" />
              </div>
              <span className="font-mono text-[11px] truncate max-w-xs">{liveFullUrl}</span>
              <Link href={livePath} className="hover:text-[#0F766E]">
                <ExternalLink className="size-3" />
              </Link>
            </div>

            <div className="p-6 bg-[#FAF9F5] flex flex-col gap-5">
              <div>
                <h2 className="text-xl font-extrabold text-[#14211C]">
                  {headline || `${activeAgent.name || "Your"} · Real Estate Advisory`}
                </h2>
                <p className="text-xs text-[#5B6B65] mt-1">
                  Personal verified listings showcase powered by your agency inventory.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {properties.length === 0 ? (
                  <div className="sm:col-span-2 p-4 bg-white rounded-lg border border-dashed border-[#CCD4CE] text-center text-xs text-[#5B6B65]">
                    No properties in catalog yet. Add listings under Properties to display them here.
                  </div>
                ) : (
                  properties.slice(0, 2).map((p) => (
                    <div key={p.id} className="p-3 bg-white rounded-lg border border-[#E3E7E4] shadow-xs">
                      <div className="font-bold text-xs text-[#14211C]">{p.title}</div>
                      <div className="text-[11px] text-[#5B6B65]">{p.bhk} · {p.locality}</div>
                      <div className="text-sm font-extrabold text-[#0F766E] mt-1">{p.priceDisplay}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-4 bg-white rounded-xl border border-[#E3E7E4]">
                <div className="font-bold text-xs text-[#14211C] mb-2">Request Property Brochure</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <input placeholder="Your Name" className="p-2 border rounded text-xs bg-[#F6F7F5]" readOnly />
                  <input placeholder="Mobile Number" className="p-2 border rounded text-xs bg-[#F6F7F5]" readOnly />
                </div>
                <button
                  type="button"
                  onClick={handlePublish}
                  className="w-full mt-2.5 bg-[#0F766E] text-white text-xs font-semibold py-2 rounded-lg inline-flex items-center justify-center gap-1.5"
                >
                  <Check className="size-3.5" />
                  <span>Save &amp; Publish Mini-Site</span>
                </button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
