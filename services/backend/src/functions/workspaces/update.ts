import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { authorize } from "../lib/authorization";
import { prisma } from "../lib/prisma";
import {
  badRequest,
  forbidden,
  methodNotAllowed,
  serverError,
} from "../lib/responses";
import { workspaceRoleFields } from "../lib/mappers/role";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    if (event.requestContext.http.method !== "PATCH") {
      return methodNotAllowed("Use PATCH");
    }

    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    const workspaceId = event.pathParameters?.workspaceId;
    if (!workspaceId) {
      return badRequest("Missing workspaceId");
    }

    if (!event.body) {
      return badRequest("Missing request body");
    }

    const body = JSON.parse(event.body) as { name?: unknown };
    if (
      !body.name ||
      typeof body.name !== "string" ||
      body.name.trim().length < 2 ||
      body.name.trim().length > 100
    ) {
      return badRequest("name must be 2–100 characters");
    }
    const name = body.name.trim();

    const membership = await authorize(userId, workspaceId, "workspace:update");

    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: { _count: { select: { events: true } } },
    });
    if (!workspace) {
      return badRequest("Workspace not found");
    }
    if (workspace.type !== "org") {
      return forbidden("Only organization workspaces can be renamed");
    }

    const updated = await prisma.workspace.update({
      where: { id: workspaceId },
      data: { name },
      include: { _count: { select: { events: true } } },
    });

    return {
      statusCode: 200,
      body: JSON.stringify({
        workspace: {
          workspaceId: updated.id,
          name: updated.name,
          type: updated.type,
          createdAt: updated.createdAt,
          eventCount: updated._count.events,
          ...workspaceRoleFields(membership.workspaceRole),
        },
      }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_AUTHORIZED") {
        return forbidden("Not a member of this workspace");
      }
      if (error.message === "FORBIDDEN") {
        return forbidden("Manager or owner required");
      }
    }
    console.error("Failed to update workspace:", error);
    return serverError("Failed to update workspace");
  }
};
