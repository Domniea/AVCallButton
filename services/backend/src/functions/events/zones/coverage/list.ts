import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { prisma } from "../../../lib/prisma";
import { authorize } from "../../../lib/authorization";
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

    const zone = await prisma.eventZone.findFirst({
      where: { id: zoneId, eventId },
      include: { event: { select: { workspaceId: true } } },
    });
    if (!zone) return notFound("Zone not found");

    await authorize(userId, zone.event.workspaceId, "event:viewRoster");

    const coverage = await prisma.eventZoneCoverage.findMany({
      where: { zoneId },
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
          zoneCoverageToApi(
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
    console.error("Failed to list zone coverage:", error);
    return serverError("Failed to list zone coverage");
  }
};
