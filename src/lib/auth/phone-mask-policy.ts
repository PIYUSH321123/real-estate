import db from "@/lib/db";
import { hasPermission } from "@/lib/auth/rbac";

/**
 * Reads the persisted per-company Telecaller phone masking flag.
 * Defaults fail-closed to `true` (masked) if no CompanyAccessConfig row exists.
 */
export async function isTelecallerPhoneMaskingEnabled(companyId: string): Promise<boolean> {
  const cfg = await db.companyAccessConfig.findUnique({
    where: { companyId },
    select: { maskTelecallerPhones: true },
  });
  return cfg ? cfg.maskTelecallerPhones : true;
}

/**
 * Determines whether the caller may receive unmasked phone numbers from Lead APIs.
 * - Roles with `phone:view_full` (ADMIN, SALES_MANAGER, SALES_AGENT) always view full phones.
 * - TELECALLER respects the persisted `CompanyAccessConfig.maskTelecallerPhones` toggle.
 * - All other restricted roles receive masked phone numbers.
 */
export async function canViewFullPhoneForCompany(
  companyId: string,
  role: string
): Promise<boolean> {
  if (hasPermission(role, "phone:view_full")) {
    return true;
  }
  if (role === "TELECALLER") {
    const maskEnabled = await isTelecallerPhoneMaskingEnabled(companyId);
    return !maskEnabled;
  }
  return false;
}
