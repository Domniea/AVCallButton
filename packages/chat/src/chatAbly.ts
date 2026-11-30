import type { ChatMessage } from "@av/store";

/** Must match backend chat Ably event names. */
export const CHAT_MESSAGE_CREATED_EVENT = "message.created";
export const CHAT_MESSAGE_UPDATED_EVENT = "message.updated";
export const CHAT_MESSAGE_DELETED_EVENT = "message.deleted";

export const CHAT_THREAD_MESSAGE_EVENTS = [
  CHAT_MESSAGE_CREATED_EVENT,
  CHAT_MESSAGE_UPDATED_EVENT,
  CHAT_MESSAGE_DELETED_EVENT,
] as const;

export function chatThreadChannelName(threadId: string): string {
  return `thread:${threadId}`;
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (typeof value !== "object" || value === null) return false;
  const msg = value as Record<string, unknown>;
  return (
    typeof msg.id === "string" &&
    typeof msg.threadId === "string" &&
    typeof msg.senderId === "string" &&
    typeof msg.body === "string" &&
    typeof msg.createdAt === "string"
  );
}

export function parseAblyMessageData(data: unknown): ChatMessage | null {
  if (isChatMessage(data)) return data;
  if (typeof data === "string") {
    try {
      const parsed: unknown = JSON.parse(data);
      return isChatMessage(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeAblyChatMessage(message: ChatMessage): ChatMessage {
  return {
    ...message,
    senderDisplayName: message.senderDisplayName ?? null,
    senderAvatarUrl: message.senderAvatarUrl ?? null,
    editedAt: message.editedAt ?? null,
    deletedAt: message.deletedAt ?? null,
  };
}
