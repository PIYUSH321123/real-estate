"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Building2, MapPin, ShieldCheck, UserCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Property } from "@/types/real-estate";
import { SITE_CONFIG } from "@/config/site-config";
import { toast } from "sonner";

interface MiniSiteData {
  id: string;
  agentName: string;
  agentEmail?: string;
  whatsappPhone?: string;
  slug: string;
  template: string;
  headline?: string;
  bio?: string;
  agencyName?: string;
  reraId?: string;
}

export default function AgentMiniSitePublicPage() {
  const params = useParams();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug || "";

  const [site, setSite] = React.useState<MiniSiteData | null>(null);
  const [properties, setProperties] = React.useState<Property[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  const [buyerName, setBuyerName] = React.useState("");
  const [buyerPhone, setBuyerPhone] = React.useState("");
  const [preferredBhk, setPreferredBhk] = React.useState("");

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/agent-sites/${encodeURIComponent(slug)}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (active) {
            setSite(data.site || null);
            setProperties(Array.isArray(data.properties) ? data.properties : []);
          }
        }
      } catch (err) {
        console.error("Failed to fetch mini-site:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    if (slug) load();
    return () => {
      active = false;
    };
  }, [slug]);

  const handleInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !buyerName.trim() || !buyerPhone.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: buyerName.trim(),
          mobile: buyerPhone.trim(),
          bhk: preferredBhk.trim() || undefined,
          assignedAgent: site.agentName,
          source: "Website",
          notes: `Submitted on agent mini-site (/agents/${site.slug})`,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      toast.success("Inquiry Sent", {
        description: `${site.agentName} will reach out shortly with matching options.`,
      });
      setBuyerName("");
      setBuyerPhone("");
      setPreferredBhk("");
    } catch {
      toast.error("Unable to submit inquiry right now.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7F5] flex items-center justify-center p-6 text-sm text-[#5B6B65]">
        Loading advisor portfolio...
      </div>
    );
  }

  if (!site) {
    return (
      <div className="min-h-screen bg-[#F6F7F5] flex flex-col items-center justify-center p-6 text-center gap-4">
        <UserCheck className="size-10 text-[#0F766E]" />
        <h1 className="text-xl font-bold text-[#14211C]">Advisor Portfolio Not Found</h1>
        <p className="text-sm text-[#5B6B65]">
          No published mini-site exists at <code className="font-mono">/agents/{slug}</code>.
        </p>
        <Link href="/home">
          <Button className="bg-[#0F766E] text-white text-xs">Explore Agency Showcase</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F5] text-[#14211C] py-8 px-4 md:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <Card className="p-6 bg-[#0F2F2A] text-white rounded-2xl border-0 flex flex-col sm:flex-row justify-between gap-4 items-start sm:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-semibold text-[#5EEAD4]">
              <ShieldCheck className="size-3.5" />
              <span>{site.agencyName || SITE_CONFIG.brandName}</span>
            </div>
            <h1 className="text-2xl font-extrabold">
              {site.headline || `${site.agentName} · Real Estate Advisor`}
            </h1>
            {site.bio && <p className="text-xs text-[#CFE3DE] max-w-xl">{site.bio}</p>}
          </div>
          <Link href="/home">
            <Button
              variant="outline"
              className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs"
            >
              All Properties
            </Button>
          </Link>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {properties.length === 0 ? (
              <Card className="sm:col-span-2 p-6 bg-white border border-[#E3E7E4] text-center text-xs text-[#5B6B65]">
                No listings are currently published to this portfolio.
              </Card>
            ) : (
              properties.map((p) => (
                <Link key={p.id} href={`/properties/${p.slug || p.id}`}>
                  <Card className="p-4 bg-white border border-[#E3E7E4] hover:border-[#0F766E] transition-colors rounded-xl h-full flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#5B6B65]">
                        <Building2 className="size-3.5 text-[#0F766E]" />
                        <span>{p.bhk}</span>
                      </div>
                      <h3 className="font-bold text-sm text-[#14211C] mt-1">{p.title}</h3>
                      <div className="flex items-center gap-1 text-xs text-[#5B6B65] mt-0.5">
                        <MapPin className="size-3 text-[#0F766E]" />
                        <span>{p.locality}</span>
                      </div>
                    </div>
                    <div className="text-base font-black text-[#0F766E] pt-2 border-t border-[#EEF1EF]">
                      {p.priceDisplay}
                    </div>
                  </Card>
                </Link>
              ))
            )}
          </div>

          <Card className="lg:col-span-5 p-6 bg-white border border-[#E3E7E4] rounded-2xl space-y-4">
            <h2 className="text-lg font-bold text-[#14211C]">Contact {site.agentName}</h2>
            <p className="text-xs text-[#5B6B65]">
              Submit your requirements to receive matching brochures and schedule a site tour.
            </p>
            <form onSubmit={handleInquiry} className="space-y-3 text-xs">
              <div>
                <Label className="text-xs font-semibold">Your Name</Label>
                <Input
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Enter full name"
                  className="mt-1 h-9 text-xs"
                  required
                />
              </div>
              <div>
                <Label className="text-xs font-semibold">Mobile / WhatsApp</Label>
                <Input
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="mt-1 h-9 text-xs"
                  required
                />
              </div>
              <div>
                <Label className="text-xs font-semibold">Preferred Configuration (Optional)</Label>
                <Input
                  value={preferredBhk}
                  onChange={(e) => setPreferredBhk(e.target.value)}
                  placeholder="e.g. 2 BHK / 3 BHK"
                  className="mt-1 h-9 text-xs"
                />
              </div>
              <Button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold h-10 text-xs"
              >
                {submitting ? "Sending..." : "Request Details"}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
