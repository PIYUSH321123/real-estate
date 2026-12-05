"use client";

import * as React from "react";

export function Reviews() {
  const testimonials = [
    {
      initials: "VR",
      name: "Verified RERA Inventory",
      project: "Direct Developer Stock",
      quote:
        "Browse RERA-registered projects with verified carpet area, possession timelines, and transparent pricing directly from developers.",
    },
    {
      initials: "GV",
      name: "Accompanied Site Visits",
      project: "Scheduled Route Walkthroughs",
      quote:
        "Schedule coordinated site visits with dedicated property advisors, complete with digital location pins and instant cost sheets.",
    },
    {
      initials: "HL",
      name: "Multi-Bank Home Loan Desk",
      project: "EMI & Eligibility Planning",
      quote:
        "Compare interest rates, EMI schedules, and eligibility benchmarks across leading housing finance partners before booking.",
    },
  ];

  return (
    <section className="gh-block" id="reviews" aria-label="Platform highlights">
      <div className="gh-head">
        <div>
          <span className="gh-pill-eyebrow">
            <i aria-hidden="true" />
            Buyer experience
          </span>
          <h2>End-to-end guided buying</h2>
        </div>
        <p>Verified listings, scheduled site visits, and transparent home-buying support from first inquiry to registration.</p>
      </div>

      <div className="gh-reviews">
        {testimonials.map((t) => (
          <article key={t.name} className="gh-review-card">
            <div className="gh-review-top">
              <div className="gh-stars" aria-label="5 out of 5 stars">
                {[0, 1, 2, 3, 4].map((star) => (
                  <svg
                    key={star}
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="size-3.5"
                    aria-hidden="true"
                  >
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                ))}
              </div>
              <span className="gh-review-quote-mark" aria-hidden="true">
                &ldquo;
              </span>
            </div>

            <p className="gh-review-body">&ldquo;{t.quote}&rdquo;</p>

            <div className="gh-review-footer">
              <span className="gh-review-av" aria-hidden="true">
                {t.initials}
              </span>
              <div>
                <b>{t.name}</b>
                <span>{t.project}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
