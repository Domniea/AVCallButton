import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { publishChatMessageDeleted } from "../../../lib/chat/ably";
import { assertThreadMember } from "../../../lib/chat/assertThreadMember";
import { softDeleteThreadMessage } from "../../../lib/chat/messages";
import { chatMessageToApi } from "../../../lib/mappers/chat";
import { prisma } from "../../../lib/prisma";
import {
  badRequest,
  forbidden,
  notFound,
  serverError,
} from "../../../lib/responses";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    const threadId = event.pathParameters?.threadId;
    const messageId = event.pathParameters?.messageId;
    if (!threadId) return badRequest("Missing threadId");
    if (!messageId) return badRequest("Missing messageId");

    await assertThreadMember(userId, threadId);

    const message = await prisma.$transaction((tx) =>
      softDeleteThreadMessage(tx, {
        threadId,
        messageId,
        senderId: userId,
      }),
    );

    const apiMessage = chatMessageToApi(message);
    await publishChatMessageDeleted({
      threadId,
      message: apiMessage,
    });

    return {
      statusCode: 200,
      body: JSON.stringify({ message: apiMessage }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_THREAD_MEMBER") {
        return forbidden("Not a member of this thread");
      }
      if (error.message === "MESSAGE_NOT_FOUND") {
        return notFound("Message not found");
      }
      if (error.message === "NOT_MESSAGE_OWNER") {
        return forbidden("You can only delete your own messages");
      }
    }
    console.error("Failed to delete chat message:", error);
    return serverError("Failed to delete chat message");
  }
};
