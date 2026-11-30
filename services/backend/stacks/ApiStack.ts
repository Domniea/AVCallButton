import { StackContext, Api, use } from "sst/constructs";
import { PRISMA_FUNCTION_DEFAULTS } from "./prismaLambda";
import { StorageStack } from "./StorageStack";

const COGNITO_REGION = "us-east-1";
const COGNITO_USER_POOL_ID = "us-east-1_9uafTDTow";
const COGNITO_CLIENT_ID = "48h1itjn5g18fjbsap0cnqrr08";
const APP_URL = "https://av-call-button-web.vercel.app";

export function ApiStack({ stack }: StackContext) {
  const { uploads, generated } = use(StorageStack);

  const api = new Api(stack, "Api", {
    cors: {
      allowHeaders: ["Authorization", "Content-Type"],
      allowMethods: ["GET", "POST", "DELETE", "PATCH", "OPTIONS"],
      allowOrigins: [
        "http://localhost:3000",
        "https://av-call-button-web.vercel.app",
      ],
    },

    authorizers: {
      jwt: {
        type: "jwt",
        jwt: {
          issuer: `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/${COGNITO_USER_POOL_ID}`,
          audience: [COGNITO_CLIENT_ID],
        },
      },
    },

    defaults: {
      authorizer: "jwt",
      function: {
        environment: {
          COGNITO_REGION,
          COGNITO_USER_POOL_ID,
          COGNITO_CLIENT_ID,
          DATABASE_URL: process.env.DATABASE_URL!,
          VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY ?? "",
          VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY ?? "",
          VAPID_SUBJECT:
            process.env.VAPID_SUBJECT ?? "mailto:domniea@gmail.com",
          ABLY_API_KEY: process.env.ABLY_API_KEY ?? "",
          SES_FROM_EMAIL: "domniea@gmail.com",
          APP_URL,
          UPLOADS_BUCKET_NAME: uploads.bucketName,
          GENERATED_BUCKET_NAME: generated.bucketName,
        },
        ...PRISMA_FUNCTION_DEFAULTS,
      },
    },

    routes: {
      // Auth
      "GET /me": "src/functions/me/index.handler",
      "PUT /me": "src/functions/me/index.handler",
      "POST /me/avatar": "src/functions/me/avatar.handler",
      "POST /me/avatar/complete": "src/functions/me/avatar.handler",
      "DELETE /account": "src/functions/account/delete.handler",

      // Me (crew / self-scoped)
      "GET /me/workspaces/{workspaceId}/events":
        "src/functions/me/workspaces/events/list.handler",
      "GET /me/events/{eventId}": "src/functions/me/events/detail.handler",
      "GET /me/events/{eventId}/alert-board":
        "src/functions/me/events/alertBoard.handler",
      "GET /me/events/{eventId}/alerts":
        "src/functions/me/events/alerts/list.handler",
      "GET /me/events/{eventId}/alert-push-prefs":
        "src/functions/me/events/alertPushPrefs.handler",
      "PUT /me/events/{eventId}/alert-push-prefs":
        "src/functions/me/events/alertPushPrefs.handler",
      "GET /me/events/{eventId}/rooms/{roomId}/alerts":
        "src/functions/me/events/rooms/alerts.handler",
      "POST /me/device-tokens": "src/functions/me/deviceTokens/upsert.handler",
      "DELETE /me/device-tokens/{deviceTokenId}":
        "src/functions/me/deviceTokens/delete.handler",
      "POST /me/push/test": "src/functions/me/push/test.handler",

      // Dashboard
      "GET /dashboard": "src/functions/dashboard/list.handler",

      // Workspaces
      "GET /workspaces": "src/functions/workspaces/list.handler",
      "POST /workspaces/org": "src/functions/workspaces/createOrg.handler",
      "DELETE /workspaces/{workspaceId}":
        "src/functions/workspaces/delete.handler",

      // Members
      "GET /workspaces/{workspaceId}/members":
        "src/functions/members/list.handler",
      "GET /workspaces/{workspaceId}/members/lookup":
        "src/functions/members/lookup.handler",
      "PATCH /workspaces/{workspaceId}/members/{userId}":
        "src/functions/members/updateRole.handler",
      "DELETE /workspaces/{workspaceId}/members/{userId}":
        "src/functions/members/remove.handler",

      // Events
      "GET /workspaces/{workspaceId}/events":
        "src/functions/events/list.handler",
      "POST /workspaces/{workspaceId}/events":
        "src/functions/events/create.handler",
      "DELETE /events/{eventId}": "src/functions/events/delete.handler",

      // Roster
      "GET /events/{eventId}/roster":
        "src/functions/events/roster/list.handler",
      "DELETE /events/{eventId}/roster/pending-invites/{eventInviteId}":
        "src/functions/events/roster/deletePendingInvite.handler",
      "POST /events/{eventId}/roster/assignments":
        "src/functions/events/roster/assign.handler",

      // Zones
      "GET /events/{eventId}/zones": "src/functions/events/zones/list.handler",
      "POST /events/{eventId}/zones":
        "src/functions/events/zones/create.handler",
      "PATCH /events/{eventId}/zones/{zoneId}":
        "src/functions/events/zones/update.handler",
      "DELETE /events/{eventId}/zones/{zoneId}":
        "src/functions/events/zones/delete.handler",

      // Zone coverage
      "GET /events/{eventId}/zones/{zoneId}/coverage":
        "src/functions/events/zones/coverage/list.handler",
      "POST /events/{eventId}/zones/{zoneId}/coverage":
        "src/functions/events/zones/coverage/create.handler",
      "DELETE /events/{eventId}/zones/{zoneId}/coverage/{membershipId}":
        "src/functions/events/zones/coverage/delete.handler",

      // Rooms
      "GET /events/{eventId}/rooms": "src/functions/events/rooms/list.handler",
      "POST /events/{eventId}/rooms":
        "src/functions/events/rooms/create.handler",
      "PATCH /events/{eventId}/rooms/{roomId}":
        "src/functions/events/rooms/update.handler",
      "DELETE /events/{eventId}/rooms/{roomId}":
        "src/functions/events/rooms/delete.handler",

      // Room files
      "GET /events/{eventId}/rooms/{roomId}/files":
        "src/functions/events/rooms/files/list.handler",
      "POST /events/{eventId}/rooms/{roomId}/files":
        "src/functions/events/rooms/files/create.handler",
      "GET /events/{eventId}/rooms/{roomId}/files/{fileId}/download":
        "src/functions/events/rooms/files/download.handler",
      "POST /events/{eventId}/rooms/{roomId}/files/{fileId}/complete":
        "src/functions/events/rooms/files/complete.handler",

      // Room coverage
      "GET /events/{eventId}/rooms/{roomId}/coverage":
        "src/functions/events/rooms/coverage/list.handler",
      "POST /events/{eventId}/rooms/{roomId}/coverage":
        "src/functions/events/rooms/coverage/create.handler",
      "DELETE /events/{eventId}/rooms/{roomId}/coverage/{membershipId}":
        "src/functions/events/rooms/coverage/delete.handler",

      // Alerts (crew)
      "POST /events/{eventId}/alerts/{alertId}/resolve":
        "src/functions/events/alerts/resolve.handler",
      "POST /events/{eventId}/alerts/{alertId}/claim":
        "src/functions/events/alerts/claim.handler",
      "POST /events/{eventId}/alerts/{alertId}/request-backup":
        "src/functions/events/alerts/requestBackup.handler",

      // Invites
      "POST /workspaces/{workspaceId}/invites":
        "src/functions/invites/create.handler",
      "GET /workspaces/{workspaceId}/invites":
        "src/functions/invites/list.handler",
      "POST /invites/accept": "src/functions/invites/accept.handler",
      "PATCH /workspaces/{workspaceId}/invites/{inviteId}/revoke":
        "src/functions/invites/revoke.handler",

      // Chat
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

      // Public (no auth) — guest QR call flow
      "GET /public/call/{callToken}/meta": {
        function: "src/functions/public/call/getQRMeta.handler",
        authorizer: "none",
      },
      "POST /public/call/{callToken}/alerts": {
        function: "src/functions/public/call/createAlert.handler",
        authorizer: "none",
      },
    },
  });

  api.attachPermissions([
    "ses:SendEmail",
    "ses:SendRawEmail",
    "cognito-idp:AdminDeleteUser",
    "cognito-idp:AdminGetUser",
    uploads,
    generated,
  ]);
  stack.addOutputs({
    ApiEndpoint: api.url,
  });

  return { api };
}
