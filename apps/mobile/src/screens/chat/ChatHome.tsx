import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, RefreshControl } from "react-native";
import { HStack, Text, VStack } from "../../../components/ui/layout";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useDispatch, useSelector } from "react-redux";
import { Ionicons } from "@expo/vector-icons";

import { getIdToken } from "@av/auth-client";
import type { AppDispatch, ChatInboxItem, RootState } from "@av/store";
import { fetchEventsThunk, fetchRosterThunk, hideDmThread } from "@av/store";
import {
  defaultSectionOpen,
  formatMessagePreview,
  formatUpdatedAt,
  groupChatInbox,
  sectionUnreadCount,
  threadTitle,
} from "@av/chat";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { BasePill } from "../../../components/BasePill";
import { ListRow } from "../../../components/ListRow";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { SwipeHideDmRow } from "../../../components/SwipeHideDmRow";
import { useThemeColors } from "../../../hooks/useThemeColors";
import {
  fetchAndSyncChatInbox,
  getCachedChatInbox,
  removeChatThreadFromInbox,
  subscribeChatInbox,
} from "../../lib/chat/chatUnreadTotal";
import {
  getLastSession,
  type LastSession,
} from "../../lib/lastSession";
import type { ChatStackParamList } from "../../navigation/types";

type ChatHomeNav = NativeStackNavigationProp<ChatStackParamList, "chatHome">;

type LoadStatus = "idle" | "loading" | "succeeded" | "failed";

