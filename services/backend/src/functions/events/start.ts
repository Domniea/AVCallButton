import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { authorize } from "../lib/authorization";
import { planEventStatusTransition } from "../lib/events/transitionStatus";
import { prisma } from "../lib/prisma";
import {
  badRequest,
  conflict,
  forbidden,
  methodNotAllowed,
  notFound,
  serverError,
} from "../lib/responses";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    if (event.requestContext.http.method !== "POST") {
      return methodNotAllowed("Use POST");
    }

    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    const eventId = event.pathParameters?.eventId;
    if (!eventId) {
      return badRequest("Missing eventId");
    }

    const existing = await prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!existing) {
      return notFound("Event not found");
    }

    await authorize(userId, existing.workspaceId, "event:update");

    const planned = planEventStatusTransition(existing, "start");
    if (!planned.ok) {
      return planned.conflict
        ? conflict(planned.error)
        : badRequest(planned.error);
    }

    const updated = await prisma.event.update({
      where: { id: eventId },
      data: planned.data,
    });

    return {
      statusCode: 200,
      body: JSON.stringify({ event: updated }),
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
    console.error("Failed to start event:", error);
    return serverError("Failed to start event");
  }
};
