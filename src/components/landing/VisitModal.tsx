"use client";

import * as React from "react";
import { Property } from "@/types/real-estate";
import { submitWebsiteLead } from "@/lib/services/lead-service";
import {
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";

interface VisitModalProps {
  open: boolean;
  onClose: () => void;
  properties: Property[];
  selectedPropertyId?: string;
  onSelectPropertyId?: (id: string) => void;
}

export function VisitModal({
  open,
  onClose,
  properties,
  selectedPropertyId,
  onSelectPropertyId,
}: VisitModalProps) {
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

  // Check existing buyer authentication on load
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
  }, [open]);

  React.useEffect(() => {
    if (selectedPropertyId) {
      setProject(selectedPropertyId);
    } else if (properties.length > 0 && !project) {
      setProject(properties[0].id);
    }
  }, [selectedPropertyId, properties, project]);

  // Reset messages when opened
  React.useEffect(() => {
    if (open) {
      setErrorMsg("");
      setOkMsg("");
    }
  }, [open]);

  // Close on Escape key
  React.useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const validatePhone = (val: string): string | null => {
    const p = val.replace(/\D/g, "");
    const cleanPhone = p.length === 12 && p.startsWith("91") ? p.slice(2) : p;
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return null;
    }
    return cleanPhone;
  };

  // Step 1: Send OTP simulation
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
    setEnteredOtp("1234"); // Auto-filled for instant verification convenience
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

  // Switch/Reset user
  const handleSwitchUser = () => {
    try {
      localStorage.removeItem("gharsetu_buyer_user");
    } catch {}
    setIsAuthenticated(false);
    setAuthStep("details");
    setName("");
    setPhone("");
    setOkMsg("");
    setErrorMsg("");
  };

  // Step 2: Submit Authenticated Site Visit
  const handleVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) {
      setErrorMsg("Please agree to receive schedule updates.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");
    setOkMsg("");

    const chosenProp = properties.find((p) => p.id === project || p.slug === project);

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
      });

      if (res.success) {
        const msg = `Booking Confirmed! Free private AC cab scheduled for ${
          chosenProp?.title || "the property"
        } on ${day}. An agent will WhatsApp your driver details.`;
        setOkMsg(msg);
        toast.success("Site Visit Reserved!", { description: msg });
      } else {
        setErrorMsg(res.message);
      }
    } catch (err) {
      console.error("Site visit booking error:", err);
      setErrorMsg("An unexpected error occurred. Please contact us directly.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visit-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150 bg-white text-[#14211C] border-[#E3E7E4]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header Band */}
        <div className="px-6 py-5 bg-[#0F2F2A] text-white flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-bold text-[#5EEAD4] uppercase tracking-wider flex items-center gap-1">
                <ShieldCheck className="size-3.5" />
                MahaRERA Protected · 0% Buyer Brokerage
              </span>
            </div>
            <h2 id="visit-modal-title" className="text-xl sm:text-2xl font-extrabold text-white">
              {isAuthenticated ? "Schedule Free AC Cab Site Visit" : "Buyer Verification & Authentication"}
            </h2>
            <p className="text-xs text-[#CFE3DE] mt-1">
              {isAuthenticated
                ? "Your identity is verified. Select your desired Pune residence and preferred pickup day."
                : "To reserve private AC cab pickup and access verified developer pricing, please authenticate yourself."}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="size-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6">
          {!isAuthenticated ? (
            /* ================= STEP 1: BUYER AUTHENTICATION ================= */
            <div>
              {authStep === "details" ? (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div className="p-3.5 bg-[#F1F8F6] border border-[#CFE3DE] rounded-xl flex items-start gap-2.5 text-xs text-[#0B4F49]">
                    <Lock className="size-4 shrink-0 text-[#0F766E] mt-0.5" />
                    <div>
                      <div className="font-bold">Step 1 of 2: Authenticate Before Scheduling</div>
                      <div className="text-[11px] text-[#475569] mt-0.5">
                        In accordance with MahaRERA guidelines, all free site visits with private cab dispatch require buyer mobile authentication.
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#14211C] block mb-1">
                      Your Full Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Aditya Sharma"
                      className="w-full h-10 px-3 rounded-lg border border-[#CCD4CE] text-xs text-[#14211C] bg-[#F8FAF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                      required
                      autoFocus
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#14211C] block mb-1">
                      WhatsApp Mobile Number
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs font-semibold text-[#5B6B65]">
                        +91
                      </span>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="98230 45678"
                        className="w-full h-10 pl-11 pr-3 rounded-lg border border-[#CCD4CE] text-xs text-[#14211C] bg-[#F8FAF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E] font-mono"
                        required
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full h-10 bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold text-xs rounded-lg shadow-sm cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                  >
                    <KeyRound className="size-4" />
                    <span>Authenticate &amp; Send Verification Code</span>
                  </button>
                </form>
              ) : (
                /* STEP 1B: OTP VERIFICATION */
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="p-3.5 bg-[#F1F8F6] border border-[#CFE3DE] rounded-xl text-xs text-[#0B4F49]">
                    <div className="font-bold flex items-center gap-1.5">
                      <Phone className="size-3.5 text-[#0F766E]" />
                      <span>Code sent to +91 {phone}</span>
                    </div>
                    <div className="text-[11px] text-[#475569] mt-1">
                      Enter the 4-digit verification code below. (Demo code: <strong className="text-[#0F766E]">1234</strong>)
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#14211C] block mb-1">
                      4-Digit Verification Code
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={enteredOtp}
                      onChange={(e) => setEnteredOtp(e.target.value)}
                      placeholder="1234"
                      className="w-full h-11 text-center tracking-widest font-mono text-base font-bold rounded-lg border border-[#CCD4CE] text-[#14211C] bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                      required
                      autoFocus
                    />
                  </div>

                  {errorMsg && (
                    <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
                      {errorMsg}
                    </div>
                  )}

                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setAuthStep("details")}
                      className="w-1/3 h-10 border border-[#CCD4CE] bg-[#F8FAF9] hover:bg-[#EEF1EF] text-xs font-semibold rounded-lg text-[#14211C] cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="w-2/3 h-10 bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold text-xs rounded-lg shadow-sm cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                    >
                      <UserCheck className="size-4" />
                      <span>Verify &amp; Continue</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* ================= STEP 2: SCHEDULE AUTHENTICATED VISIT ================= */
            <form onSubmit={handleVisitSubmit} className="space-y-4">
              {/* Verified Identity Badge */}
              <div className="p-3 bg-[#EBF7F2] border border-[#A7D7CD] rounded-xl flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded-full bg-[#0F766E] text-white flex items-center justify-center">
                    <CheckCircle2 className="size-3.5" />
                  </div>
                  <div>
                    <span className="font-bold text-[#0F766E]">{name}</span>
                    <span className="text-[#5B6B65] ml-1.5">(+91 {phone}) · Authenticated Buyer</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchUser}
                  className="text-[11px] text-[#0F766E] hover:underline cursor-pointer font-semibold"
                >
                  Change
                </button>
              </div>

              {/* Home Selection */}
              <div>
                <label className="text-xs font-semibold text-[#14211C] block mb-1">
                  Select Project / Development
                </label>
                <select
                  value={project}
                  onChange={(e) => {
                    setProject(e.target.value);
                    if (onSelectPropertyId) onSelectPropertyId(e.target.value);
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-[#CCD4CE] text-xs text-[#14211C] bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} · {p.locality} ({p.priceDisplay || "₹1.45 Cr"})
                    </option>
                  ))}
                </select>
              </div>

              {/* Day & Time Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#14211C] block mb-1">
                    Preferred Visit Day
                  </label>
                  <select
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CCD4CE] text-xs text-[#14211C] bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  >
                    <option value="This Saturday (11:30 AM)">This Saturday (11:30 AM)</option>
                    <option value="This Sunday (04:00 PM)">This Sunday (04:00 PM)</option>
                    <option value="Next Saturday">Next Saturday</option>
                    <option value="Weekday Afternoon">Weekday Afternoon</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#14211C] block mb-1">
                    AC Cab Doorstep Pickup
                  </label>
                  <input
                    type="text"
                    value={cabPickupLocality}
                    onChange={(e) => setCabPickupLocality(e.target.value)}
                    placeholder="e.g. Aundh, Pune"
                    className="w-full h-10 px-3 rounded-lg border border-[#CCD4CE] text-xs text-[#14211C] bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  />
                </div>
              </div>

              {/* Consent checkbox */}
              <label className="flex items-start gap-2.5 text-xs text-[#475569] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 rounded border-[#CCD4CE] text-[#0F766E] focus:ring-[#0F766E]"
                />
                <span>
                  I agree to receive driver AC cab details, floor plans, and verified MahaRERA price sheets on WhatsApp.
                </span>
              </label>

              {errorMsg && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
                  {errorMsg}
                </div>
              )}

              {okMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg font-medium leading-relaxed">
                  ✓ {okMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-10 bg-[#0F766E] hover:bg-[#0D655E] text-white font-bold text-xs rounded-lg shadow-sm cursor-pointer transition-colors flex items-center justify-center gap-2 mt-2"
              >
                <Sparkles className="size-4" />
                <span>{isSubmitting ? "Reserving Cab & Visit..." : "Confirm Free AC Cab Site Visit"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