function InboxSectionHeader({
  title,
  count,
  unread,
  open,
  onToggle,
}: {
  title: string;
  count: number;
  unread: number;
  open: boolean;
  onToggle: () => void;
}) {
  const { muted, primary } = useThemeColors();
  if (count === 0) return null;

  return (
    <Pressable
      onPress={onToggle}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}
    >
      <HStack alignItems="center" justifyContent="space-between" py={1} space={2}>
        <Text
          fontSize="xs"
          fontWeight="semibold"
          color={muted}
          style={{
            textTransform: "uppercase",
            letterSpacing: 0.6,
            flex: 1,
          }}
        >
          {title}
          {count > 0 ? ` · ${count}` : ""}
        </Text>
        {unread > 0 ? (
          <BasePill
            label={unread > 99 ? "99+" : String(unread)}
            variant="primary"
          />
        ) : null}
        <Ionicons
          name={open ? "chevron-down" : "chevron-forward"}
          size={16}
          color={unread > 0 ? primary : muted}
        />
      </HStack>
    </Pressable>
  );
}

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
  const [zonesOpen, setZonesOpen] = useState(true);
  const [dmsOpen, setDmsOpen] = useState(true);

  const hasLoadedInboxRef = useRef(false);
  const sectionDefaultsAppliedRef = useRef(false);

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

  const grouped = useMemo(() => groupChatInbox(threads), [threads]);
  const zonesUnread = sectionUnreadCount(grouped.zones);
  const dmsUnread = sectionUnreadCount(grouped.dms);

  useEffect(() => {
    sectionDefaultsAppliedRef.current = false;
  }, [session?.eventId]);

  useEffect(() => {
    if (sectionDefaultsAppliedRef.current || threads.length === 0) return;
    sectionDefaultsAppliedRef.current = true;
    setZonesOpen(defaultSectionOpen(grouped.zones, 3));
    setDmsOpen(defaultSectionOpen(grouped.dms, 2));
    // Intentionally only when inbox first populates / event changes — not on every
    // grouped array identity change (that would loop setState).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zones/dms identity churns
  }, [threads.length, session?.eventId]);

  const loadInbox = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setStatus("loading");
    setError(null);

    const nextSession = await getLastSession();
    setSession((prev) => {
      if (
        prev?.workspaceId === nextSession?.workspaceId &&
        prev?.eventId === nextSession?.eventId
      ) {
        return prev;
      }
      return nextSession;
    });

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

  const sessionWorkspaceId = session?.workspaceId;
  const sessionEventId = session?.eventId;

  // Badge Ably sync updates this list in the background.
  useEffect(() => {
    return subscribeChatInbox((workspaceId, eventId, nextThreads) => {
      if (!sessionWorkspaceId || !sessionEventId) return;
      if (
        sessionWorkspaceId !== workspaceId ||
        sessionEventId !== eventId
      ) {
        return;
      }
      setThreads(nextThreads);
      setStatus("succeeded");
      setError(null);
    });
  }, [sessionWorkspaceId, sessionEventId]);

  useFocusEffect(
    useCallback(() => {
      setInboxFocused(true);
      void (async () => {
        const nextSession = await getLastSession();
        const cached =
          nextSession != null
            ? getCachedChatInbox(nextSession.workspaceId, nextSession.eventId)
            : null;
        if (cached) {
          setThreads(cached);
          setStatus("succeeded");
        }
        await loadInbox({
          silent: hasLoadedInboxRef.current || cached != null,
        });
      })();
      return () => setInboxFocused(false);
    }, [loadInbox]),
  );

  useEffect(() => {
    if (!inboxFocused) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void loadInbox({ silent: true });
    });
    return () => {
      if (sub && typeof sub.remove === "function") sub.remove();
    };
  }, [inboxFocused, loadInbox]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadInbox({ silent: true });
    } finally {
      setRefreshing(false);
    }
  }, [loadInbox]);

  const openThread = useCallback(
    (item: ChatInboxItem) => {
      const title = threadTitle(item, emailByUserId);
      navigation.navigate("chatThread", {
        threadId: item.id,
        title,
      });
    },
    [emailByUserId, navigation],
  );

  const hideDm = useCallback(async (threadId: string) => {
    removeChatThreadFromInbox(threadId);
    setThreads((prev) => prev.filter((row) => row.id !== threadId));
    try {
      const token = await getIdToken();
      if (!token) throw new Error("No session token");
      await hideDmThread(token, threadId);
    } catch (err) {
      console.error("Failed to hide DM:", err);
      setError("Could not hide conversation. Pull to refresh.");
      await loadInbox({ silent: true });
    }
  }, [loadInbox]);

  const renderThreadRow = (item: ChatInboxItem, opts?: { swipeHide?: boolean }) => {
    const title = threadTitle(item, emailByUserId);
    const row = (
      <ListRow
        compact
        title={title}
        subtitle={formatMessagePreview(item)}
        meta={formatUpdatedAt(item.updatedAt)}
        accentColor={item.unreadCount > 0 ? primary : undefined}
        onPress={() => openThread(item)}
        rightElement={
          item.unreadCount > 0 ? (
            <BasePill
              label={
                item.unreadCount > 99 ? "99+" : String(item.unreadCount)
              }
              variant="primary"
            />
          ) : null
        }
      />
    );

    if (!opts?.swipeHide) {
      return <React.Fragment key={item.id}>{row}</React.Fragment>;
    }

    return (
      <SwipeHideDmRow
        key={item.id}
        onHide={() => {
          void hideDm(item.id);
        }}
      >
        {row}
      </SwipeHideDmRow>
    );
  };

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
          size="sm"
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
          {grouped.event ? (
            <VStack space={1}>
              <Text
                fontSize="xs"
                fontWeight="semibold"
                color={muted}
                style={{ textTransform: "uppercase", letterSpacing: 0.6 }}
              >
                Event
              </Text>
              <ListRow
                compact
                title="Event chat"
                subtitle={formatMessagePreview(grouped.event)}
                meta={formatUpdatedAt(grouped.event.updatedAt)}
                accentColor={
                  grouped.event.unreadCount > 0 ? primary : undefined
                }
                onPress={() => openThread(grouped.event!)}
                rightElement={
                  grouped.event.unreadCount > 0 ? (
                    <BasePill
                      label={
                        grouped.event.unreadCount > 99
                          ? "99+"
                          : String(grouped.event.unreadCount)
                      }
                      variant="primary"
                    />
                  ) : null
                }
              />
            </VStack>
          ) : null}

          {grouped.zones.length > 0 ? (
            <VStack space={1}>
              <InboxSectionHeader
                title="Zones"
                count={grouped.zones.length}
                unread={zonesUnread}
                open={zonesOpen}
                onToggle={() => setZonesOpen((v) => !v)}
              />
              {zonesOpen ? (
                <VStack space={1}>
                  {grouped.zones.map((item) => renderThreadRow(item))}
                </VStack>
              ) : (
                <Text fontSize="xs" color={muted}>
                  {zonesUnread > 0
                    ? `${zonesUnread} unread — tap to expand`
                    : "Tap to show zone chats"}
                </Text>
              )}
            </VStack>
          ) : null}

          {grouped.dms.length > 0 ? (
            <VStack space={1}>
              <InboxSectionHeader
                title="Direct messages"
                count={grouped.dms.length}
                unread={dmsUnread}
                open={dmsOpen}
                onToggle={() => setDmsOpen((v) => !v)}
              />
              {dmsOpen ? (
                <VStack space={1}>
                  {grouped.dms.map((item) =>
                    renderThreadRow(item, { swipeHide: true }),
                  )}
                </VStack>
              ) : (
                <Text fontSize="xs" color={muted}>
                  {dmsUnread > 0
                    ? `${dmsUnread} unread — tap to expand`
                    : "Tap to show direct messages"}
                </Text>
              )}
            </VStack>
          ) : null}
        </VStack>
      ) : null}
    </ScreenLayout>
  );
}
