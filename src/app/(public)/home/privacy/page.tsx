import type { Metadata } from "next";
import Link from "next/link";
import { SITE_CONFIG } from "@/config/site-config";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy Policy and buyer consent handling for ${SITE_CONFIG.brandName}.`,
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#F6F7F5] text-[#14211C] py-14 px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E3E7E4] p-8 md:p-10 shadow-xs space-y-6">
        <div className="space-y-2 border-b border-[#EEF1EF] pb-4">
          <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
            Placeholder Legal Text — Replace Before Production Launch
          </span>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Privacy Policy</h1>
          <p className="text-xs text-[#5B6B65]">
            Data Fiduciary: {SITE_CONFIG.legalEntityName}
            {SITE_CONFIG.email ? ` · ${SITE_CONFIG.email}` : ""}
          </p>
        </div>

        <section className="space-y-3 text-sm text-[#334155] leading-relaxed">
          <p>
            <strong>{SITE_CONFIG.brandName}</strong> collects your name, mobile number, and property
            preferences strictly to coordinate site visits, send requested brochures, and comply
            with applicable DPDP and TRAI communication consent rules.
          </p>
          <p>
            You may opt out of promotional phone calls, SMS, or WhatsApp updates at any time by
            contacting our support desk{SITE_CONFIG.email ? ` at ${SITE_CONFIG.email}` : ""}.
          </p>
          <p>
            <strong>Note to site owner:</strong> Replace this placeholder page in{" "}
            <code>src/app/(public)/home/privacy/page.tsx</code> with your counsel-approved Privacy
            Policy before public launch.
          </p>
        </section>

        <div className="pt-4 border-t border-[#EEF1EF] flex items-center justify-between text-xs">
          <Link href="/home" className="font-semibold text-[#0F766E] hover:underline">
            ← Back to Home
          </Link>
          <Link href="/home/terms" className="font-semibold text-[#0F766E] hover:underline">
            Terms of Service →
          </Link>
        </div>
      </div>
    </main>
  );
}
