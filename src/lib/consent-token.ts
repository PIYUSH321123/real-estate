import * as jose from "jose";
import { getJwtSecretBytes } from "@/lib/auth/jwt-secret";

export interface ConsentTokenPayload {
  companyId: string;
  leadId: string;
  phoneE164: string;
  formId: string;
}

const CONSENT_TOKEN_ISSUER = "realestate-crm-consent";

export async function signConsentRequestToken(
  payload: ConsentTokenPayload,
  expiresInHours = 72
): Promise<string> {
  const secret = getJwtSecretBytes();
  return new jose.SignJWT({
    companyId: payload.companyId,
    leadId: payload.leadId,
    phoneE164: payload.phoneE164,
    formId: payload.formId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(CONSENT_TOKEN_ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${expiresInHours}h`)
    .sign(secret);
}

export async function verifyConsentRequestToken(
  token: string
): Promise<ConsentTokenPayload | null> {
  if (!token || token.length < 16) return null;
  try {
    const secret = getJwtSecretBytes();
    const { payload } = await jose.jwtVerify(token, secret, {
      issuer: CONSENT_TOKEN_ISSUER,
    });
    const companyId = typeof payload.companyId === "string" ? payload.companyId : "";
    const leadId = typeof payload.leadId === "string" ? payload.leadId : "";
    const phoneE164 = typeof payload.phoneE164 === "string" ? payload.phoneE164 : "";
    const formId = typeof payload.formId === "string" ? payload.formId : "lead-consent-v3";
    if (!companyId || !leadId || !phoneE164) return null;
    return { companyId, leadId, phoneE164, formId };
  } catch {
    return null;
  }
}
