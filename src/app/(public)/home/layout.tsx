import React from "react";
import { SITE_CONFIG } from "@/config/site-config";
import "@/components/landing/landing.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: `${SITE_CONFIG.brandName} | ${SITE_CONFIG.city} Homes You Can Walk Through This Weekend`,
  description:
    `Verified 2, 3 and 4 BHK homes across ${SITE_CONFIG.city} with direct developer pricing and RERA-registered project details.`,
  openGraph: {
    title: `${SITE_CONFIG.brandName} — ${SITE_CONFIG.rera.authority} Verified ${SITE_CONFIG.city} Homes`,
    description:
      `Direct developer pricing, registered ${SITE_CONFIG.rera.authority} projects, and guided weekend site visits across ${SITE_CONFIG.city}.`,
    type: "website",
    locale: "en_IN",
    siteName: SITE_CONFIG.brandName,
  },
};

export default function PublicLandingLayout({ children }: { children: React.ReactNode }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    name: SITE_CONFIG.brandName,
    legalName: SITE_CONFIG.legalEntityName,
    telephone: SITE_CONFIG.primaryPhone,
    email: SITE_CONFIG.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: `${SITE_CONFIG.officeAddress.line1}, ${SITE_CONFIG.officeAddress.line2}`,
      addressLocality: SITE_CONFIG.officeAddress.locality,
      addressRegion: SITE_CONFIG.officeAddress.state,
      postalCode: SITE_CONFIG.officeAddress.pincode,
      addressCountry: "IN",
    },
    areaServed: [...SITE_CONFIG.areas.map((a) => a.name), SITE_CONFIG.city],
    priceRange: "₹48 Lakhs - ₹3.2 Crores",
  };

  return (
    <div className="gh-landing">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {children}
    </div>
  );
}
