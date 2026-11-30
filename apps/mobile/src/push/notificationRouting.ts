import * as Notifications from "expo-notifications";

import {
  navigateToAlertRoom,
  navigateToChatThread,
} from "../navigation/navigationRef";

type AlertPushData = {
  type: "alert";
  workspaceId: string;
  eventId: string;
  roomId: string;
  alertId?: string;
};

type ChatPushData = {
  type: "chat";
  threadId: string;
  title?: string;
  workspaceId?: string;
  eventId?: string;
};

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readAlertData(data: unknown): AlertPushData | null {
  if (typeof data !== "object" || data === null) return null;
  const row = data as Record<string, unknown>;

  // Prefer explicit type; also accept legacy alert payloads (alertId + roomId).
  const looksLikeAlert =
    row.type === "alert" ||
    (row.type == null &&
      asString(row.alertId) != null &&
      asString(row.roomId) != null);

  if (!looksLikeAlert) return null;

  const workspaceId = asString(row.workspaceId);
  const eventId = asString(row.eventId);
  const roomId = asString(row.roomId);
  if (!workspaceId || !eventId || !roomId) return null;

  return {
    type: "alert",
    workspaceId,
    eventId,
    roomId,
    alertId: asString(row.alertId),
  };
}

function readChatData(data: unknown): ChatPushData | null {
  if (typeof data !== "object" || data === null) return null;
  const row = data as Record<string, unknown>;
  if (row.type !== "chat") return null;
  const threadId = asString(row.threadId);
  if (!threadId) return null;
  return {
    type: "chat",
    threadId,
    title: asString(row.title),
    workspaceId: asString(row.workspaceId),
    eventId: asString(row.eventId),
  };
}

function openFromData(data: unknown) {
  const alert = readAlertData(data);
  if (alert) {
    navigateToAlertRoom({
      workspaceId: alert.workspaceId,
      eventId: alert.eventId,
      roomId: alert.roomId,
    });
    return;
  }

  const chat = readChatData(data);
  if (chat) {
    navigateToChatThread({
      threadId: chat.threadId,
      title: chat.title,
      workspaceId: chat.workspaceId,
      eventId: chat.eventId,
    });
  }
}

/**
 * Wire notification taps (foreground listener + cold-start last response)
 * to alert room detail or chat thread.
 */
export function subscribeNotificationResponses(): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      openFromData(response.notification.request.content.data);
    },
  );

  void Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      if (!response) return;
      openFromData(response.notification.request.content.data);
    })
    .catch((err) => {
      console.error("Failed to read last notification response:", err);
    });

  return () => {
    if (sub && typeof sub.remove === "function") sub.remove();
  };
}

/** @deprecated Use subscribeNotificationResponses */
export const subscribeChatNotificationResponses = subscribeNotificationResponses;
