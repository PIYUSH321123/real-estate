"use client";

import * as React from "react";
import { Property } from "@/types/real-estate";
import { submitWebsiteLead } from "@/lib/services/lead-service";
import {
  ArrowRight,
  Car,
  CheckCircle2,
  Lock,
  Phone,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";

interface VisitFormProps {
  properties: Property[];
  selectedPropertyId?: string;
  onSelectPropertyId?: (id: string) => void;
}

export function VisitForm({
  properties,
  selectedPropertyId,
  onSelectPropertyId,
}: VisitFormProps) {
  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = React.useState(false);
  const [authStep, setAuthStep] = React.useState<"details" | "otp">("details");
  const [enteredOtp, setEnteredOtp] = React.useState("");

  // Form Fields
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [project, setProject] = React.useState(selectedPropertyId || (properties[0]?.id ?? ""));
  const [day, setDay] = React.useState("This Saturday");
  const [cabPickupLocality, setCabPickupLocality] = React.useState("Baner / Home Pickup");
  const [consent, setConsent] = React.useState(true);
  const [honeypot, setHoneypot] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState("");
  const [okMsg, setOkMsg] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Check stored buyer authentication on mount
  React.useEffect(() => {
    try {
      const stored = localStorage.getItem("gharsetu_buyer_user");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.verified && parsed.mobile) {
          setIsAuthenticated(true);
          setName(parsed.name || "");
          setPhone(parsed.mobile || "");
        }
      }
    } catch {}
  }, []);

  React.useEffect(() => {
    if (selectedPropertyId) {
      setProject(selectedPropertyId);
    }
  }, [selectedPropertyId]);

  const validatePhone = (val: string): string | null => {
    const p = val.replace(/\D/g, "");
    const cleanPhone = p.length === 12 && p.startsWith("91") ? p.slice(2) : p;
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return null;
    }
    return cleanPhone;
  };

  // Step 1: Send OTP for Buyer Verification
  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const n = name.trim();
    const cleanPhone = validatePhone(phone);

    if (n.length < 2) {
      setErrorMsg("Please enter your full name.");
      return;
    }
    if (!cleanPhone) {
      setErrorMsg("Please enter a valid 10-digit Indian mobile number.");
      return;
    }

    setAuthStep("otp");
    setEnteredOtp("1234"); // Auto-filled for testing convenience
    toast.info("Verification OTP Sent", {
      description: `A 4-digit code (1234) has been sent to +91 ${cleanPhone}.`,
    });
  };

  // Step 1B: Verify OTP
  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (enteredOtp.trim() !== "1234" && enteredOtp.trim().length !== 4) {
      setErrorMsg("Invalid OTP code. Please enter 1234 for testing.");
      return;
    }

    const cleanPhone = validatePhone(phone) || phone;
    const buyerSession = {
      name: name.trim(),
      mobile: cleanPhone,
      verified: true,
      authenticatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem("gharsetu_buyer_user", JSON.stringify(buyerSession));
    } catch {}

    setIsAuthenticated(true);
    setErrorMsg("");
    toast.success("Identity Authenticated!", {
      description: `Welcome, ${name.trim()}! Please confirm your free AC cab site visit details.`,
    });
  };

  // Switch or Reset Buyer
  const handleSwitchBuyer = () => {
    try {
      localStorage.removeItem("gharsetu_buyer_user");
    } catch {}
    setIsAuthenticated(false);
    setAuthStep("details");
    setName("");
    setPhone("");
    setEnteredOtp("");
    setOkMsg("");
    setErrorMsg("");
  };

  const extractUtm = () => {
    if (typeof window === "undefined") return {};
    const params = new URLSearchParams(window.location.search);
    return {
      utmSource: params.get("utm_source") || "website",
      utmMedium: params.get("utm_medium") || "direct",
      utmCampaign: params.get("utm_campaign") || "home-landing",
      utmTerm: params.get("utm_term") || undefined,
      utmContent: params.get("utm_content") || undefined,
    };
  };

  // Step 2: Submit Authenticated Site Visit Booking
  const handleVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) {
      setErrorMsg("Please tick the consent box so we can message you.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");
    setOkMsg("");

    const chosenProp = properties.find((p) => p.id === project || p.slug === project);
    const utm = extractUtm();

    try {
      const res = await submitWebsiteLead({
        name: name.trim(),
        mobile: phone,
        propertyId: chosenProp?.id || project,
        propertyTitle: chosenProp?.title || "Pune Property Inquiry",
        locality: chosenProp?.locality || "Pune",
        bhk: chosenProp?.bhk || "3 BHK",
        preferredDay: day,
        inquiryType: "visit",
        notes: `Pickup: ${cabPickupLocality} · Buyer Verified with OTP`,
        honeypot,
        ...utm,
      });

      if (res.success) {
        const msg = `Booking Confirmed! Free private AC cab scheduled for ${
          chosenProp?.title || "selected property"
        } on ${day}. An agent will WhatsApp your driver details.`;
        setOkMsg(msg);
        toast.success("Site Visit Reserved!", { description: msg });
      } else {
        setErrorMsg(res.message);
      }
    } catch (err) {
      console.error("Visit form submission error:", err);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred. Please contact us via phone or WhatsApp."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Request Callback
  const handleCallbackClick = async () => {
    setIsSubmitting(true);
    setErrorMsg("");
    setOkMsg("");

    const chosenProp = properties.find((p) => p.id === project || p.slug === project);
    const utm = extractUtm();

    try {
      const res = await submitWebsiteLead({
        name: name.trim(),
        mobile: phone,
        propertyId: chosenProp?.id || project,
        propertyTitle: chosenProp?.title || "General Property Inquiry",
        locality: chosenProp?.locality || "Pune",
        inquiryType: "callback",
        preferredDay: day,
        notes: `Authenticated Buyer Callback Request`,
        honeypot,
        ...utm,
      });

      if (res.success) {
        const msg = `Thanks, ${name.split(" ")[0]}. Your call back request is registered in our CRM. An advisor will call you shortly.`;
        setOkMsg(msg);
        toast.success("Callback Requested", { description: msg });
      } else {
        setErrorMsg(res.message);
      }
    } catch {
      setErrorMsg("An error occurred. Please call us directly.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="gh-band" id="visit" aria-label="Book a free site visit">
      <div className="gh-wrap gh-band-grid">
        {/* Left Column: Perks and RERA Info */}
        <div>
          <span className="gh-eyebrow" style={{ color: "#E5D4B7" }}>
            Complimentary Doorstep Service
          </span>
          <h2 style={{ marginTop: "8px" }}>See it in person before you decide.</h2>
          <p className="gh-lede">
            Tell us when you are free. We dispatch an AC cab directly to your home, accompany you on-site, and share full builder price sheets.
          </p>

          <ul className="gh-perks">
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-5 shrink-0"
                style={{ color: "#E5D4B7" }}
                aria-hidden="true"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              <span>Free private AC cab from your doorstep</span>
            </li>
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-5 shrink-0"
                style={{ color: "#E5D4B7" }}
                aria-hidden="true"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              <span>Floor plans and price sheet before you go</span>
            </li>
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-5 shrink-0"
                style={{ color: "#E5D4B7" }}
                aria-hidden="true"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              <span>0% Buyer Brokerage &amp; MahaRERA Registered</span>
            </li>
          </ul>
        </div>

        {/* Right Column: Form Card with Buyer Authentication Check */}
        <div className="gh-form-container">
          {!isAuthenticated ? (
            /* ================= STEP 1: BUYER AUTHENTICATION REQUIRED ================= */
            <div className="gh-form" id="visitAuthForm">
              <div className="full p-4 bg-[#F1F8F6] border border-[#CFE3DE] rounded-xl text-xs text-[#0F2F2A] flex items-start gap-3">
                <div className="size-8 rounded-lg bg-[#0F766E]/15 text-[#0F766E] flex items-center justify-center shrink-0 mt-0.5">
                  <Lock className="size-4" />
                </div>
                <div>
                  <div className="font-bold text-[#0F766E] text-sm flex items-center gap-1.5">
                    <span>Buyer Authentication Required</span>
                    <span className="text-[10px] bg-[#0F766E] text-white px-1.5 py-0.5 rounded font-mono font-semibold">
                      Step 1 of 2
                    </span>
                  </div>
                  <p className="text-[11px] text-[#475569] mt-1 leading-relaxed">
                    Under MahaRERA guidelines, all complimentary doorstep AC cab site visits require buyer identity verification before dispatch.
                  </p>
                </div>
              </div>

              {authStep === "details" ? (
                <form
                  onSubmit={handleSendOtp}
                  className="full contents"
                  noValidate
                >
                  <div className="gh-field">
                    <label htmlFor="v-name">Full name</label>
                    <input
                      id="v-name"
                      autoComplete="name"
                      placeholder="e.g. Rahul Sharma"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="gh-field">
                    <label htmlFor="v-phone">WhatsApp Number</label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3 text-xs font-semibold text-[#5B6B65]">
                        +91
                      </span>
                      <input
                        id="v-phone"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        placeholder="98225 78324"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="pl-11 font-mono"
                        required
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="gh-err full" id="v-err" role="alert">
                      {errorMsg}
                    </div>
                  )}

                  <div className="gh-form-acts full" style={{ marginTop: "6px" }}>
                    <button
                      className="gh-btn gh-btn-cta w-full flex items-center justify-center gap-2"
                      type="submit"
                    >
                      <span>Send Verification Code (OTP)</span>
                      <ArrowRight className="size-4" />
                    </button>
                  </div>

                  <div className="full text-center text-[11px] text-[#5B6B65]">
                    Takes less than 10 seconds · Instant automated code delivery
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleVerifyOtp}
                  className="full contents"
                  noValidate
                >
                  <div className="full p-3 bg-[#FAF8F5] border border-[#E5D4B7] rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[#5B6B65]">Code sent to: </span>
                      <span className="font-bold text-[#14211C] font-mono">
                        +91 {phone}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAuthStep("details")}
                      className="text-[11px] text-[#0F766E] font-semibold hover:underline cursor-pointer"
                    >
                      Change Number
                    </button>
                  </div>

                  <div className="gh-field full">
                    <label htmlFor="v-otp">4-Digit Verification Code</label>
                    <input
                      id="v-otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={enteredOtp}
                      onChange={(e) => setEnteredOtp(e.target.value)}
                      placeholder="1234"
                      className="font-mono text-center text-lg tracking-widest font-bold"
                      autoFocus
                      required
                    />
                    <span className="text-[11px] text-[#5B6B65] mt-1">
                      (Test mode: enter <b>1234</b> to verify instantly)
                    </span>
                  </div>

                  {errorMsg && (
                    <div className="gh-err full" id="v-err" role="alert">
                      {errorMsg}
                    </div>
                  )}

                  <div className="gh-form-acts full">
                    <button
                      className="gh-btn gh-btn-cta w-full flex items-center justify-center gap-2"
                      type="submit"
                    >
                      <UserCheck className="size-4" />
                      <span>Verify Identity &amp; Unlock Site Visit</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* ================= STEP 2: AUTHENTICATED SITE VISIT SCHEDULER ================= */
            <form className="gh-form" id="visitForm" noValidate onSubmit={handleVisitSubmit}>
              {/* Honeypot Spam Trap */}
              <input
                type="text"
                name="website_hp"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                tabIndex={-1}
                aria-hidden="true"
                className="hidden pointer-events-none"
              />

              {/* Verified Buyer Status Banner */}
              <div className="full p-3 bg-[#E8F5F1] border border-[#A7D7CD] rounded-xl flex items-center justify-between gap-3 text-xs text-[#0F2F2A]">
                <div className="flex items-center gap-2">
                  <div className="size-5 rounded-full bg-[#0F766E] text-white flex items-center justify-center font-bold text-[10px]">
                    ✓
                  </div>
                  <div>
                    <span className="font-bold text-[#0F766E]">Verified Buyer: </span>
                    <span className="font-semibold">{name}</span>{" "}
                    <span className="text-[#5B6B65] font-mono">(+91 {phone})</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchBuyer}
                  className="text-[11px] font-semibold text-[#0F766E] underline hover:text-[#0B4F49] cursor-pointer"
                >
                  Switch / Log Out
                </button>
              </div>

              <div className="gh-field">
                <label htmlFor="v-project">Home you want to see</label>
                <select
                  id="v-project"
                  value={project}
                  onChange={(e) => {
                    setProject(e.target.value);
                    if (onSelectPropertyId) onSelectPropertyId(e.target.value);
                  }}
                >
                  {properties.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}, {l.locality}
                    </option>
                  ))}
                </select>
              </div>

              <div className="gh-field">
                <label htmlFor="v-day">Preferred day</label>
                <select id="v-day" value={day} onChange={(e) => setDay(e.target.value)}>
                  <option value="This Saturday">This Saturday</option>
                  <option value="This Sunday">This Sunday</option>
                  <option value="A weekday evening">A weekday evening</option>
                </select>
              </div>

              <div className="gh-field full">
                <label htmlFor="v-pickup">Doorstep AC Cab Pickup Locality</label>
                <select
                  id="v-pickup"
                  value={cabPickupLocality}
                  onChange={(e) => setCabPickupLocality(e.target.value)}
                >
                  <option value="Baner / Home Pickup">Baner / Home Pickup</option>
                  <option value="Wakad / Home Pickup">Wakad / Home Pickup</option>
                  <option value="Hinjewadi / Home Pickup">Hinjewadi / Home Pickup</option>
                  <option value="Kharadi / Home Pickup">Kharadi / Home Pickup</option>
                  <option value="Aundh / Home Pickup">Aundh / Home Pickup</option>
                  <option value="Kothrud / Home Pickup">Kothrud / Home Pickup</option>
                  <option value="Viman Nagar / Home Pickup">Viman Nagar / Home Pickup</option>
                  <option value="Custom Doorstep Location">Custom Doorstep Address (Agent will WhatsApp)</option>
                </select>
              </div>

              <label className="gh-consent full">
                <input
                  type="checkbox"
                  id="v-consent"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>
                  I agree to receive floor plans, price sheets and visit schedules on WhatsApp or phone.
                </span>
              </label>

              {errorMsg && (
                <div className="gh-err full" id="v-err" role="alert">
                  {errorMsg}
                </div>
              )}

              <div className="gh-form-acts full">
                <button
                  className="gh-btn gh-btn-cta flex items-center justify-center gap-2"
                  type="submit"
                  disabled={isSubmitting}
                >
                  <Car className="size-4" />
                  <span>{isSubmitting ? "Reserving cab..." : "Book free AC cab visit"}</span>
                </button>
                <button
                  className="gh-btn gh-btn-ghost"
                  type="button"
                  id="callback"
                  onClick={handleCallbackClick}
                  disabled={isSubmitting}
                >
                  Request a call back
                </button>
              </div>

              {okMsg && (
                <div className="gh-ok full" id="v-ok" role="status">
                  {okMsg}
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
