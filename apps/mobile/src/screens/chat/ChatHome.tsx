import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, RefreshControl } from "react-native";
import { Text, VStack } from "../../../components/ui/layout";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useDispatch, useSelector } from "react-redux";

import type { AppDispatch, ChatInboxItem, RootState } from "@av/store";
import { fetchEventsThunk, fetchRosterThunk } from "@av/store";
import {
  formatMessagePreview,
  formatUpdatedAt,
  threadTitle,
  threadTypeLabel,
} from "@av/chat";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { BasePill } from "../../../components/BasePill";
import { ListRow } from "../../../components/ListRow";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import {
  fetchAndSyncChatInbox,
  getCachedChatInbox,
  subscribeChatInbox,
} from "../../lib/chat/chatUnreadTotal";
import {
  getLastSession,
  type LastSession,
} from "../../lib/lastSession";
import type { ChatStackParamList } from "../../navigation/types";

type ChatHomeNav = NativeStackNavigationProp<ChatStackParamList, "chatHome">;

type LoadStatus = "idle" | "loading" | "succeeded" | "failed";

/** Chat tab inbox for the currently selected workspace + event. */
export default function ChatHome() {
  const navigation = useNavigation<ChatHomeNav>();
  const dispatch = useDispatch<AppDispatch>();
  const { muted, primary } = useThemeColors();

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const assignments = useSelector(
    (state: RootState) => state.roster.assignments,
  );
  const events = useSelector((state: RootState) => state.events.events);

  const [session, setSession] = useState<LastSession | null>(null);
  const [threads, setThreads] = useState<ChatInboxItem[]>([]);
  const [status, setStatus] = useState<LoadStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [inboxFocused, setInboxFocused] = useState(false);

  const hasLoadedInboxRef = useRef(false);

  const emailByUserId = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of assignments) {
      if (row.email) map.set(row.userId, row.email);
    }
    return map;
  }, [assignments]);

  const eventName = useMemo(() => {
    if (!session) return null;
    return events.find((e) => e.id === session.eventId)?.name ?? null;
  }, [events, session]);

  const loadInbox = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setStatus("loading");
    setError(null);

    const nextSession = await getLastSession();
    setSession(nextSession);

    if (!nextSession) {
      setThreads([]);
      setStatus("failed");
      setError("No event selected. Pick an event from the Event tab first.");
      return;
    }

    try {
      void dispatch(fetchEventsThunk(nextSession.workspaceId));
      void dispatch(fetchRosterThunk(nextSession.eventId));

      const nextThreads = await fetchAndSyncChatInbox(
        nextSession.workspaceId,
        nextSession.eventId,
      );
      if (!nextThreads) {
        setThreads([]);
        setStatus("failed");
        setError("No session token");
        return;
      }
      setThreads(nextThreads);
      setStatus("succeeded");
      hasLoadedInboxRef.current = true;
    } catch (err) {
      console.error("Failed to load chat inbox:", err);
      setThreads([]);
      setStatus("failed");
      setError("Could not load chat inbox");
    }
  }, [dispatch]);

  // Badge Ably sync updates this list in the background.
  useEffect(() => {
    return subscribeChatInbox((workspaceId, eventId, nextThreads) => {
      if (!session) return;
      if (
        session.workspaceId !== workspaceId ||
        session.eventId !== eventId
      ) {
        return;
      }
      setThreads(nextThreads);
      setStatus("succeeded");
      setError(null);
      hasLoadedInboxRef.current = true;
    });
  }, [session]);

  // Keep list fresh across refocus — only full-screen load on first visit.
  useFocusEffect(
    useCallback(() => {
      setInboxFocused(true);
      if (authStatus !== "authenticated") {
        return () => setInboxFocused(false);
      }
      void (async () => {
        const nextSession = await getLastSession();
        const cached =
          nextSession != null
            ? getCachedChatInbox(nextSession.workspaceId, nextSession.eventId)
            : null;
        if (cached && !hasLoadedInboxRef.current) {
          setSession(nextSession);
          setThreads(cached);
          setStatus("succeeded");
          hasLoadedInboxRef.current = true;
        }
        void loadInbox({
          silent: hasLoadedInboxRef.current || cached != null,
        });
      })();
      return () => setInboxFocused(false);
    }, [authStatus, loadInbox]),
  );

  // Refetch when returning to the app while Chat inbox is focused.
  useEffect(() => {
    if (!inboxFocused || authStatus !== "authenticated") return;

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void loadInbox({ silent: true });
    });

    return () => {
      if (sub && typeof sub.remove === "function") sub.remove();
    };
  }, [inboxFocused, authStatus, loadInbox]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadInbox({ silent: true });
    } finally {
      setRefreshing(false);
    }
  }, [loadInbox]);

  if (authStatus === "idle" || authStatus === "loading") {
    return <LoadingScreen message="Checking session…" />;
  }

  if (status === "loading" && threads.length === 0) {
    return <LoadingScreen message="Loading chat…" />;
  }

  const subtitle = eventName
    ? eventName
    : session
      ? "Current event"
      : "Select an event to view chat";

  return (
    <ScreenLayout
      title="Chat"
      subtitle={subtitle}
      maxW="640"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />
      }
    >
      {session ? (
        <BaseButton
          title="New message"
          variety="secondary"
          btnWidth="auto"
          onPress={() => navigation.navigate("newDm")}
        />
      ) : null}

      {error ? (
        <BaseCard variant="outline">
          <Text fontSize="sm" color={muted}>
            {error}
          </Text>
        </BaseCard>
      ) : null}

      {!error && threads.length === 0 ? (
        <BaseCard variant="outline">
          <Text fontSize="sm" color={muted}>
            No conversations yet for this event. Event and zone chats appear
            when you're on the roster; tap New message to start a DM.
          </Text>
        </BaseCard>
      ) : null}

      {threads.length > 0 ? (
        <VStack space={3}>
          {threads.map((item) => {
            const title = threadTitle(item, emailByUserId);
            return (
              <ListRow
                key={item.id}
                title={title}
                subtitle={formatMessagePreview(item)}
                meta={formatUpdatedAt(item.updatedAt)}
                accentColor={item.unreadCount > 0 ? primary : undefined}
                onPress={() =>
                  navigation.navigate("chatThread", {
                    threadId: item.id,
                    title,
                  })
                }
                rightElement={
                  item.unreadCount > 0 ? (
                    <BasePill
                      label={
                        item.unreadCount > 99
                          ? "99+"
                          : String(item.unreadCount)
                      }
                      variant="primary"
                    />
                  ) : (
                    <BasePill
                      label={threadTypeLabel(item.type)}
                      variant="outline"
                    />
                  )
                }
              />
            );
          })}
        </VStack>
      ) : null}
    </ScreenLayout>
  );
}
