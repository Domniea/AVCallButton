import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { assertWorkspaceMembership } from "../../lib/authorization";
import { prisma } from "../../lib/prisma";
import { badRequest, forbidden, serverError } from "../../lib/responses";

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

    await assertWorkspaceMembership(userId, workspaceId);

    const roles = await prisma.workspaceRole.findMany({
      where: { workspaceId },
      orderBy: { rank: "asc" },
      select: {
        uuid: true,
        rank: true,
        name: true,
        description: true,
      },
    });

    return {
      statusCode: 200,
      body: JSON.stringify({ roles }),
    };
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_AUTHORIZED") {
      return forbidden("Not a member of this workspace");
    }
    console.error("Failed to list workspace roles:", error);
    return serverError("Failed to list workspace roles");
  }
};
