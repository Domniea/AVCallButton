import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { MembershipStatus } from "../lib/prismaClient";
import { prisma } from "../lib/prisma";
import { authorize } from "../lib/authorization";
import { membershipToApi } from "../lib/mappers/member";
import { badRequest, forbidden, serverError } from "../lib/responses";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    const workspaceId = event.pathParameters?.workspaceId;
    if (!workspaceId) return badRequest("Missing workspaceId");

    await authorize(userId, workspaceId, "workspace:viewMembers");

    const members = await prisma.membership.findMany({
      where: { workspaceId, status: MembershipStatus.ACTIVE },
      include: { workspaceRole: true },
      orderBy: { joinedAt: "asc" },
    });

    const profiles = await prisma.userProfile.findMany({
      where: { userId: { in: members.map((m) => m.userId) } },
      select: { userId: true, displayName: true },
    });
    const displayNameByUserId = new Map(
      profiles.map((p) => [p.userId, p.displayName] as const),
    );

    return {
      statusCode: 200,
      body: JSON.stringify({
        members: members.map((m) =>
          membershipToApi(m, {
            displayName: displayNameByUserId.get(m.userId) ?? null,
          }),
        ),
      }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_AUTHORIZED")
        return forbidden("Not a member of this workspace");
      if (error.message === "FORBIDDEN")
        return forbidden("Insufficient permissions");
    }
    console.error("Failed to list members:", error);
    return serverError("Failed to list members");
  }
};
