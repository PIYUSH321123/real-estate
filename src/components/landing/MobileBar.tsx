"use client";

import * as React from "react";
import { SITE_CONFIG } from "@/config/site-config";

export function MobileBar() {
  return (
    <div className="gh-mbar" role="region" aria-label="Quick contact actions">
      <a
        className="gh-btn gh-btn-ghost"
        href={`tel:${SITE_CONFIG.primaryPhone}`}
        aria-label={`Call ${SITE_CONFIG.brandName} at ${SITE_CONFIG.primaryPhoneDisplay}`}
      >
        Call
      </a>
      <a
        className="gh-btn gh-btn-wa"
        href={`https://wa.me/${SITE_CONFIG.whatsappPhone}?text=${encodeURIComponent(`Hi ${SITE_CONFIG.brandName}! I would like to book a site visit.`)}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Message ${SITE_CONFIG.brandName} on WhatsApp`}
      >
        WhatsApp
      </a>
    </div>
  );
}
