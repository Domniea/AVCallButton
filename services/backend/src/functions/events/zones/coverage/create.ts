import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { prisma } from "../../../lib/prisma";
import { authorize } from "../../../lib/authorization";
import { addUserToZoneThread } from "../../../lib/chat/threads";
import { findEventRosterAssignment } from "../../../lib/events/eventRoster";
import { zoneCoverageToApi } from "../../../lib/mappers/coverage";
import { badRequest, forbidden, notFound, serverError } from "../../../lib/responses";
import { displayNamesByUserIds } from "../../../lib/userDisplayNames";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;
    const eventId = event.pathParameters?.eventId;
    const zoneId = event.pathParameters?.zoneId;
    if (!eventId) return badRequest("Missing event id");
    if (!zoneId) return badRequest("Missing zone id");
    if (!event.body) return badRequest("Missing request body");

    let requestBody: unknown;
    try {
      requestBody = JSON.parse(event.body);
    } catch {
      return badRequest("Invalid JSON");
    }
    if (typeof requestBody !== "object" || requestBody === null) return badRequest("Invalid body");
    const body = requestBody as Record<string, unknown>;
    const membershipId =
      typeof body.membershipId === "string" && body.membershipId.trim()
        ? body.membershipId
        : null;
    if (!membershipId) return badRequest("membershipId is required");

    const zone = await prisma.eventZone.findFirst({
      where: { id: zoneId, eventId },
      include: { event: { select: { workspaceId: true } } },
    });
    if (!zone) return notFound("Zone not found");

    await authorize(userId, zone.event.workspaceId, "event:assignStaff");

    const membership = await prisma.membership.findFirst({
      where: {
        id: membershipId,
        workspaceId: zone.event.workspaceId,
      },
      select: { id: true, userId: true },
    });
    if (!membership) return badRequest("Membership not found in event workspace");

    const rosterEntry = await findEventRosterAssignment(eventId, membershipId);
    if (!rosterEntry) {
      return badRequest("Membership is not assigned to this event");
    }

    const coverage = await prisma.$transaction(async (tx) => {
      const created = await tx.eventZoneCoverage.create({
        data: {
          zoneId,
          membershipId,
          eventRank: rosterEntry.eventRank,
          assignedBy: userId,
        },
        include: {
          membership: { include: { workspaceRole: true } },
        },
      });

      await addUserToZoneThread(tx, {
        zoneId,
        userId: membership.userId,
      });

      return created;
    });

    const namesByUserId = await displayNamesByUserIds(prisma, [
      coverage.membership.userId,
    ]);

    return {
      statusCode: 201,
      body: JSON.stringify({
        coverage: zoneCoverageToApi(
          coverage,
          namesByUserId.get(coverage.membership.userId) ?? null,
        ),
      }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_AUTHORIZED") return forbidden("Not a member of this workspace");
      if (error.message === "FORBIDDEN") return forbidden("Insufficient permissions");
      if (error.message.includes("Unique constraint failed")) {
        return badRequest("Membership already allocated to this zone");
      }
    }
    console.error("Failed to create zone coverage:", error);
    return serverError("Failed to create zone coverage");
  }
};
