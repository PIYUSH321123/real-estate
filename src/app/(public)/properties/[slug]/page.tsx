"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  Calendar,
  CheckCircle2,
  MapPin,
  Maximize2,
  ShieldCheck,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Property } from "@/types/real-estate";
import { SITE_CONFIG } from "@/config/site-config";
import { toast } from "sonner";

export default function PublicPropertyDetailPage() {
  const params = useParams();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug || "";

  const [property, setProperty] = React.useState<Property | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  const [buyerName, setBuyerName] = React.useState("");
  const [buyerPhone, setBuyerPhone] = React.useState("");
  const [visitDate, setVisitDate] = React.useState("");

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const companySlug = new URLSearchParams(window.location.search).get("companySlug");
        const query = companySlug ? `?companySlug=${encodeURIComponent(companySlug)}` : "";
        const res = await fetch(`/api/public/properties/${encodeURIComponent(slug)}${query}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (active && data.property) {
            setProperty(data.property);
          }
        }
      } catch (err) {
        console.error("Failed to fetch property:", err);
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
    if (!property || !buyerName.trim() || !buyerPhone.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: buyerName.trim(),
          mobile: buyerPhone.trim(),
          bhk: property.bhk,
          locality: property.locality,
          budgetDisplay: property.priceDisplay,
          propertyId: property.id,
          propertyTitle: property.title,
          source: "Website",
          notes: visitDate ? `Preferred site visit date: ${visitDate}` : undefined,
        }),
      });
      if (!res.ok) throw new Error("Failed to submit inquiry");
      toast.success("Site Visit Request Received", {
        description: `Our advisor will confirm your walkthrough for ${property.title}.`,
      });
      setBuyerName("");
      setBuyerPhone("");
      setVisitDate("");
    } catch {
      toast.error("Unable to submit inquiry right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7F5] flex items-center justify-center p-6 text-sm text-[#5B6B65]">
        Loading property details...
      </div>
    );
  }

  if (!property) {
    return (
      <div className="min-h-screen bg-[#F6F7F5] flex flex-col items-center justify-center p-6 text-center gap-4">
        <Building2 className="size-10 text-[#0F766E]" />
        <h1 className="text-xl font-bold text-[#14211C]">Property Not Found</h1>
        <p className="text-sm text-[#5B6B65]">
          The listing URL <code className="font-mono">/properties/{slug}</code> could not be found.
        </p>
        <Link href="/home">
          <Button className="bg-[#0F766E] text-white text-xs">Browse All Properties</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F5] text-[#14211C] py-8 px-4 md:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to {SITE_CONFIG.brandName} Showcase</span>
          </Link>
          <span className="text-[11px] font-mono text-[#5B6B65]">
            /properties/{property.slug || property.id}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-7 overflow-hidden bg-white border border-[#E3E7E4] rounded-2xl">
            {property.imageUrl && (
              <div className="h-64 md:h-80 w-full bg-[#E3F2EF] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={property.imageUrl}
                  alt={property.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-2xl font-extrabold text-[#14211C]">{property.title}</h1>
                  <div className="flex items-center gap-1.5 text-xs text-[#5B6B65] mt-1">
                    <MapPin className="size-3.5 text-[#0F766E]" />
                    <span>
                      {property.locality}
                      {property.city ? `, ${property.city}` : ""}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-black text-[#0F766E]">{property.priceDisplay}</div>
                  <div className="text-[11px] text-[#5B6B65]">{property.status}</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#EEF1EF] text-xs">
                <div>
                  <span className="text-[#5B6B65] block">Configuration</span>
                  <span className="font-bold text-[#14211C]">{property.bhk}</span>
                </div>
                <div>
                  <span className="text-[#5B6B65] block">Carpet Area</span>
                  <span className="font-bold text-[#14211C] flex items-center gap-1">
                    <Maximize2 className="size-3 text-[#0F766E]" />
                    {property.sqft ? `${property.sqft.toLocaleString()} sqft` : "On Request"}
                  </span>
                </div>
                <div>
                  <span className="text-[#5B6B65] block">Possession</span>
                  <span className="font-bold text-[#14211C]">
                    {property.possessionDate || "Ready"}
                  </span>
                </div>
              </div>

              {property.reraNumber && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#E3F2EF] text-[#0F766E]">
                  <ShieldCheck className="size-3.5" />
                  <span>RERA ID: {property.reraNumber}</span>
                </div>
              )}

              {property.description && (
                <p className="text-sm text-[#5B6B65] leading-relaxed">{property.description}</p>
              )}

              {property.amenities && property.amenities.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6B65] mb-2">
                    Key Amenities
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {property.amenities.map((a) => (
                      <span
                        key={a}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F6F7F5] border border-[#E3E7E4] text-xs font-medium"
                      >
                        <CheckCircle2 className="size-3 text-[#0F766E]" />
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>

          <Card className="lg:col-span-5 p-6 bg-white border border-[#E3E7E4] rounded-2xl space-y-4">
            <div className="flex items-center gap-2">
              <BadgeCheck className="size-5 text-[#0F766E]" />
              <h2 className="text-lg font-bold text-[#14211C]">Book a Private Walkthrough</h2>
            </div>
            <p className="text-xs text-[#5B6B65]">
              Request floor plans, cost sheet, and a guided site visit for{" "}
              <strong>{property.title}</strong>.
            </p>

            <form onSubmit={handleInquiry} className="space-y-3 text-xs">
              <div>
                <Label className="text-xs font-semibold">Full Name</Label>
                <Input
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Enter your name"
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
                <Label className="text-xs font-semibold">Preferred Visit Date</Label>
                <div className="relative mt-1">
                  <Calendar className="size-3.5 text-[#5B6B65] absolute left-3 top-2.5" />
                  <Input
                    type="date"
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
              </div>
              <Button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold h-10 text-xs"
              >
                {submitting ? "Sending..." : "Request Brochure & Site Visit"}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
