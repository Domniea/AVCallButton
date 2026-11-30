import { StackContext, use } from "sst/constructs";
import { ApiStack } from "./ApiStack";
import { attachApiRoutePermissions } from "./apiShared";
import { StorageStack } from "./StorageStack";

/**
 * Chat inbox / DMs / thread messages — same HTTP API as ApiStack.
 * Kept separate so ApiStack stays under CloudFormation's 500-resource limit.
 */
export function ApiChatStack({ stack }: StackContext) {
  const { api } = use(ApiStack);
  const { uploads, generated } = use(StorageStack);

  api.addRoutes(stack, {
    "GET /chat/inbox": "src/functions/chat/inbox.handler",
    "POST /chat/dms": "src/functions/chat/dms/create.handler",
    "POST /chat/ably-token": "src/functions/chat/ably-token.handler",
    "GET /chat/threads/{threadId}/messages":
      "src/functions/chat/threads/messages/list.handler",
    "POST /chat/threads/{threadId}/messages":
      "src/functions/chat/threads/messages/create.handler",
    "PATCH /chat/threads/{threadId}/messages/{messageId}":
      "src/functions/chat/threads/messages/update.handler",
    "DELETE /chat/threads/{threadId}/messages/{messageId}":
      "src/functions/chat/threads/messages/delete.handler",
    "POST /chat/threads/{threadId}/read":
      "src/functions/chat/threads/read.handler",
    "POST /chat/threads/{threadId}/hide":
      "src/functions/chat/threads/hide.handler",
  });

  attachApiRoutePermissions(api, { uploads, generated });
}
