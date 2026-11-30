import { getIdToken } from "@av/auth-client";
import { applyInboxRealtimeMessage } from "@av/chat";
import type { ChatInboxItem, ChatMessage } from "@av/store";
import { fetchChatInbox } from "@av/store";

type BadgeListener = (count: number) => void;
type ListListener = (
  workspaceId: string,
  eventId: string,
  threads: ChatInboxItem[],
) => void;

type FetchTicket = {
  /** Bumps on every local/optimistic write — stale fetches must not overwrite. */
  localEpoch: number;
  fetchId: number;
};

let activeCount = 0;
let localEpoch = 0;
let nextFetchId = 0;
let lastAppliedFetchId = 0;

let cachedWorkspaceId: string | null = null;
let cachedEventId: string | null = null;
let cachedThreads: ChatInboxItem[] | null = null;

/** Thread currently open in the messenger — realtime arrivals should not bump unread. */
let openThreadId: string | null = null;

const badgeListeners = new Set<BadgeListener>();
const listListeners = new Set<ListListener>();

export function setOpenChatThreadId(threadId: string | null) {
  openThreadId = threadId;
}

function sumUnread(threads: ChatInboxItem[]): number {
  return threads.reduce((sum, row) => sum + (row.unreadCount || 0), 0);
}

function emitBadge(count: number) {
  badgeListeners.forEach((listener) => {
    try {
      listener(count);
    } catch (err) {
      console.error("chat unread badge listener failed:", err);
    }
  });
}

function emitList(
  workspaceId: string,
  eventId: string,
  threads: ChatInboxItem[],
) {
  listListeners.forEach((listener) => {
    try {
      listener(workspaceId, eventId, threads);
    } catch (err) {
      console.error("chat inbox list listener failed:", err);
    }
  });
}

function applyBadge(count: number) {
  const next = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  activeCount = next;
  emitBadge(next);
}

function withOpenThreadUnreadCleared(threads: ChatInboxItem[]): ChatInboxItem[] {
  if (!openThreadId) return threads;
  const index = threads.findIndex((row) => row.id === openThreadId);
  if (index < 0 || threads[index]!.unreadCount === 0) return threads;
  const next = threads.slice();
  next[index] = { ...next[index]!, unreadCount: 0 };
  return next;
}

function applyThreads(
  workspaceId: string,
  eventId: string,
  threads: ChatInboxItem[],
) {
  const normalized = withOpenThreadUnreadCleared(threads);
  cachedWorkspaceId = workspaceId;
  cachedEventId = eventId;
  cachedThreads = normalized;
  applyBadge(sumUnread(normalized));
  emitList(workspaceId, eventId, normalized);
}

/** Optimistic / local badge write — invalidates in-flight fetches. */
export function publishChatUnreadTotal(count: number) {
  localEpoch += 1;
  applyBadge(count);
}

export function getChatUnreadTotal(): number {
  return activeCount;
}

export function getCachedChatInbox(
  workspaceId: string,
  eventId: string,
): ChatInboxItem[] | null {
  return cachedWorkspaceId === workspaceId && cachedEventId === eventId
    ? cachedThreads
    : null;
}

export function subscribeChatUnreadTotal(listener: BadgeListener): () => void {
  badgeListeners.add(listener);
  try {
    listener(activeCount);
  } catch (err) {
    console.error("chat unread badge subscriber failed:", err);
  }
  return () => {
    badgeListeners.delete(listener);
  };
}

/** Inbox UI can stay fresh while the Chat tab is in the background. */
export function subscribeChatInbox(listener: ListListener): () => void {
  listListeners.add(listener);
  if (cachedWorkspaceId && cachedEventId && cachedThreads) {
    try {
      listener(cachedWorkspaceId, cachedEventId, cachedThreads);
    } catch (err) {
      console.error("chat inbox list subscriber failed:", err);
    }
  }
  return () => {
    listListeners.delete(listener);
  };
}

