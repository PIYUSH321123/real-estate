import Link from "next/link";
import { SITE_CONFIG } from "@/config/site-config";

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#F6F7F5] text-[#14211C] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-[#E3E7E4] bg-white p-8 text-center shadow-xs space-y-4">
        <p className="text-xs font-bold uppercase tracking-widest text-[#0F766E]">404 · Page Not Found</p>
        <h1 className="text-2xl font-bold tracking-tight">We couldn&apos;t find that page</h1>
        <p className="text-sm text-[#5B6B65]">
          The page or listing you requested on {SITE_CONFIG.brandName} does not exist or has moved.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d655e] transition-colors"
          >
            Go Home
          </Link>
          <Link
            href="/home"
            className="inline-flex items-center justify-center rounded-xl border border-[#CCD4CE] bg-white px-4 py-2 text-xs font-semibold text-[#14211C] hover:bg-[#F6F7F5] transition-colors"
          >
            Browse Properties
          </Link>
        </div>
      </div>
    </main>
  );
}
