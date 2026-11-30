import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import type { AlertPriority as AlertPriorityType } from "@prisma/client";

import { publishAlertBoardInvalidated } from "../../lib/alerts/ably";
import { createRoomAlert } from "../../lib/alerts/createRoomAlert";
import {
  filterLeadMutedRecipients,
  getLeadAlertMutedUserIds,
} from "../../lib/alerts/leadAlertMute";
import { isEventAcceptingCalls } from "../../lib/events/eventCallStatus";
import { prisma } from "../../lib/prisma";
import { AlertPriority } from "../../lib/prismaClient";
import { notifyUsers } from "../../lib/push/notifyUsers";
import { resolveAlertRecipients } from "../../lib/resolvers/alerts/resolveAlertRecipients";
import {
  badRequest,
  forbidden,
  notFound,
  serverError,
  tooManyRequests,
} from "../../lib/responses";

const RATE_LIMIT_MAX = 3;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MESSAGE_MAX_LENGTH = 500;

/** Public QR paths — stored on Alert.requesterType for metrics / crew copy. */
const REQUESTER_TYPES = ["PRESENTER", "ATTENDEE"] as const;
type RequesterType = (typeof REQUESTER_TYPES)[number];

function parseMessage(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > MESSAGE_MAX_LENGTH) return null;
  return trimmed;
}

/** Defaults to HIGH so existing single-button clients keep current urgency. */
function parsePriority(value: unknown): AlertPriorityType | null {
  if (value === undefined || value === null || value === "") {
    return AlertPriority.HIGH;
  }
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  if (normalized === AlertPriority.HIGH) return AlertPriority.HIGH;
  if (normalized === AlertPriority.MEDIUM) return AlertPriority.MEDIUM;
  return null;
}

/** Optional; omit/null keeps legacy rows unlabeled. */
function parseRequesterType(value: unknown): RequesterType | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toUpperCase();
  if ((REQUESTER_TYPES as readonly string[]).includes(normalized)) {
    return normalized as RequesterType;
  }
  return undefined;
}

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  try {
    const callToken = event.pathParameters?.callToken?.trim();
    if (!callToken) return badRequest("Missing call token");
    if (!event.body) return badRequest("Missing request body");

    let requestBody: unknown;
    try {
      requestBody = JSON.parse(event.body);
    } catch {
      return badRequest("Invalid JSON");
    }
    if (typeof requestBody !== "object" || requestBody === null) {
      return badRequest("Invalid body");
    }

    const body = requestBody as Record<string, unknown>;
    const message = parseMessage(body.message);
    if (body.message != null && body.message !== "" && message === null) {
      return badRequest("Invalid message");
    }

    const priority = parsePriority(body.priority);
    if (priority === null) {
      return badRequest("Invalid priority");
    }

    const requesterType = parseRequesterType(body.requesterType);
    if (requesterType === undefined) {
      return badRequest("Invalid requesterType");
    }

    const room = await prisma.eventRoom.findUnique({
      where: { callToken },
      select: {
        id: true,
        name: true,
        eventId: true,
        zoneId: true,
        event: {
          select: { status: true, endTime: true, workspaceId: true },
        },
      },
    });

    if (!room) return notFound("Call link not found");
    if (!isEventAcceptingCalls(room.event)) {
      return forbidden("This event is not accepting calls");
    }

    const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);
    const recentCount = await prisma.alert.count({
      where: { roomId: room.id, createdAt: { gte: since } },
    });
    if (recentCount >= RATE_LIMIT_MAX) {
      return tooManyRequests("Too many help requests. Please wait a moment.");
    }

    const { alert, projection } = await createRoomAlert({
      eventId: room.eventId,
      roomId: room.id,
      priority,
      message,
      requesterType,
    });

    await publishAlertBoardInvalidated({
      eventId: room.eventId,
      roomId: room.id,
      alertId: alert.id,
      action: "created",
      updatedAt: new Date().toISOString(),
    });

    const recipients = await resolveAlertRecipients({
      eventId: room.eventId,
      roomId: room.id,
      zoneId: room.zoneId,
    });
    const mutedLeadIds = await getLeadAlertMutedUserIds(room.eventId);
    const notifyRecipients = filterLeadMutedRecipients(
      recipients,
      mutedLeadIds,
    );

    const userIds = [
      ...new Set(notifyRecipients.map((recipient) => recipient.userId)),
    ];
    const priorityLabel = priority === AlertPriority.HIGH ? "Urgent help" : "Help when available";
    const whoLabel =
      requesterType === "PRESENTER"
        ? "Speaker/staff"
        : requesterType === "ATTENDEE"
          ? "Attendee"
          : "Guest";
    try {
      await notifyUsers({
        userIds,
        notification: {
          title: `${priorityLabel} — ${room.name}`,
          body: message
            ? `${whoLabel}: ${message}`
            : `${whoLabel} requested help`,
          data: {
            type: "alert",
            alertId: alert.id,
            eventId: room.eventId,
            roomId: room.id,
            workspaceId: room.event.workspaceId,
            priority,
            url: `/workspace/${room.event.workspaceId}/event/${room.eventId}/room/${room.id}`,
          },
        },
      });
    } catch (error) {
      console.error("Failed to send alert push notifications:", error);
    }

    return {
      statusCode: 201,
      body: JSON.stringify({
        alertId: alert.id,
        priority: alert.priority,
        notifiedCount: notifyRecipients.length,
        room: {
          currentPriority: projection.currentPriority,
          currentAlertId: projection.currentAlertId,
          activeAlertCount: projection.activeAlertCount,
        },
      }),
    };
  } catch (error) {
    console.error("Failed to create public alert:", error);
    return serverError("Failed to send help request");
  }
};