export function beginChatInboxFetch(): FetchTicket {
  nextFetchId += 1;
  return { localEpoch, fetchId: nextFetchId };
}

function shouldApplyFetch(ticket: FetchTicket): boolean {
  if (ticket.localEpoch !== localEpoch) return false;
  if (ticket.fetchId < lastAppliedFetchId) return false;
  return true;
}

function cacheAndPublishFetch(
  workspaceId: string,
  eventId: string,
  threads: ChatInboxItem[],
  ticket: FetchTicket,
) {
  if (!shouldApplyFetch(ticket)) return false;
  lastAppliedFetchId = ticket.fetchId;
  applyThreads(workspaceId, eventId, threads);
  return true;
}

/** Fetch inbox, update cache + badge if this response is still current. */
export async function fetchAndSyncChatInbox(
  workspaceId: string,
  eventId: string,
): Promise<ChatInboxItem[] | null> {
  const ticket = beginChatInboxFetch();
  try {
    const token = await getIdToken();
    if (!token) {
      if (shouldApplyFetch(ticket)) {
        localEpoch += 1;
        cachedWorkspaceId = null;
        cachedEventId = null;
        cachedThreads = null;
        applyBadge(0);
      }
      return null;
    }
    const { threads } = await fetchChatInbox(token, workspaceId, eventId);
    const normalized = Array.isArray(threads) ? threads : [];
    cacheAndPublishFetch(workspaceId, eventId, normalized, ticket);
    return normalized;
  } catch (err) {
    console.error("Failed to sync chat inbox:", err);
    throw err;
  }
}

/**
 * Apply an Ably chat.message.created payload to the cached inbox + badge.
 * No-ops if the thread is not in the current cache (next HTTP sync will catch up).
 * Skips unread bump when that thread is currently open.
 */
export function applyChatInboxRealtimeMessage(
  message: ChatMessage,
  myUserId: string | undefined,
) {
  if (!cachedWorkspaceId || !cachedEventId || !cachedThreads) return;

  // Hidden DMs are absent from cache; server unhides on new messages — refetch.
  if (!cachedThreads.some((row) => row.id === message.threadId)) {
    void fetchAndSyncChatInbox(cachedWorkspaceId, cachedEventId).catch(
      (err) => {
        console.error("Failed to refresh inbox after new message:", err);
      },
    );
    return;
  }

  let next = applyInboxRealtimeMessage(cachedThreads, message, myUserId);
  if (next === cachedThreads) return;

  if (openThreadId && openThreadId === message.threadId) {
    const index = next.findIndex((row) => row.id === message.threadId);
    if (index >= 0 && next[index]!.unreadCount !== 0) {
      const copy = next.slice();
      copy[index] = { ...copy[index]!, unreadCount: 0 };
      next = copy;
    }
  }

  localEpoch += 1;
  applyThreads(cachedWorkspaceId, cachedEventId, next);
}

/** Zero unread for a thread after mark-read (optimistic badge/list update). */
export function clearChatThreadUnread(threadId: string) {
  if (!cachedWorkspaceId || !cachedEventId || !cachedThreads) return;
  const index = cachedThreads.findIndex((row) => row.id === threadId);
  if (index < 0) return;
  const prev = cachedThreads[index]!;
  if (prev.unreadCount === 0) return;

  const next = cachedThreads.slice();
  next[index] = { ...prev, unreadCount: 0 };
  localEpoch += 1;
  applyThreads(cachedWorkspaceId, cachedEventId, next);
}

/** Drop a thread from the cached inbox after the caller hides a DM. */
export function removeChatThreadFromInbox(threadId: string) {
  if (!cachedWorkspaceId || !cachedEventId || !cachedThreads) return;
  const index = cachedThreads.findIndex((row) => row.id === threadId);
  if (index < 0) return;
  const next = [
    ...cachedThreads.slice(0, index),
    ...cachedThreads.slice(index + 1),
  ];
  localEpoch += 1;
  applyThreads(cachedWorkspaceId, cachedEventId, next);
}
