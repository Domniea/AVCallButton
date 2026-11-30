import { prisma } from "../prisma";
import type { AlertRecipient } from "../resolvers/alerts/resolveAlertRecipients";

/** User ids with an active lead-alert mute on this event (muteUntil > now). */
export async function getLeadAlertMutedUserIds(
  eventId: string,
): Promise<Set<string>> {
  const now = new Date();
  const rows = await prisma.eventAssignment.findMany({
    where: {
      eventId,
      leadAlertMuteUntil: { gt: now },
    },
    select: {
      membership: { select: { userId: true } },
    },
  });

  return new Set(rows.map((row) => row.membership.userId));
}

/**
 * Drop recipients who are only on the list as `lead` and have mute active.
 * Room/zone coverage recipients are never removed.
 */
export function filterLeadMutedRecipients(
  recipients: AlertRecipient[],
  mutedUserIds: Set<string>,
): AlertRecipient[] {
  if (mutedUserIds.size === 0) return recipients;
  return recipients.filter((row) => {
    if (row.source !== "lead") return true;
    return !mutedUserIds.has(row.userId);
  });
}

/** Max mute window we accept from clients (safety). */
export const LEAD_ALERT_MUTE_MAX_MS = 7 * 24 * 60 * 60 * 1000;

export function parseMuteUntilInput(value: unknown): Date | null | undefined {
  if (value === null) return null;
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !value.trim()) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date;
}
