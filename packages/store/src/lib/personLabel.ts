/** Prefer onboarding display name; fall back to email for pending / incomplete profiles. */
export function personLabel(params: {
  displayName?: string | null;
  email?: string | null;
  fallback?: string;
}): string {
  const name = params.displayName?.trim();
  if (name) return name;
  const email = params.email?.trim();
  if (email) return email;
  return params.fallback ?? "Staff";
}
