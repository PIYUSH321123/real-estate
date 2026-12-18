"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, ShieldCheck, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function PublicConsentCapturePage() {
  const params = useParams();
  const token = (Array.isArray(params.token) ? params.token[0] : params.token) || "";

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [companyName, setCompanyName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [channels, setChannels] = React.useState<Array<"call" | "whatsapp">>(["call", "whatsapp"]);
  const [accepted, setAccepted] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [submittedAt, setSubmittedAt] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!token) {
      setError("Invalid consent link.");
      setLoading(false);
      return;
    }
    fetch(`/api/public/consent?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payload.error || "Link expired or invalid.");
        setCompanyName(payload.companyName || "Real Estate Advisory");
        setFirstName(payload.firstName || "Customer");
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Unable to verify consent link.");
      })
      .finally(() => setLoading(false));
  }, [token]);

  const toggleChannel = (ch: "call" | "whatsapp") => {
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accepted || channels.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/public/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, channels, accepted: true }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || "Failed to record consent.");
      setSubmittedAt(payload.capturedAt || new Date().toISOString());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F5] flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 bg-white border border-[#E3E7E4] rounded-2xl shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-[#0F766E]">
          <ShieldCheck className="size-5" />
          <h1 className="font-bold text-base text-[#14211C]">Communication Consent Confirmation</h1>
        </div>

        {loading ? (
          <p className="text-xs text-[#5B6B65]">Validating consent link...</p>
        ) : submittedAt ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs text-emerald-900">
            <div className="flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="size-4 text-emerald-700" />
              Consent recorded successfully
            </div>
            <p>
              Recorded on {new Date(submittedAt).toLocaleString("en-IN")}. You may opt out at any
              time by replying STOP.
            </p>
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-900">
            <AlertTriangle className="size-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs text-[#14211C]">
            <p className="text-[#5B6B65] leading-relaxed">
              Hello {firstName}, <b>{companyName}</b> requests your explicit permission under the
              DPDP Act &amp; TRAI guidelines to contact you regarding your property inquiry.
            </p>

            <div className="space-y-2">
              <div className="font-semibold">Select allowed channels:</div>
              <label className="flex items-center gap-2 p-2.5 rounded-lg border bg-[#F8F9F8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={channels.includes("call")}
                  onChange={() => toggleChannel("call")}
                />
                <span>Phone Calls (09:00 – 21:00 IST service inquiries)</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 rounded-lg border bg-[#F8F9F8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={channels.includes("whatsapp")}
                  onChange={() => toggleChannel("whatsapp")}
                />
                <span>WhatsApp Updates &amp; Brochures</span>
              </label>
            </div>

            <label className="flex items-start gap-2 text-[#5B6B65] cursor-pointer">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I give affirmative consent for the selected channels. I understand I can revoke this
                consent anytime by replying STOP.
              </span>
            </label>

            <Button
              type="submit"
              disabled={!accepted || channels.length === 0 || submitting}
              className="w-full bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold text-xs rounded-xl"
            >
              {submitting ? "Recording Consent..." : "Confirm Consent"}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
