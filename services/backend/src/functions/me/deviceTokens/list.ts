import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { prisma } from "../../lib/prisma";
import { serverError, unauthorized } from "../../lib/responses";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer?.jwt?.claims;
    if (!claims?.sub) return unauthorized("Unauthorized");
    const userId = claims.sub as string;

    const rows = await prisma.deviceToken.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        platform: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceTokens: rows.map((row) => ({
          id: row.id,
          platform: row.platform,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
        })),
      }),
    };
  } catch (error) {
    console.error("Failed to list device tokens:", error);
    return serverError("Failed to list devices");
  }
};
