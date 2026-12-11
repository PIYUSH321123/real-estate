"use client";

import * as React from "react";
import { Property } from "@/types/real-estate";
import { SITE_CONFIG } from "@/config/site-config";

interface HeroProps {
  featuredProperty?: Property | null;
  propertyCount?: number;
  onOpenVisitModal?: () => void;
}

export function Hero({ propertyCount = 6, onOpenVisitModal }: HeroProps) {
  return (
    <section className="gh-hero" aria-label="Hero section">
      {/* Full-bleed local architectural hero photo */}
      <div className="gh-hero-bg" aria-hidden="true">
        <img
          src="/properties/hero-luxury-residence.jpg?v=2"
          alt={`Luxury modern ${SITE_CONFIG.city} residence at golden hour`}
          loading="eager"
          decoding="async"
          className="w-full h-full object-cover object-center block"
        />
      </div>

      {/* Soft left-to-right editorial atmospheric veil for crisp dark serif contrast */}
      <div className="gh-hero-veil" aria-hidden="true" />

      <div className="gh-wrap" style={{ position: "relative", zIndex: 2, width: "100%" }}>
        <div className="gh-hero-content">
          <span className="gh-rera-pill">
            <i aria-hidden="true" />
            {SITE_CONFIG.rera.number
              ? `${SITE_CONFIG.rera.authority} Reg. ${SITE_CONFIG.rera.number} · `
              : ""}
            {SITE_CONFIG.brokerageClaim.badgeText}
          </span>

          <h1>{SITE_CONFIG.city} homes you can walk through this weekend.</h1>

          <p className="gh-lede">
            Handpicked 2, 3 and 4 BHK homes in{" "}
            {SITE_CONFIG.areas.slice(0, 4).map((a) => a.name).join(", ")}. Developer pricing,
            registered projects
            {SITE_CONFIG.perks.freeCabVisits
              ? " and a complimentary cab to every site visit."
              : " and guided weekend site visits."}
          </p>

          <div className="gh-hero-cta">
            <button
              type="button"
              className="gh-btn gh-btn-cta"
              onClick={onOpenVisitModal}
            >
              <span>Book a free site visit</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-4"
                aria-hidden="true"
              >
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </button>

            <a className="gh-hero-play" href="#homes">
              <span className="gh-hero-play-circle" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="size-3.5 ml-0.5"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
              <span>Browse {propertyCount} homes</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
