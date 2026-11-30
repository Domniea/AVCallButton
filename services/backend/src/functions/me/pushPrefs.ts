import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { normalizeEmail } from "../lib/email";
import { prisma } from "../lib/prisma";
import {
  getUserProfile,
  pushPrefsFromProfile,
  upsertUserPushPrefs,
} from "../lib/userProfile";
import {
  badRequest,
  methodNotAllowed,
  serverError,
  unauthorized,
} from "../lib/responses";

function parseBool(value: unknown): boolean | undefined {
  if (typeof value !== "boolean") return undefined;
  return value;
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer?.jwt?.claims;
    if (!claims?.sub) return unauthorized("Unauthorized");

    const userId = claims.sub as string;
    const email = normalizeEmail(claims.email);
    const method = (event.requestContext.http?.method ?? "GET").toUpperCase();

    if (method === "GET") {
      const profile = await getUserProfile(prisma, userId);
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pushPrefsFromProfile(profile)),
      };
    }

    if (method !== "PUT" && method !== "PATCH") {
      return methodNotAllowed("Use GET or PUT");
    }

    if (!event.body) return badRequest("Missing request body");
    let body: unknown;
    try {
      body = JSON.parse(event.body);
    } catch {
      return badRequest("Invalid JSON");
    }
    if (typeof body !== "object" || body === null) {
      return badRequest("Invalid body");
    }

    const data = body as Record<string, unknown>;
    const alertPushEnabled = parseBool(data.alertPushEnabled);
    const chatPushEnabled = parseBool(data.chatPushEnabled);
    if (alertPushEnabled === undefined && chatPushEnabled === undefined) {
      return badRequest("Provide alertPushEnabled and/or chatPushEnabled");
    }

    const profile = await upsertUserPushPrefs(prisma, {
      userId,
      email,
      alertPushEnabled,
      chatPushEnabled,
    });

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pushPrefsFromProfile(profile)),
    };
  } catch (error) {
    console.error("Failed /me/push-prefs:", error);
    return serverError("Failed to update push preferences");
  }
};
