import db from "@/lib/db";
import { CompanyConfig, DEFAULT_COMPANY } from "./companies";

/**
 * Server-only helper to fetch company configurations strictly from PostgreSQL.
 */
export async function getCompanyBySlug(slug: string): Promise<CompanyConfig | null> {
  const normalizedSlug = slug.toLowerCase().trim();
  if (!normalizedSlug) return null;

  try {
    const dbCompany = await db.company.findUnique({
      where: { slug: normalizedSlug },
    });

    if (dbCompany) {
      return {
        id: dbCompany.id,
        primaryColor: DEFAULT_COMPANY.primaryColor,
        slug: dbCompany.slug,
        name: dbCompany.name,
        logoText: dbCompany.name,
        tagline: DEFAULT_COMPANY.tagline,
        description: "",
        phone: dbCompany.phone || "",
        email: dbCompany.email || "",
        address: "",
        colors: DEFAULT_COMPANY.colors,
      };
    }
  } catch (error) {
    console.error("Error in getCompanyBySlug database lookup:", error);
  }

  return null;
}
