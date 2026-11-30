import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  View,
  StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import { Box, HStack, Text, VStack } from "../../../components/ui/layout";
import {
  useFocusEffect,
  useRoute,
  type RouteProp,
} from "@react-navigation/native";
import { useSelector } from "react-redux";

import { getIdToken } from "@av/auth-client";
import { useChatThreadRealtime, mergeMessagesById } from "@av/chat";
import type { ChatMessage, RootState } from "@av/store";
import {
  createThreadMessage,
  deleteThreadMessage,
  listThreadMessages,
  markThreadRead,
  updateThreadMessage,
} from "@av/store";

import { BaseBottomSheet } from "../../../components/BaseBottomSheet";
import { BaseButton } from "../../../components/BaseButton";
import { BaseInput } from "../../../components/BaseInput";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { ScreenBackButton } from "../../../components/ScreenBackButton";
import { UserAvatar } from "../../../components/UserAvatar";
import { useThemeColors } from "../../../hooks/useThemeColors";
import {
  clearChatThreadUnread,
  setOpenChatThreadId,
} from "../../lib/chat/chatUnreadTotal";
import { getLastSession } from "../../lib/lastSession";
import type { ChatStackParamList } from "../../navigation/types";

type ThreadRoute = RouteProp<ChatStackParamList, "chatThread">;

const POLL_MS = 10_000;

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function senderLabel(message: ChatMessage): string {
  return message.senderDisplayName?.trim() || "Someone";
}

