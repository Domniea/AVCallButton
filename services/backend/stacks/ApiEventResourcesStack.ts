import { StackContext, use } from "sst/constructs";
import { ApiStack } from "./ApiStack";
import { attachApiRoutePermissions } from "./apiShared";
import { StorageStack } from "./StorageStack";

/**
 * Zones, rooms, coverage, and room files — same HTTP API as ApiStack.
 * Kept separate so ApiStack stays under CloudFormation's 500-resource limit.
 */
export function ApiEventResourcesStack({ stack }: StackContext) {
  const { api } = use(ApiStack);
  const { uploads, generated } = use(StorageStack);

  api.addRoutes(stack, {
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
    "DELETE /events/{eventId}/rooms/{roomId}/files/{fileId}":
      "src/functions/events/rooms/files/delete.handler",

    // Room coverage
    "GET /events/{eventId}/rooms/{roomId}/coverage":
      "src/functions/events/rooms/coverage/list.handler",
    "POST /events/{eventId}/rooms/{roomId}/coverage":
      "src/functions/events/rooms/coverage/create.handler",
    "DELETE /events/{eventId}/rooms/{roomId}/coverage/{membershipId}":
      "src/functions/events/rooms/coverage/delete.handler",
  });

  attachApiRoutePermissions(api, { uploads, generated });
}
