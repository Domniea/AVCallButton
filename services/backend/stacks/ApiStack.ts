import { StackContext, Api, use } from "sst/constructs";
import {
  COGNITO_CLIENT_ID,
  COGNITO_REGION,
  COGNITO_USER_POOL_ID,
  apiCors,
  apiFunctionDefaults,
  attachApiRoutePermissions,
} from "./apiShared";
import { StorageStack } from "./StorageStack";

/**
 * HTTP API + core account / workspace / event / invite routes.
 * Rooms/zones/files and chat live in sibling stacks (CloudFormation 500-resource cap).
 */
export function ApiStack({ stack, app }: StackContext) {
  const { uploads, generated } = use(StorageStack);

  const api = new Api(stack, "Api", {
    cors: apiCors(app.stage),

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
      function: apiFunctionDefaults({ uploads, generated }),
    },

    routes: {
      // Auth / profile
      "GET /me": "src/functions/me/index.handler",
      "PUT /me": "src/functions/me/index.handler",
      "POST /me/avatar": "src/functions/me/avatar.handler",
      "POST /me/avatar/complete": "src/functions/me/avatar.handler",
      "DELETE /me/avatar": "src/functions/me/avatar.handler",
      "GET /me/push-prefs": "src/functions/me/pushPrefs.handler",
      "PUT /me/push-prefs": "src/functions/me/pushPrefs.handler",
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
      "GET /me/device-tokens": "src/functions/me/deviceTokens/list.handler",
      "POST /me/device-tokens": "src/functions/me/deviceTokens/upsert.handler",
      "DELETE /me/device-tokens/{deviceTokenId}":
        "src/functions/me/deviceTokens/delete.handler",
      "POST /me/push/test": "src/functions/me/push/test.handler",

      // Dashboard
      "GET /dashboard": "src/functions/dashboard/list.handler",

      // Workspaces
      "GET /workspaces": "src/functions/workspaces/list.handler",
      "POST /workspaces/org": "src/functions/workspaces/createOrg.handler",
      "PATCH /workspaces/{workspaceId}":
        "src/functions/workspaces/update.handler",
      "GET /workspaces/{workspaceId}/roles":
        "src/functions/workspaces/roles/list.handler",
      "PATCH /workspaces/{workspaceId}/roles":
        "src/functions/workspaces/roles/update.handler",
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
      "PATCH /events/{eventId}": "src/functions/events/update.handler",
      "POST /events/{eventId}/start": "src/functions/events/start.handler",
      "POST /events/{eventId}/end": "src/functions/events/end.handler",
      "DELETE /events/{eventId}": "src/functions/events/delete.handler",

      // Roster
      "GET /events/{eventId}/roster":
        "src/functions/events/roster/list.handler",
      "DELETE /events/{eventId}/roster/pending-invites/{eventInviteId}":
        "src/functions/events/roster/deletePendingInvite.handler",
      "POST /events/{eventId}/roster/pending-invites/{eventInviteId}/resend":
        "src/functions/events/roster/resendPendingInvite.handler",
      "POST /events/{eventId}/roster/assignments":
        "src/functions/events/roster/assign.handler",
      "PATCH /events/{eventId}/roster/assignments/{assignmentId}":
        "src/functions/events/roster/updateAssignment.handler",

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
      "POST /workspaces/{workspaceId}/invites/{inviteId}/resend":
        "src/functions/invites/resend.handler",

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

  attachApiRoutePermissions(api, { uploads, generated });

  stack.addOutputs({
    ApiEndpoint: api.url,
  });

  return { api };
}
