import { createNavigationContainerRef } from "@react-navigation/native";

import { setLastSession } from "../lib/lastSession";
import type { MainStackParamList } from "./types";

export const navigationRef =
  createNavigationContainerRef<MainStackParamList>();

/** Retry until the root container is mounted (cold-start notification taps). */
export function whenNavigationReady(
  fn: () => void,
  attempts = 50,
  delayMs = 100,
): void {
  if (navigationRef.isReady()) {
    fn();
    return;
  }
  if (attempts <= 0) {
    console.warn("Navigation not ready for deep link");
    return;
  }
  setTimeout(() => whenNavigationReady(fn, attempts - 1, delayMs), delayMs);
}

export function navigateToChatThread(params: {
  threadId: string;
  title?: string;
  workspaceId?: string;
  eventId?: string;
}) {
  whenNavigationReady(() => {
    if (params.workspaceId && params.eventId) {
      void setLastSession(params.workspaceId, params.eventId).catch((err) => {
        console.error("Failed to persist session from chat push:", err);
      });
    }
    navigationRef.navigate("MainTabs", {
      screen: "chat",
      params: {
        screen: "chatThread",
        params: {
          threadId: params.threadId,
          title: params.title,
        },
      },
    });
  });
}

/** Open Alerts → room detail for an alert / backup push. */
export function navigateToAlertRoom(params: {
  workspaceId: string;
  eventId: string;
  roomId: string;
}) {
  whenNavigationReady(() => {
    void setLastSession(params.workspaceId, params.eventId).catch((err) => {
      console.error("Failed to persist session from alert push:", err);
    });
    navigationRef.navigate("MainTabs", {
      screen: "alerts",
      params: {
        screen: "roomDetail",
        params: {
          workspaceId: params.workspaceId,
          eventId: params.eventId,
          roomId: params.roomId,
        },
      },
    });
  });
}
