import type { Metadata } from "next";
import Link from "next/link";
import { SITE_CONFIG } from "@/config/site-config";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `Terms of Service for ${SITE_CONFIG.brandName}.`,
};

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-[#F6F7F5] text-[#14211C] py-14 px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E3E7E4] p-8 md:p-10 shadow-xs space-y-6">
        <div className="space-y-2 border-b border-[#EEF1EF] pb-4">
          <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
            Placeholder Legal Text — Replace Before Production Launch
          </span>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Terms of Service</h1>
          <p className="text-xs text-[#5B6B65]">
            Effective Entity: {SITE_CONFIG.legalEntityName}
          </p>
        </div>

        <section className="space-y-3 text-sm text-[#334155] leading-relaxed">
          <p>
            By accessing property listings, scheduling site visits, or submitting enquiries on{" "}
            <strong>{SITE_CONFIG.brandName}</strong>, you agree to provide accurate contact details
            and permit authorized property advisors to contact you regarding requested listings.
          </p>
          <p>
            All floor plans, carpet areas, possession timelines, and pricing indications displayed on
            this platform are subject to official developer agreements and RERA disclosures.
          </p>
          <p>
            <strong>Note to site owner:</strong> Replace this placeholder page in{" "}
            <code>src/app/(public)/home/terms/page.tsx</code> with your counsel-approved Terms of
            Service before public launch.
          </p>
        </section>

        <div className="pt-4 border-t border-[#EEF1EF] flex items-center justify-between text-xs">
          <Link href="/home" className="font-semibold text-[#0F766E] hover:underline">
            ← Back to Home
          </Link>
          <Link href="/home/privacy" className="font-semibold text-[#0F766E] hover:underline">
            Privacy Policy →
          </Link>
        </div>
      </div>
    </main>
  );
}
