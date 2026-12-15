"use client";

import * as React from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error("[Global ErrorBoundary]:", error);
    }
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F6F7F5] text-[#14211C] flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full rounded-2xl border border-[#E3E7E4] bg-white p-8 text-center shadow-xs space-y-4">
          <p className="text-xs font-bold uppercase tracking-widest text-rose-600">
            Application Error
          </p>
          <h1 className="text-2xl font-bold tracking-tight">Something unexpected happened</h1>
          <p className="text-sm text-[#5B6B65]">
            Please retry loading the page or return to the main portal.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center justify-center rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d655e] transition-colors cursor-pointer"
            >
              Retry
            </button>
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-xl border border-[#CCD4CE] bg-white px-4 py-2 text-xs font-semibold text-[#14211C] hover:bg-[#F6F7F5] transition-colors"
            >
              Go Home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
