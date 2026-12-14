"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";

import { getIdToken } from "@av/auth-client";
import {
  applyInboxRealtimeMessage,
  CHAT_INBOX_BACKUP_POLL_MS,
  useChatInboxRealtime,
} from "@av/chat";
import type { ChatInboxItem, ChatMessage, RootState } from "@av/store";
import { fetchChatInbox } from "@av/store";

function sumUnread(threads: ChatInboxItem[]): number {
  return threads.reduce((sum, row) => sum + (row.unreadCount || 0), 0);
}

/**
 * Unread chat total for the event shell badge.
 * Live updates via Ably `chat.message.created`; slow poll as backup (same as mobile).
 */
export function useChatUnreadTotal(
  workspaceId: string | null,
  eventId: string | null,
  enabled: boolean,
): number {
  const myUserId = useSelector((state: RootState) => state.auth.user?.id);
  const [total, setTotal] = useState(0);
  const threadsRef = useRef<ChatInboxItem[]>([]);

  const refresh = useCallback(async () => {
    if (!enabled || !workspaceId || !eventId) {
      threadsRef.current = [];
      setTotal(0);
      return;
    }
    try {
      const token = await getIdToken();
      if (!token) {
        threadsRef.current = [];
        setTotal(0);
        return;
      }
      const { threads } = await fetchChatInbox(token, workspaceId, eventId);
      const next = Array.isArray(threads) ? threads : [];
      threadsRef.current = next;
      setTotal(sumUnread(next));
    } catch {
      // keep last known
    }
  }, [enabled, workspaceId, eventId]);

  const onRealtimeMessage = useCallback(
    (message: ChatMessage) => {
      const prev = threadsRef.current;
      // Hidden / unknown threads are absent until HTTP sync (matches mobile).
      if (!prev.some((row) => row.id === message.threadId)) {
        void refresh();
        return;
      }
      const next = applyInboxRealtimeMessage(prev, message, myUserId);
      if (next === prev) return;
      threadsRef.current = next;
      setTotal(sumUnread(next));
    },
    [myUserId, refresh],
  );

  useChatInboxRealtime({
    eventId,
    enabled: enabled && !!eventId,
    getIdToken,
    onRealtimeMessage,
  });

  useEffect(() => {
    void refresh();
    if (!enabled || !workspaceId || !eventId) return;

    const timer = setInterval(() => {
      void refresh();
    }, CHAT_INBOX_BACKUP_POLL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh, enabled, workspaceId, eventId]);

  return total;
}
