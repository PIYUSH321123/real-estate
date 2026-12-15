"use client";

import * as React from "react";
import Link from "next/link";
import { SITE_CONFIG } from "@/config/site-config";

export function Footer() {
  return (
    <footer className="gh-footer-lux" role="contentinfo">
      <div className="gh-wrap">
        <div className="gh-footer-grid">
          {/* Col 1: Brand & RERA */}
          <div className="gh-footer-brand">
            <Link href="#top" className="gh-footer-logo">
              <span className="gh-logo-mark" aria-hidden="true">
                <svg
                  viewBox="0 0 36 36"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-8"
                >
                  <path d="M18 4L25 8.5V31H11V8.5L18 4Z" />
                  <path d="M11 13L5 16.5V31H11" />
                  <path d="M25 13L31 16.5V31H25" />
                  <path d="M18 4V31" />
                </svg>
              </span>
              <span>
                <b>{SITE_CONFIG.brandName}</b>
                <small>{SITE_CONFIG.city || "REALTY"}</small>
              </span>
            </Link>

            <p className="gh-footer-desc">
              {SITE_CONFIG.tagline}. Verified residences across {SITE_CONFIG.city} with
              direct developer pricing and {SITE_CONFIG.brokerageClaim.badgeText.toLowerCase()}.
            </p>

            {SITE_CONFIG.rera.number && (
              <div className="gh-footer-rera">
                <span className="gh-eyebrow" style={{ color: "#E5D4B7" }}>
                  {SITE_CONFIG.rera.authority} Registered Agent
                </span>
                <b>{SITE_CONFIG.rera.number}</b>
                {SITE_CONFIG.rera.verificationUrl && (
                  <a
                    href={SITE_CONFIG.rera.verificationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Verify on {SITE_CONFIG.rera.authority} Portal →
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Col 2: Navigation */}
          <div className="gh-footer-col">
            <h4>Navigation</h4>
            <ul>
              {SITE_CONFIG.footer.navigationLinks.map((nav) => (
                <li key={nav.href}>
                  <a href={nav.href}>{nav.label}</a>
                </li>
              ))}
              <li>
                <Link href={`/login`}>Agent CRM Portal →</Link>
              </li>
              <li>
                <Link href={`/home/privacy`}>Privacy Policy</Link>
              </li>
              <li>
                <Link href={`/home/terms`}>Terms of Service</Link>
              </li>
            </ul>
          </div>

          {/* Col 3: City Areas */}
          <div className="gh-footer-col">
            <h4>{SITE_CONFIG.city} Areas</h4>
            <ul>
              {SITE_CONFIG.areas.map((a) => (
                <li key={a.name}>
                  <a href="#areas">{a.name}</a>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 4: Advisory Desk */}
          <div className="gh-footer-col">
            <h4>Advisory Desk</h4>
            <ul className="gh-footer-contact">
              {(SITE_CONFIG.officeAddress.line1 || SITE_CONFIG.officeAddress.city) && (
                <li>
                  <span>
                    {[
                      SITE_CONFIG.officeAddress.line1,
                      SITE_CONFIG.officeAddress.line2,
                      SITE_CONFIG.officeAddress.city,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    {SITE_CONFIG.officeAddress.pincode
                      ? ` - ${SITE_CONFIG.officeAddress.pincode}`
                      : ""}
                  </span>
                </li>
              )}
              {SITE_CONFIG.primaryPhone && (
                <li>
                  <a href={`tel:${SITE_CONFIG.primaryPhone}`}>
                    {SITE_CONFIG.primaryPhoneDisplay}
                  </a>
                </li>
              )}
              {SITE_CONFIG.email && (
                <li>
                  <a href={`mailto:${SITE_CONFIG.email}`}>{SITE_CONFIG.email}</a>
                </li>
              )}
              {SITE_CONFIG.whatsappPhone && (
                <li>
                  <a
                    href={`https://wa.me/${SITE_CONFIG.whatsappPhone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "#E5D4B7" }}
                  >
                    WhatsApp Concierge →
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Bottom Disclaimer & Copyright */}
        <div className="gh-footer-bottom">
          <p className="gh-footer-disclaimer">{SITE_CONFIG.rera.disclaimer}</p>
          <div className="gh-footer-copy">
            <span>
              © {new Date().getFullYear()} {SITE_CONFIG.legalEntityName}. All rights reserved.
            </span>
            <span>{SITE_CONFIG.brokerageClaim.fullText}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
