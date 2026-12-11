/**
 * Single source of truth for session cookie `maxAge` and JWT `exp` durations.
 */
export const ADMIN_SESSION_DURATION_SECONDS = 60 * 60 * 4; // 4 hours
export const ADMIN_SESSION_JWT_EXP = "4h";

export const COMPANY_SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const COMPANY_SESSION_JWT_EXP = "7d";

export const PATIENT_SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const PATIENT_SESSION_JWT_EXP = "30d";
