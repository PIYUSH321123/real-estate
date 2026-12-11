import { Property } from "@/types/real-estate";

export async function getPublicProperties(companySlug?: string): Promise<Property[]> {
  try {
    if (typeof window !== "undefined") {
      const urlSlug =
        companySlug ||
        new URLSearchParams(window.location.search).get("companySlug") ||
        "";
      const endpoint = urlSlug
        ? `/api/public/properties?companySlug=${encodeURIComponent(urlSlug)}`
        : "/api/public/properties";
      const res = await fetch(endpoint, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.properties && Array.isArray(data.properties)) {
          return data.properties;
        }
      }
    }
  } catch (err) {
    console.warn("Failed to load public properties:", err);
  }

  return [];
}
