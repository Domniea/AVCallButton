import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { prisma } from "../lib/prisma";
import { EventStatus } from "../lib/prismaClient";
import { authorize } from "../lib/authorization";
import {
  badRequest,
  forbidden,
  methodNotAllowed,
  notFound,
  serverError,
} from "../lib/responses";

function parseOptionalDate(
  value: unknown,
  field: string,
): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new Error(`INVALID_${field}`);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`INVALID_${field}`);
  }
  return date;
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    if (event.requestContext.http.method !== "PATCH") {
      return methodNotAllowed("Use PATCH");
    }

    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    const eventId = event.pathParameters?.eventId;
    if (!eventId) {
      return badRequest("Missing eventId");
    }

    if (!event.body) {
      return badRequest("Missing request body");
    }

    const existing = await prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!existing) {
      return notFound("Event not found");
    }

    await authorize(userId, existing.workspaceId, "event:update");

    // Details stay editable only while the show is still in Setup (DRAFT).
    if (existing.status !== EventStatus.DRAFT) {
      return forbidden(
        "Event details can only be edited while the show is in Setup",
      );
    }

    const body = JSON.parse(event.body) as {
      name?: unknown;
      location?: unknown;
      venue?: unknown;
      startTime?: unknown;
      endTime?: unknown;
    };

    const data: {
      name?: string;
      location?: string | null;
      venue?: string | null;
      startTime?: Date | null;
      endTime?: Date | null;
    } = {};

    if (body.name !== undefined) {
      if (
        typeof body.name !== "string" ||
        body.name.trim().length < 2 ||
        body.name.trim().length > 100
      ) {
        return badRequest("name must be 2–100 characters");
      }
      data.name = body.name.trim();
    }

    if (body.location !== undefined) {
      if (body.location !== null && typeof body.location !== "string") {
        return badRequest("Invalid location");
      }
      data.location =
        typeof body.location === "string" ? body.location.trim() || null : null;
    }

    if (body.venue !== undefined) {
      if (body.venue !== null && typeof body.venue !== "string") {
        return badRequest("Invalid venue");
      }
      data.venue =
        typeof body.venue === "string" ? body.venue.trim() || null : null;
    }

    try {
      const startTime = parseOptionalDate(body.startTime, "startTime");
      const endTime = parseOptionalDate(body.endTime, "endTime");
      if (startTime !== undefined) data.startTime = startTime;
      if (endTime !== undefined) data.endTime = endTime;
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("INVALID_")) {
        return badRequest("startTime and endTime must be ISO date strings");
      }
      throw err;
    }

    const nextStart =
      data.startTime !== undefined ? data.startTime : existing.startTime;
    const nextEnd = data.endTime !== undefined ? data.endTime : existing.endTime;
    if (nextStart && nextEnd && nextEnd.getTime() < nextStart.getTime()) {
      return badRequest("endTime must be after startTime");
    }

    if (Object.keys(data).length === 0) {
      return badRequest("No fields to update");
    }

    const updated = await prisma.event.update({
      where: { id: eventId },
      data,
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
    console.error("Failed to update event:", error);
    return serverError("Failed to update event");
  }
};
