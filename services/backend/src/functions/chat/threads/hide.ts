import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { hideDmThreadForUser } from "../../lib/chat/hide";
import { prisma } from "../../lib/prisma";
import {
  badRequest,
  forbidden,
  serverError,
} from "../../lib/responses";

/**
 * Hide a DM from the caller's inbox (history kept).
 * Cleared when they reopen the DM or anyone sends a new message.
 */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    const threadId = event.pathParameters?.threadId;
    if (!threadId) return badRequest("Missing threadId");

    await hideDmThreadForUser(prisma, { threadId, userId });

    return {
      statusCode: 200,
      body: JSON.stringify({ threadId, hidden: true }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_THREAD_MEMBER") {
        return forbidden("Not a member of this thread");
      }
      if (error.message === "NOT_DM_THREAD") {
        return badRequest("Only direct messages can be hidden");
      }
    }
    console.error("Failed to hide chat thread:", error);
    return serverError("Failed to hide chat thread");
  }
};
