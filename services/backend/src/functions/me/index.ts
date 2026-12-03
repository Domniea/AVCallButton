import type {
  APIGatewayProxyHandlerV2WithJWTAuthorizer,
} from "aws-lambda";

import { normalizeEmail } from "../lib/email";
import { parseDisplayName } from "../lib/displayName";
import { prisma } from "../lib/prisma";
import {
  getUserProfile,
  presignAvatarUrl,
  pushPrefsFromProfile,
  upsertUserDisplayName,
} from "../lib/userProfile";
import { badRequest, serverError, unauthorized } from "../lib/responses";

async function mePayload(userId: string, email: string) {
  const profile = await getUserProfile(prisma, userId);
  const push = pushPrefsFromProfile(profile);
  let avatarUrl: string | null = null;
  try {
    avatarUrl = await presignAvatarUrl(profile);
  } catch (error) {
    // Avatar URL is optional — never fail login/profile bootstrap on S3 issues.
    console.error("Failed to presign avatar for /me:", error);
  }
  return {
    id: userId,
    email,
    displayName: profile?.displayName ?? null,
    avatarUrl,
    alertPushEnabled: push.alertPushEnabled,
    chatPushEnabled: push.chatPushEnabled,
  };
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
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(await mePayload(userId, email)),
      };
    }

    if (method === "PUT") {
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

      const displayName = parseDisplayName(
        (body as Record<string, unknown>).displayName,
      );
      if (!displayName) {
        return badRequest("displayName must be 1–80 characters");
      }

      await upsertUserDisplayName(prisma, userId, displayName);
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(await mePayload(userId, email)),
      };
    }

    return badRequest("Method not allowed");
  } catch (error) {
    console.error("Failed /me:", error);
    if (error instanceof Error && error.message === "INVALID_DISPLAY_NAME") {
      return badRequest("displayName must be 1–80 characters");
    }
    return serverError("Failed to load profile");
  }
};
