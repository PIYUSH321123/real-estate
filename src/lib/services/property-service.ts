import { Property } from "@/types/real-estate";

export async function getPublicProperties(): Promise<Property[]> {
  try {
    if (typeof window !== "undefined") {
      const res = await fetch("/api/properties", { cache: "no-store" });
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
