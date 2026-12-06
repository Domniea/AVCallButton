import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { prisma } from "../../../lib/prisma";
import { authorize } from "../../../lib/authorization";
import { roomCoverageToApi } from "../../../lib/mappers/coverage";
import { badRequest, forbidden, notFound, serverError } from "../../../lib/responses";
import { displayNamesByUserIds } from "../../../lib/userDisplayNames";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;
    const eventId = event.pathParameters?.eventId;
    const roomId = event.pathParameters?.roomId;
    if (!eventId) return badRequest("Missing event id");
    if (!roomId) return badRequest("Missing room id");

    const room = await prisma.eventRoom.findFirst({
      where: { id: roomId, eventId },
      include: { event: { select: { workspaceId: true } } },
    });
    if (!room) return notFound("Room not found");

    await authorize(userId, room.event.workspaceId, "event:viewRoster");

    const coverage = await prisma.eventRoomCoverage.findMany({
      where: { roomId },
      include: {
        membership: {
          include: {
            workspaceRole: true,
          },
        },
      },
      orderBy: [{ eventRank: "desc" }, { createdAt: "asc" }],
    });

    const namesByUserId = await displayNamesByUserIds(
      prisma,
      coverage.map((row) => row.membership.userId),
    );

    return {
      statusCode: 200,
      body: JSON.stringify({
        coverage: coverage.map((row) =>
          roomCoverageToApi(
            row,
            namesByUserId.get(row.membership.userId) ?? null,
          ),
        ),
      }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_AUTHORIZED") return forbidden("Not a member of this workspace");
      if (error.message === "FORBIDDEN") return forbidden("Insufficient permissions");
    }
    console.error("Failed to list room coverage:", error);
    return serverError("Failed to list room coverage");
  }
};
