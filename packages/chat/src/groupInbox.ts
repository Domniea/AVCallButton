import type { ChatInboxItem } from "@av/store";

export type GroupedChatInbox = {
  event: ChatInboxItem | null;
  zones: ChatInboxItem[];
  dms: ChatInboxItem[];
};

function unreadSum(rows: ChatInboxItem[]): number {
  return rows.reduce((sum, row) => sum + (row.unreadCount ?? 0), 0);
}

/** Split inbox into Event (pinned) · Zones · DMs. No room threads exist. */
export function groupChatInbox(threads: ChatInboxItem[]): GroupedChatInbox {
  const event =
    threads.find((row) => row.type === "EVENT_GROUP") ?? null;
  const zones = threads
    .filter((row) => row.type === "ZONE")
    .slice()
    .sort((a, b) =>
      (a.zoneName ?? "").localeCompare(b.zoneName ?? "", undefined, {
        sensitivity: "base",
      }),
    );
  const dms = threads
    .filter((row) => row.type === "DM")
    .slice()
    .sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

  return { event, zones, dms };
}

export function sectionUnreadCount(rows: ChatInboxItem[]): number {
  return unreadSum(rows);
}

/** First-open defaults: expand when unread or the list is short. */
export function defaultSectionOpen(
  rows: ChatInboxItem[],
  shortLimit: number,
): boolean {
  if (rows.length === 0) return false;
  if (unreadSum(rows) > 0) return true;
  return rows.length <= shortLimit;
}
