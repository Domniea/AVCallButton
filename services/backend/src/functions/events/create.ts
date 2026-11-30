import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { prisma } from "../lib/prisma";
import { EventStatus } from "../lib/prismaClient";
import { authorize } from "../lib/authorization";
import { addUserToEventGroupThread } from "../lib/chat/threads";
import { badRequest, forbidden, serverError } from "../lib/responses";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    const workspaceId = event.pathParameters?.workspaceId;
    if (!workspaceId) {
      return badRequest("Missing workspaceId");
    }

    const callerMembership = await authorize(
      userId,
      workspaceId,
      "event:create",
    );

    if (!event.body) {
      return badRequest("Missing request body");
    }

    const { name, location, venue, startTime, endTime } = JSON.parse(
      event.body,
    );

    if (
      !name ||
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 100
    ) {
      return badRequest("Invalid event name");
    }

    let parsedStart: Date | null = null;
    let parsedEnd: Date | null = null;
    if (startTime != null && startTime !== "") {
      if (typeof startTime !== "string") {
        return badRequest("startTime must be an ISO date string");
      }
      parsedStart = new Date(startTime);
      if (Number.isNaN(parsedStart.getTime())) {
        return badRequest("Invalid startTime");
      }
    }
    if (endTime != null && endTime !== "") {
      if (typeof endTime !== "string") {
        return badRequest("endTime must be an ISO date string");
      }
      parsedEnd = new Date(endTime);
      if (Number.isNaN(parsedEnd.getTime())) {
        return badRequest("Invalid endTime");
      }
    }
    if (parsedStart && parsedEnd && parsedEnd.getTime() < parsedStart.getTime()) {
      return badRequest("endTime must be after startTime");
    }

    const created = await prisma.$transaction(async (tx) => {
      const newEvent = await tx.event.create({
        data: {
          name: name.trim(),
          status: EventStatus.DRAFT,
          location: location ?? null,
          venue: venue ?? null,
          startTime: parsedStart,
          endTime: parsedEnd,
          workspaceId,
        },
      });

      const rank = callerMembership.workspaceRole.rank;
      await tx.eventAssignment.create({
        data: {
          eventId: newEvent.id,
          membershipId: callerMembership.id,
          workspaceRoleId: callerMembership.workspaceRoleId,
          eventRank: rank,
          assignedBy: userId,
        },
      });

      await addUserToEventGroupThread(tx, {
        workspaceId,
        eventId: newEvent.id,
        userId,
      });

      return newEvent;
    });

    return {
      statusCode: 201,
      body: JSON.stringify({ event: created }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_AUTHORIZED") {
        return forbidden("Not a member of this workspace");
      }
      if (error.message === "FORBIDDEN") {
        return forbidden("Insufficient permissions");
      }
    }
    console.error("Failed to create event:", error);
    return serverError("Failed to create event");
  }
};
