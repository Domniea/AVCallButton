import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { publishAlertBoardInvalidated } from "../../lib/alerts/ably";
import { formatAlert } from "../../lib/alerts/formatAlert";
import { requestAlertBackup } from "../../lib/alerts/requestAlertBackup";
import { assertRosterEntry } from "../../lib/assertRosterEntry";
import { notifyUsers } from "../../lib/push/notifyUsers";
import { badRequest, forbidden, notFound, serverError } from "../../lib/responses";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    const eventId = event.pathParameters?.eventId?.trim();
    const alertId = event.pathParameters?.alertId?.trim();
    if (!eventId) return badRequest("Missing event id");
    if (!alertId) return badRequest("Missing alert id");

    const roster = await assertRosterEntry(userId, eventId);
    const workspaceId = roster.event.workspaceId;

    const { alert, projection, notifyUserIds, roomName } =
      await requestAlertBackup({
        eventId,
        alertId,
        requestedBy: userId,
      });

    await publishAlertBoardInvalidated({
      eventId,
      roomId: alert.roomId,
      alertId: alert.id,
      action: "backup_requested",
      updatedAt: new Date().toISOString(),
    });

    if (notifyUserIds.length > 0) {
      try {
        await notifyUsers({
          userIds: notifyUserIds,
          notification: {
            title: `Backup — ${roomName}`,
            body: alert.message?.trim()
              ? `Crew needs help: ${alert.message.trim()}`
              : "A crew member requested backup on this room",
            data: {
              type: "alert",
              alertId: alert.id,
              eventId,
              roomId: alert.roomId,
              workspaceId,
              priority: alert.priority,
              action: "backup_requested",
              url: `/workspace/${workspaceId}/event/${eventId}/room/${alert.roomId}`,
            },
          },
        });
      } catch (error) {
        console.error("Failed to send backup push notifications:", error);
      }
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        alert: formatAlert(alert),
        notifiedCount: notifyUserIds.length,
        room: {
          id: alert.roomId,
          currentPriority: projection.currentPriority,
          currentAlertId: projection.currentAlertId,
          activeAlertCount: projection.activeAlertCount,
          statusUpdatedAt: projection.statusUpdatedAt?.toISOString() ?? null,
        },
      }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_ON_ROSTER") {
        return forbidden("Not on event roster");
      }
      if (error.message === "ALERT_NOT_FOUND") {
        return notFound("Alert not found");
      }
      if (error.message === "ALERT_RESOLVED") {
        return badRequest("Alert is already resolved");
      }
    }
    console.error("Failed to request alert backup:", error);
    return serverError("Failed to request backup");
  }
};
