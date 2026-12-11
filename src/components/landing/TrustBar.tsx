"use client";

import * as React from "react";
import { SITE_CONFIG } from "@/config/site-config";

export function TrustBar() {
  return (
    <div className="gh-trust" role="region" aria-label="Key trust credentials">
      {/* 1. MahaRERA */}
      <div className="gh-trust-item">
        <span className="gh-trust-ic" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5.5"
          >
            <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3Z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        </span>
        <div>
          <b>MahaRERA</b>
          <span>
            {SITE_CONFIG.rera.number ? `Reg. ${SITE_CONFIG.rera.number}` : "Registered Projects"}
          </span>
        </div>
      </div>

      {/* 2. Brokerage */}
      <div className="gh-trust-item">
        <span className="gh-trust-ic" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5.5"
          >
            <path d="M19 5 5 19" />
            <circle cx="7" cy="7" r="2.5" />
            <circle cx="17" cy="17" r="2.5" />
          </svg>
        </span>
        <div>
          <b>{SITE_CONFIG.brokerageClaim.badgeText}</b>
          <span>Direct developer pricing</span>
        </div>
      </div>

      {/* 3. Families Assisted (only shown when verified count > 0) */}
      {SITE_CONFIG.stats.familiesGuided > 0 && (
        <div className="gh-trust-item">
          <span className="gh-trust-ic" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5.5"
            >
              <circle cx="9" cy="8" r="3.5" />
              <path d="M2.5 20c.6-3.5 3.2-5.5 6.5-5.5s5.9 2 6.5 5.5" />
              <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.9.7 3.1 2.4 3.5 5.2" />
            </svg>
          </span>
          <div>
            <b>{SITE_CONFIG.stats.familiesGuided.toLocaleString("en-IN")}+</b>
            <span>{SITE_CONFIG.city} families guided</span>
          </div>
        </div>
      )}

      {/* 4. Free AC Cab Visits (only shown when explicitly enabled) */}
      {SITE_CONFIG.perks.freeCabVisits && (
        <div className="gh-trust-item">
          <span className="gh-trust-ic" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5.5"
            >
              <path d="M3 15v-3l2-5h14l2 5v3" />
              <path d="M3 15h18v3H3z" />
              <circle cx="7.5" cy="18" r="1.5" />
              <circle cx="16.5" cy="18" r="1.5" />
            </svg>
          </span>
          <div>
            <b>Free AC Cab</b>
            <span>Doorstep pickup and drop</span>
          </div>
        </div>
      )}
    </div>
  );
}
