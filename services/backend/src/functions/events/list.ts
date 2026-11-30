import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { prisma } from "../lib/prisma";
import { authorize } from "../lib/authorization";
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

    await authorize(userId, workspaceId, "event:view");

    const events = await prisma.event.findMany({
      where: { workspaceId },
      include: {
        zones: {
          include: { _count: { select: { coverage: true } } },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        },
        rooms: {
          include: {
            zone: true,
            _count: { select: { coverage: true } },
          },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return {
      statusCode: 200,
      body: JSON.stringify({
        events: events.map((ev) => ({
          ...ev,
          zones: ev.zones.map(({ _count, ...zone }) => ({
            ...zone,
            coverageCount: _count.coverage,
          })),
          rooms: ev.rooms.map(({ _count, ...room }) => ({
            ...room,
            coverageCount: _count.coverage,
          })),
        })),
      }),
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
    console.error("Failed to list events:", error);
    return serverError("Failed to list events");
  }
};
