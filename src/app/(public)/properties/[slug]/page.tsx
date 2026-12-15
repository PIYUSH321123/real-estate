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
import { submitWebsiteLead } from "@/lib/services/lead-service";
import { toast } from "sonner";

function normalizeIndianPhone10(raw: string): string | null {
  const digits = (raw || "").replace(/\D/g, "");
  const clean10 = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(clean10) ? clean10 : null;
}

export default function PublicPropertyDetailPage() {
  const params = useParams();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug || "";

  const [property, setProperty] = React.useState<Property | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  const [buyerName, setBuyerName] = React.useState("");
  const [buyerPhone, setBuyerPhone] = React.useState("");
  const [visitDate, setVisitDate] = React.useState("");
  const [isOtpVerified, setIsOtpVerified] = React.useState(false);
  const [authStep, setAuthStep] = React.useState<"details" | "otp">("details");
  const [otpCode, setOtpCode] = React.useState("");
  const [formError, setFormError] = React.useState("");

  React.useEffect(() => {
    let active = true;
    async function hydrateBuyer() {
      try {
        const res = await fetch("/api/me", { credentials: "include", cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (active && data?.name && data?.phone) {
          setBuyerName(data.name);
          setBuyerPhone(data.phone);
          setIsOtpVerified(true);
        }
      } catch {
        // Buyer not verified yet
      }
    }
    void hydrateBuyer();
    return () => {
      active = false;
    };
  }, []);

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

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const trimmedName = buyerName.trim();
    const clean10 = normalizeIndianPhone10(buyerPhone);
    if (trimmedName.length < 2) {
      setFormError("Please enter your full name.");
      return;
    }
    if (!clean10) {
      setFormError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/otp/send", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: `+91${clean10}` }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Unable to send verification OTP.");
        return;
      }
      setAuthStep("otp");
      setOtpCode("");
      toast.info("Verification OTP Sent", {
        description: `Enter the code sent to +91 ${clean10}.`,
      });
    } catch {
      setFormError("Network error while sending OTP.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const clean10 = normalizeIndianPhone10(buyerPhone);
    const cleanCode = otpCode.trim();
    if (!clean10) {
      setFormError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (!/^\d{4,8}$/.test(cleanCode)) {
      setFormError("Please enter the numeric verification code.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: `+91${clean10}`,
          code: cleanCode,
          name: buyerName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Invalid verification code.");
        return;
      }
      setBuyerPhone(`+91${clean10}`);
      setIsOtpVerified(true);
      setAuthStep("details");
      toast.success("Phone Verified", {
        description: "Submitting your brochure & site visit request...",
      });

      if (property) {
        const leadResult = await submitWebsiteLead({
          name: buyerName.trim(),
          mobile: `+91${clean10}`,
          propertyId: property.id,
          propertyTitle: property.title,
          locality: property.locality,
          bhk: property.bhk,
          preferredDay: visitDate || undefined,
          inquiryType: "visit",
          notes: visitDate ? `Preferred site visit date: ${visitDate}` : undefined,
        });
        if (!leadResult.success) {
          setFormError(leadResult.message);
          return;
        }
        toast.success("Site Visit Request Received", {
          description: `Our advisor will confirm your walkthrough for ${property.title}.`,
        });
        setVisitDate("");
      }
    } catch {
      setFormError("Unable to verify code right now.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property || !buyerName.trim() || !buyerPhone.trim()) return;
    setFormError("");
    setSubmitting(true);
    try {
      const result = await submitWebsiteLead({
        name: buyerName.trim(),
        mobile: buyerPhone.trim(),
        propertyId: property.id,
        propertyTitle: property.title,
        locality: property.locality,
        bhk: property.bhk,
        preferredDay: visitDate || undefined,
        inquiryType: "visit",
        notes: visitDate ? `Preferred site visit date: ${visitDate}` : undefined,
      });
      if (!result.success) {
        setFormError(result.message);
        return;
      }
      toast.success("Site Visit Request Received", {
        description: `Our advisor will confirm your walkthrough for ${property.title}.`,
      });
      setVisitDate("");
    } catch {
      setFormError("Unable to submit inquiry right now. Please try again.");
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
            <div className="h-64 md:h-80 w-full bg-[#E3F2EF] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary tenant image URLs with client fallback */}
              <img
                src={property.imageUrl || "/properties/placeholder.svg"}
                alt={property.title}
                onError={(e) => {
                  const target = e.currentTarget;
                  if (!target.src.endsWith("/properties/placeholder.svg")) {
                    target.src = "/properties/placeholder.svg";
                  }
                }}
                className="w-full h-full object-cover"
              />
            </div>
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

            {formError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            {isOtpVerified ? (
              <form onSubmit={handleInquiry} className="space-y-3 text-xs">
                <div className="rounded-lg bg-[#E3F2EF] border border-[#CFE3DE] px-3 py-2 text-[11px] text-[#0F2F2A] flex items-center justify-between">
                  <span>Verified: <strong>{buyerPhone}</strong></span>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/me", { method: "DELETE", credentials: "include" }).catch(() => {});
                      setIsOtpVerified(false);
                      setAuthStep("details");
                      setBuyerPhone("");
                    }}
                    className="underline font-semibold cursor-pointer"
                  >
                    Switch
                  </button>
                </div>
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
            ) : authStep === "otp" ? (
              <form onSubmit={handleVerifyOtp} className="space-y-3 text-xs">
                <div>
                  <Label className="text-xs font-semibold">Enter SMS Verification Code</Label>
                  <Input
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="6-digit OTP"
                    inputMode="numeric"
                    className="mt-1 h-9 text-xs"
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => setAuthStep("details")}
                    className="h-10 text-xs"
                  >
                    Back
                  </Button>
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold h-10 text-xs"
                  >
                    {submitting ? "Verifying..." : "Verify & Request Visit"}
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSendOtp} className="space-y-3 text-xs">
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
                  {submitting ? "Sending OTP..." : "Verify Phone & Request Visit"}
                </Button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
