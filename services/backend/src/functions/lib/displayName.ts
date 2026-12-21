const DISPLAY_NAME_MIN = 1;
const DISPLAY_NAME_MAX = 80;

/** Validate / normalize a profile display name. */
export function parseDisplayName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length < DISPLAY_NAME_MIN || trimmed.length > DISPLAY_NAME_MAX) {
    return null;
  }
  return trimmed;
}

/**
 * iOS Messages–style sender label: first name + last initial.
 * "Sevro Barca" → "Sevro B." · single token stays as-is.
 */
export function shortSenderLabel(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Someone";
  if (parts.length === 1) return parts[0]!;
  const first = parts[0]!;
  const lastInitial = parts[parts.length - 1]![0]?.toUpperCase() ?? "";
  return lastInitial ? `${first} ${lastInitial}.` : first;
}

/** Fallback when the user has not set a display name yet. */
export function senderLabelFromEmail(
  email: string | null | undefined,
): string {
  if (!email) return "Someone";
  const local = email.split("@")[0]?.trim();
  if (!local) return "Someone";
  const token = local.split(/[._-]+/).filter(Boolean)[0] ?? local;
  if (!token) return "Someone";
  return token.charAt(0).toUpperCase() + token.slice(1);
}

function possessive(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return "Host's";
  return trimmed.endsWith("s") || trimmed.endsWith("s.")
    ? `${trimmed}'`
    : `${trimmed}'s`;
}

/**
 * Guest view of someone else's personal workspace.
 * Prefer short profile label ("Adam D.'s workspace") over the long full name.
 */
export function guestPersonalWorkspaceLabel(params: {
  displayName?: string | null;
  email?: string | null;
}): string {
  const fromProfile = params.displayName?.trim();
  if (fromProfile) {
    return `${possessive(shortSenderLabel(fromProfile))} workspace`;
  }
  const fromEmail = senderLabelFromEmail(params.email);
  if (fromEmail !== "Someone") {
    return `${possessive(fromEmail)} workspace`;
  }
  return "Host's workspace";
}
