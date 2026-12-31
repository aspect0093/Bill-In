// Reusable placeholder logic for business-type auth policies.
// Add new business types here when they are introduced.
const SIGNUP_LOCKED_SALES_MODES = new Set(["retail"]);

export function isSignupLocked(salesMode?: string): boolean {
  return SIGNUP_LOCKED_SALES_MODES.has(String(salesMode || "retail").toLowerCase());
}

export function isSignupAllowed(theme: { salesMode?: string; signupEnabled?: boolean } | null | undefined): boolean {
  if (!theme) return false;
  if (isSignupLocked(theme.salesMode)) return false;
  return !!theme.signupEnabled;
}
