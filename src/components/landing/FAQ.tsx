"use client";

import * as React from "react";
import { SITE_CONFIG } from "@/config/site-config";

export function FAQ() {
  return (
    <section className="gh-block" id="faq" aria-label="Frequently asked questions">
      <div className="gh-faq-layout">
        {/* Left Column: Editorial Heading + Direct Concierge Card */}
        <div className="gh-faq-intro">
          <span className="gh-pill-eyebrow">
            <i aria-hidden="true" />
            {SITE_CONFIG.faq.eyebrow}
          </span>
          <h2>{SITE_CONFIG.faq.heading}</h2>
          <p className="gh-faq-sub">{SITE_CONFIG.faq.subheading}</p>

          <div className="gh-concierge-box">
            <span className="gh-eyebrow">Direct advisory desk</span>
            <b>Prefer speaking with an advisor?</b>
            <p>{SITE_CONFIG.faq.deskHours}</p>
            <div className="gh-concierge-acts">
              {SITE_CONFIG.primaryPhone && (
                <a className="gh-btn gh-btn-cta" href={`tel:${SITE_CONFIG.primaryPhone}`}>
                  Call {SITE_CONFIG.primaryPhoneDisplay}
                </a>
              )}
              {SITE_CONFIG.whatsappPhone && (
                <a
                  className="gh-btn gh-btn-ghost"
                  href={`https://wa.me/${SITE_CONFIG.whatsappPhone}?text=${encodeURIComponent(
                    `Hi ${SITE_CONFIG.brandName}! I have a question before booking a site visit.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Editorial Accordion */}
        <div className="gh-faq">
          {SITE_CONFIG.faq.items.map((item) => (
            <details key={item.question} open={item.defaultOpen}>
              <summary>{item.question}</summary>
              <p>
                {item.answer}
                {item.includeReraVerificationLink && SITE_CONFIG.rera.verificationUrl && (
                  <>
                    {" "}
                    <a
                      href={SITE_CONFIG.rera.verificationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "underline" }}
                    >
                      the {SITE_CONFIG.rera.authority} portal
                    </a>
                    .
                  </>
                )}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
