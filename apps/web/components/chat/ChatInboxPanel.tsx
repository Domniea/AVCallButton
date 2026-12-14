"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Badge, Box, HStack, Text, VStack } from "@chakra-ui/react";

import { getIdToken } from "@av/auth-client";
import {
  applyInboxRealtimeMessage,
  CHAT_INBOX_BACKUP_POLL_MS,
  defaultSectionOpen,
  formatMessagePreview,
  formatUpdatedAt,
  groupChatInbox,
  sectionUnreadCount,
  threadTitle,
  useChatInboxRealtime,
} from "@av/chat";
import type {
  AppDispatch,
  ChatInboxItem,
  ChatMessage,
  RootState,
} from "@av/store";
import { fetchChatInbox, fetchEventsThunk, fetchRosterThunk } from "@av/store";

import { BaseButton } from "@/components/reusable/BaseButton";
import { ChatAvatar, ChatPaneHeader } from "@/components/chat/ChatShell";

type LoadStatus = "idle" | "loading" | "succeeded" | "failed";

type ChatInboxPanelProps = {
  workspaceId: string;
  eventId: string;
  chatBasePath: string;
  eventHref: string;
};

/** Left-rail inbox for split chat layout. */
export function ChatInboxPanel({
  workspaceId,
  eventId,
  chatBasePath,
  eventHref,
}: ChatInboxPanelProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useDispatch<AppDispatch>();

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const myUserId = useSelector((state: RootState) => state.auth.user?.id);
  const assignments = useSelector(
    (state: RootState) => state.roster.assignments,
  );
  const events = useSelector((state: RootState) => state.events.events);

  const [threads, setThreads] = useState<ChatInboxItem[]>([]);
  const threadsRef = useRef(threads);
  threadsRef.current = threads;
  const [status, setStatus] = useState<LoadStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [zonesOpen, setZonesOpen] = useState(true);
  const [dmsOpen, setDmsOpen] = useState(true);
  const [sectionDefaultsReady, setSectionDefaultsReady] = useState(false);

  const activeThreadId = useMemo(() => {
    if (!pathname.startsWith(chatBasePath)) return null;
    const rest = pathname.slice(chatBasePath.length).replace(/^\//, "");
    if (!rest || rest === "new") return null;
    return rest.split("/")[0] ?? null;
  }, [pathname, chatBasePath]);

  const emailByUserId = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of assignments) {
      if (row.email) map.set(row.userId, row.email);
    }
    return map;
  }, [assignments]);

  const eventName = useMemo(() => {
    return events.find((e) => e.id === eventId)?.name ?? null;
  }, [events, eventId]);

  const loadInbox = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setStatus("loading");
      setError(null);

      try {
        const token = await getIdToken();
        if (!token) {
          setThreads([]);
          setStatus("failed");
          setError("No session token");
          return;
        }

        void dispatch(fetchEventsThunk(workspaceId));
        void dispatch(fetchRosterThunk(eventId));

        const { threads: nextThreads } = await fetchChatInbox(
          token,
          workspaceId,
          eventId,
        );
        setThreads(nextThreads);
        setStatus("succeeded");
      } catch (err) {
        console.error("Failed to load chat inbox:", err);
        if (!opts?.silent) {
          setThreads([]);
          setStatus("failed");
          setError("Could not load chat inbox");
        }
      }
    },
    [dispatch, workspaceId, eventId],
  );

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    void loadInbox();
  }, [authStatus, loadInbox]);

  const onInboxRealtimeMessage = useCallback(
    (message: ChatMessage) => {
      const prev = threadsRef.current;
      // Hidden / new threads need a full sync (server may unhide on message).
      if (!prev.some((row) => row.id === message.threadId)) {
        void loadInbox({ silent: true });
        return;
      }
      const next = applyInboxRealtimeMessage(prev, message, myUserId);
      if (next === prev) return;
      threadsRef.current = next;
      setThreads(next);
    },
    [loadInbox, myUserId],
  );

  useChatInboxRealtime({
    eventId,
    enabled: authStatus === "authenticated",
    getIdToken,
    onRealtimeMessage: onInboxRealtimeMessage,
  });

  useEffect(() => {
    if (authStatus !== "authenticated") return;

    const tick = () => {
      void loadInbox({ silent: true });
    };

    const timer = setInterval(tick, CHAT_INBOX_BACKUP_POLL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [authStatus, loadInbox]);

  const unreadTotal = threads.reduce((sum, t) => sum + t.unreadCount, 0);
  const grouped = useMemo(() => groupChatInbox(threads), [threads]);
  const zonesUnread = sectionUnreadCount(grouped.zones);
  const dmsUnread = sectionUnreadCount(grouped.dms);

  useEffect(() => {
    setSectionDefaultsReady(false);
  }, [eventId]);

  useEffect(() => {
    if (sectionDefaultsReady || threads.length === 0) return;
    setZonesOpen(defaultSectionOpen(grouped.zones, 3));
    setDmsOpen(defaultSectionOpen(grouped.dms, 2));
    setSectionDefaultsReady(true);
    // Only seed open/closed once per event populate — not when poll replaces thread arrays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threads.length, eventId, sectionDefaultsReady]);

  const renderThreadLink = (
    item: ChatInboxItem,
    opts?: { titleOverride?: string },
  ) => {
    const title = opts?.titleOverride ?? threadTitle(item, emailByUserId);
    const href = `${chatBasePath}/${item.id}?title=${encodeURIComponent(title)}`;
    const unread = item.unreadCount > 0;
    const active = activeThreadId === item.id;
    return (
      <Link key={item.id} href={href} style={{ textDecoration: "none" }}>
        <HStack
          gap={3}
          px={4}
          py={3}
          bg={active ? "bg" : unread ? "bg" : "transparent"}
          _hover={{ bg: "bg" }}
          transition="background 0.12s ease"
          borderLeftWidth={3}
          borderLeftColor={
            active
              ? "buttonPrimaryBg"
              : unread
                ? "buttonPrimaryBg"
                : "transparent"
          }
          opacity={active ? 1 : unread ? 1 : 0.92}
        >
          <ChatAvatar label={title} />
          <Box minW={0} flex={1}>
            <HStack justify="space-between" gap={2} align="baseline">
              <Text
                fontSize="sm"
                fontWeight={unread || active ? "semibold" : "medium"}
                color="text"
                truncate
              >
                {title}
              </Text>
              <Text fontSize="2xs" color="gray.500" flexShrink={0}>
                {formatUpdatedAt(item.updatedAt)}
              </Text>
            </HStack>
            <HStack justify="space-between" gap={2} mt={0.5} align="center">
              <Text fontSize="xs" color="gray.500" truncate>
                {formatMessagePreview(item)}
              </Text>
              {unread ? (
                <Badge
                  size="sm"
                  variant="solid"
                  colorPalette="blue"
                  flexShrink={0}
                >
                  {item.unreadCount > 99 ? "99+" : String(item.unreadCount)}
                </Badge>
              ) : null}
            </HStack>
          </Box>
        </HStack>
      </Link>
    );
  };

  const renderSectionHeader = (
    label: string,
    count: number,
    unread: number,
    open: boolean,
    onToggle: () => void,
  ) => {
    if (count === 0) return null;
    return (
      <Box
        w="100%"
        px={4}
        py={2}
        bg="surface"
        borderBottomWidth="1px"
        borderColor="cardBorder"
        cursor="pointer"
        onClick={onToggle}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        _hover={{ bg: "bg" }}
      >
        <HStack justify="space-between" align="center" gap={2}>
          <Text
            fontSize="2xs"
            fontWeight="semibold"
            color="gray.500"
            textTransform="uppercase"
            letterSpacing="0.06em"
          >
            {label} · {count}
          </Text>
          <HStack gap={2} align="center">
            {unread > 0 ? (
              <Badge size="sm" variant="solid" colorPalette="blue">
                {unread > 99 ? "99+" : String(unread)}
              </Badge>
            ) : null}
            <Text fontSize="xs" color="gray.500">
              {open ? "▾" : "▸"}
            </Text>
          </HStack>
        </HStack>
      </Box>
    );
  };

  return (
    <VStack align="stretch" gap={0} h="100%" minH={0}>
      <ChatPaneHeader
        title="Chat"
        subtitle={
          eventName
            ? `${eventName}${unreadTotal > 0 ? ` · ${unreadTotal} unread` : ""}`
            : "Event conversations"
        }
        headerRight={
          <>
            <BaseButton
              title="New"
              variety="primary"
              btnWidth="auto"
              onClick={() => router.push(`${chatBasePath}/new`)}
            />
            <BaseButton
              title="Event"
              variety="tertiary"
              btnWidth="auto"
              onClick={() => router.push(eventHref)}
            />
          </>
        }
      />

      <Box flex={1} minH={0} overflowY="auto" bg="surface">
        {status === "loading" && threads.length === 0 ? (
          <Text color="gray.500" px={4} py={6} fontSize="sm">
            Loading…
          </Text>
        ) : null}

        {error ? (
          <VStack align="start" gap={3} px={4} py={5}>
            <Text fontSize="sm" color="gray.500">
              {error}
            </Text>
            <BaseButton
              title="Retry"
              variety="secondary"
              btnWidth="auto"
              onClick={() => void loadInbox()}
            />
          </VStack>
        ) : null}

        {!error && status === "succeeded" && threads.length === 0 ? (
          <VStack align="center" gap={2} px={4} py={10} textAlign="center">
            <Text fontSize="sm" fontWeight="medium" color="text">
              No conversations yet
            </Text>
            <Text fontSize="xs" color="gray.500">
              Start a DM or wait for event / zone chats.
            </Text>
          </VStack>
        ) : null}

        {threads.length > 0 ? (
          <VStack align="stretch" gap={0}>
            {grouped.event ? (
              <VStack align="stretch" gap={0}>
                <Box px={4} py={2} borderBottomWidth="1px" borderColor="cardBorder">
                  <Text
                    fontSize="2xs"
                    fontWeight="semibold"
                    color="gray.500"
                    textTransform="uppercase"
                    letterSpacing="0.06em"
                  >
                    Event
                  </Text>
                </Box>
                {renderThreadLink(grouped.event, { titleOverride: "Event chat" })}
              </VStack>
            ) : null}

            {grouped.zones.length > 0 ? (
              <VStack align="stretch" gap={0}>
                {renderSectionHeader(
                  "Zones",
                  grouped.zones.length,
                  zonesUnread,
                  zonesOpen,
                  () => setZonesOpen((v) => !v),
                )}
                {zonesOpen
                  ? grouped.zones.map((item) => renderThreadLink(item))
                  : null}
              </VStack>
            ) : null}

            {grouped.dms.length > 0 ? (
              <VStack align="stretch" gap={0}>
                {renderSectionHeader(
                  "Direct messages",
                  grouped.dms.length,
                  dmsUnread,
                  dmsOpen,
                  () => setDmsOpen((v) => !v),
                )}
                {dmsOpen
                  ? grouped.dms.map((item) => renderThreadLink(item))
                  : null}
              </VStack>
            ) : null}
          </VStack>
        ) : null}
      </Box>
    </VStack>
  );
}