/** Messenger for one thread — Ably realtime + poll fallback while focused. */
export default function ChatThreadScreen() {
  const route = useRoute<ThreadRoute>();
  const insets = useSafeAreaInsets();
  const { threadId, title } = route.params;
  const { bg, surface, text, muted, primary, border } = useThemeColors();
  const threadTitle = title || "Chat";

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const myUserId = useSelector((state: RootState) => state.auth.user?.id);

  const [eventId, setEventId] = useState<string | null>(null);
  const [threadFocused, setThreadFocused] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  const [error, setError] = useState<string | null>(null);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  /** Keep pinned to newest unless the user has scrolled up to read history. */
  const stickToBottomRef = useRef(true);

  const scrollToBottom = useCallback((animated: boolean) => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated });
    });
  }, []);

  const markLatestRead = useCallback(
    async (token: string, list: ChatMessage[]) => {
      const latest = list[list.length - 1];
      if (!latest) return;
      try {
        await markThreadRead(token, threadId, latest.id);
        clearChatThreadUnread(threadId);
      } catch (err) {
        console.error("Failed to mark thread read:", err);
      }
    },
    [threadId],
  );

  const applyRealtimeMessage = useCallback(
    (message: ChatMessage) => {
      const isNew =
        !messagesRef.current.some((row) => row.id === message.id) &&
        !message.deletedAt;
      setMessages((prev) => mergeMessagesById(prev, [message], "append"));
      if (isNew) {
        void (async () => {
          const token = await getIdToken();
          if (!token) return;
          await markLatestRead(token, [message]);
        })();
        if (stickToBottomRef.current) {
          scrollToBottom(true);
        }
      }
    },
    [markLatestRead, scrollToBottom],
  );

  useChatThreadRealtime({
    threadId,
    eventId,
    enabled:
      threadFocused && authStatus === "authenticated" && eventId != null,
    getIdToken,
    onRealtimeMessage: applyRealtimeMessage,
  });

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const session = await getLastSession();
      setEventId(session?.eventId ?? null);

      const token = await getIdToken();
      if (!token) {
        setError("No session token");
        return;
      }
      const { messages: page, hasMore: more } = await listThreadMessages(
        token,
        threadId,
        { limit: 50 },
      );
      setMessages(page);
      setHasMore(more);
      stickToBottomRef.current = true;
      await markLatestRead(token, page);
    } catch (err) {
      console.error("Failed to load messages:", err);
      setError("Could not load messages");
    } finally {
      setLoading(false);
      // After layout settles on first paint.
      setTimeout(() => scrollToBottom(false), 50);
    }
  }, [threadId, markLatestRead, scrollToBottom]);

  const loadOlder = useCallback(async () => {
    const oldest = messagesRef.current[0];
    if (!oldest || !hasMore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const token = await getIdToken();
      if (!token) return;
      const { messages: page, hasMore: more } = await listThreadMessages(
        token,
        threadId,
        { limit: 50, before: oldest.id },
      );
      setMessages((prev) => mergeMessagesById(prev, page, "prepend"));
      setHasMore(more);
    } catch (err) {
      console.error("Failed to load older messages:", err);
    } finally {
      setLoadingOlder(false);
    }
  }, [hasMore, loadingOlder, threadId]);

  const pollNewer = useCallback(async () => {
    const newest = messagesRef.current[messagesRef.current.length - 1];
    try {
      const token = await getIdToken();
      if (!token) return;
      const { messages: page } = await listThreadMessages(token, threadId, {
        limit: 50,
        ...(newest ? { after: newest.id } : {}),
      });
      if (page.length === 0) return;
      setMessages((prev) => {
        const next = mergeMessagesById(prev, page, "append");
        void markLatestRead(token, next);
        return next;
      });
      if (stickToBottomRef.current) {
        scrollToBottom(true);
      }
    } catch (err) {
      console.error("Failed to poll messages:", err);
    }
  }, [threadId, markLatestRead, scrollToBottom]);

  useFocusEffect(
    useCallback(() => {
      if (authStatus !== "authenticated") return;
      setThreadFocused(true);
      setOpenChatThreadId(threadId);
      clearChatThreadUnread(threadId);
      void loadInitial();
      const timer = setInterval(() => {
        void pollNewer();
      }, POLL_MS);
      return () => {
        setThreadFocused(false);
        setOpenChatThreadId(null);
        clearInterval(timer);
      };
    }, [authStatus, threadId, loadInitial, pollNewer]),
  );

  const cancelEdit = useCallback(() => {
    setEditingMessageId(null);
    setDraft("");
  }, []);

  const onSend = useCallback(async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) {
        setError("No session token");
        return;
      }
      if (editingMessageId) {
        const { message } = await updateThreadMessage(
          token,
          threadId,
          editingMessageId,
          body,
        );
        setMessages((prev) => mergeMessagesById(prev, [message], "append"));
        setEditingMessageId(null);
        setDraft("");
      } else {
        const { message } = await createThreadMessage(token, threadId, body);
        setDraft("");
        setMessages((prev) => mergeMessagesById(prev, [message], "append"));
        stickToBottomRef.current = true;
        await markLatestRead(token, [message]);
        scrollToBottom(true);
      }
    } catch (err) {
      console.error("Failed to send/update message:", err);
      setError(
        editingMessageId ? "Could not update message" : "Could not send message",
      );
    } finally {
      setSending(false);
    }
  }, [
    draft,
    sending,
    threadId,
    editingMessageId,
    markLatestRead,
    scrollToBottom,
  ]);

  const onDeleteMessage = useCallback(
    async (messageId: string) => {
      setError(null);
      try {
        const token = await getIdToken();
        if (!token) {
          setError("No session token");
          return;
        }
        const { message } = await deleteThreadMessage(
          token,
          threadId,
          messageId,
        );
        setMessages((prev) => mergeMessagesById(prev, [message], "append"));
        if (editingMessageId === messageId) {
          cancelEdit();
        }
      } catch (err) {
        console.error("Failed to delete message:", err);
        setError("Could not delete message");
      }
    },
    [cancelEdit, editingMessageId, threadId],
  );

  const actionMine = actionMessage?.senderId === myUserId;

  if (authStatus === "idle" || authStatus === "loading") {
    return <LoadingScreen message="Checking session…" />;
  }

  if (loading && messages.length === 0) {
    return <LoadingScreen message="Loading messages…" />;
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
    >
      <Box flex={1} bg={bg} style={{ paddingTop: insets.top }}>
        <View style={styles.topRow}>
          <ScreenBackButton />
          <Text
            fontSize="xl"
            fontWeight="700"
            color={text}
            numberOfLines={1}
            style={styles.topTitle}
          >
            {threadTitle}
          </Text>
        </View>

        {error ? (
          <Box px={4} py={2}>
            <Text fontSize="sm" color={muted}>
              {error}
            </Text>
          </Box>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingVertical: 12,
            flexGrow: 1,
            justifyContent: messages.length === 0 ? "center" : "flex-end",
          }}
          onContentSizeChange={() => {
            if (stickToBottomRef.current) {
              listRef.current?.scrollToEnd({ animated: false });
            }
          }}
          onScroll={(event) => {
            const { layoutMeasurement, contentOffset, contentSize } =
              event.nativeEvent;
            const distanceFromBottom =
              contentSize.height -
              (contentOffset.y + layoutMeasurement.height);
            stickToBottomRef.current = distanceFromBottom < 80;
          }}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={loadingOlder}
              onRefresh={() => void loadOlder()}
            />
          }
          ListEmptyComponent={
            <Text fontSize="sm" color={muted} textAlign="center">
              No messages yet. Say hello.
            </Text>
          }
          renderItem={({ item, index }) => {
            const mine = item.senderId === myUserId;
            const prev = index > 0 ? messages[index - 1] : null;
            const next = index < messages.length - 1 ? messages[index + 1] : null;
            const showSenderName =
              !mine && (!prev || prev.senderId !== item.senderId);
            const showAvatar =
              !mine && (!next || next.senderId !== item.senderId);
            const label = senderLabel(item);
            const clusteredWithPrev =
              Boolean(prev) && prev!.senderId === item.senderId;

            return (
              <HStack
                justifyContent={mine ? "flex-end" : "flex-start"}
                alignItems="flex-end"
                space={2}
                mb={clusteredWithPrev ? 0.5 : 2}
                mt={showSenderName ? 1 : 0}
              >
                {!mine ? (
                  <Box w={7} alignItems="center" justifyContent="flex-end">
                    {showAvatar ? (
                      <UserAvatar
                        name={label}
                        imageUri={item.senderAvatarUrl}
                        size={28}
                      />
                    ) : null}
                  </Box>
                ) : null}
                <VStack
                  maxW="78%"
                  alignItems={mine ? "flex-end" : "flex-start"}
                  space={0.5}
                >
                  {showSenderName ? (
                    <Text fontSize="xs" color={muted} px={1}>
                      {label}
                    </Text>
                  ) : null}
                  <Pressable
                    onLongPress={() => setActionMessage(item)}
                    delayLongPress={350}
                    style={({ pressed }) => {
                      const active =
                        pressed ||
                        actionMessage?.id === item.id ||
                        editingMessageId === item.id;
                      return { opacity: active ? 0.55 : 1 };
                    }}
                  >
                    <Box
                      bg={mine ? primary : surface}
                      borderWidth={mine ? 0 : 1}
                      borderColor={border}
                      borderRadius="lg"
                      px={3}
                      py={2}
                    >
                      <Text fontSize="md" color={mine ? "white" : text}>
                        {item.body}
                      </Text>
                      <Text
                        fontSize="2xs"
                        color={mine ? "white" : muted}
                        opacity={0.8}
                        mt={1}
                        textAlign="right"
                      >
                        {item.editedAt ? "Edited · " : ""}
                        {formatTime(item.createdAt)}
                      </Text>
                    </Box>
                  </Pressable>
                </VStack>
              </HStack>
            );
          }}
        />

        {editingMessageId ? (
          <HStack
            px={3}
            pt={2}
            alignItems="center"
            justifyContent="space-between"
            borderTopWidth={1}
            borderTopColor={border}
            bg={surface}
          >
            <Text fontSize="xs" color={muted}>
              Editing message
            </Text>
            <BaseButton
              title="Cancel"
              variety="tertiary"
              size="sm"
              btnWidth="auto"
              onPress={cancelEdit}
            />
          </HStack>
        ) : null}

        <HStack
          px={3}
          py={3}
          space={2}
          alignItems="flex-end"
          borderTopWidth={editingMessageId ? 0 : 1}
          borderTopColor={border}
          bg={surface}
        >
          <Box flex={1}>
            <BaseInput
              value={draft}
              onChangeText={setDraft}
              placeholder={editingMessageId ? "Edit message" : "Message"}
              returnKeyType="send"
              onSubmitEditing={() => void onSend()}
              blurOnSubmit={false}
            />
          </Box>
          <BaseButton
            title={sending ? "…" : editingMessageId ? "Save" : "Send"}
            variety="primary"
            btnWidth="auto"
            isDisabled={sending || !draft.trim()}
            onPress={() => void onSend()}
          />
        </HStack>
      </Box>

      <BaseBottomSheet
        isOpen={actionMessage != null}
        onClose={() => setActionMessage(null)}
        title="Message"
        items={[
          {
            key: "copy",
            label: "Copy",
            onPress: () => {
              if (actionMessage?.body) {
                void Clipboard.setStringAsync(actionMessage.body);
              }
            },
          },
          ...(actionMine
            ? [
                {
                  key: "edit",
                  label: "Edit",
                  onPress: () => {
                    if (!actionMessage) return;
                    setEditingMessageId(actionMessage.id);
                    setDraft(actionMessage.body);
                  },
                },
                {
                  key: "delete",
                  label: "Delete",
                  destructive: true,
                  onPress: () => {
                    if (!actionMessage) return;
                    void onDeleteMessage(actionMessage.id);
                  },
                },
              ]
            : []),
        ]}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingBottom: 8,
    gap: 4,
  },
  topTitle: {
    flex: 1,
    paddingTop: 2,
  },
});
