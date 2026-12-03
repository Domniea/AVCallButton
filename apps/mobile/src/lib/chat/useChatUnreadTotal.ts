import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useSelector } from "react-redux";

import { getIdToken } from "@av/auth-client";
import { useChatInboxRealtime } from "@av/chat";
import type { ChatMessage, RootState } from "@av/store";
import {
  isNetworkGateOpen,
  isNetworkLikeRequestError,
} from "@av/store";

import { getLastSession, type LastSession } from "../lastSession";
import {
  applyChatInboxRealtimeMessage,
  fetchAndSyncChatInbox,
  publishChatUnreadTotal,
  subscribeChatUnreadTotal,
} from "./chatUnreadTotal";

/** Safety net only — Ably message events are the primary refresh path. */
const BACKUP_POLL_MS = 90_000;

/**
 * Unread chat total for the Chat tab badge.
 * Live updates via Ably `chat.message.created` → inbox apply; slow poll as backup.
 */
export function useChatUnreadTotal(enabled: boolean): number {
  const myUserId = useSelector((state: RootState) => state.auth.user?.id);
  const [total, setTotal] = useState(0);
  const [session, setSession] = useState<LastSession | null>(null);

  const refresh = useCallback(async () => {
    try {
      if (!enabled) {
        setSession(null);
        publishChatUnreadTotal(0);
        return;
      }
      if (isNetworkGateOpen()) return;
      const next = await getLastSession();
      setSession((prev) =>
        prev?.workspaceId === next?.workspaceId &&
        prev?.eventId === next?.eventId
          ? prev
          : next,
      );
      if (!next) {
        publishChatUnreadTotal(0);
        return;
      }
      await fetchAndSyncChatInbox(next.workspaceId, next.eventId);
    } catch (err) {
      if (!isNetworkLikeRequestError(err)) {
        console.error("Failed to load chat unread total:", err);
      }
    }
  }, [enabled]);

  const onRealtimeMessage = useCallback(
    (message: ChatMessage) => {
      applyChatInboxRealtimeMessage(message, myUserId);
    },
    [myUserId],
  );

  useEffect(() => subscribeChatUnreadTotal(setTotal), []);

  useChatInboxRealtime({
    eventId: session?.eventId ?? null,
    enabled: enabled && !!session?.eventId,
    getIdToken,
    onRealtimeMessage,
  });

  useEffect(() => {
    if (!enabled) {
      setSession(null);
      publishChatUnreadTotal(0);
      return;
    }

    void refresh();
    const interval = setInterval(() => {
      void refresh();
    }, BACKUP_POLL_MS);

    const appSub = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });

    return () => {
      clearInterval(interval);
      if (appSub && typeof appSub.remove === "function") appSub.remove();
    };
  }, [enabled, refresh]);

  return total;
}
