import { randomUUID } from "node:crypto";
import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import {
  avatarKey,
  isAllowedAvatarContentType,
  isOwnedAvatarKey,
  parseAvatarSizeBytes,
  sanitizeOriginalName,
} from "../lib/files";
import { normalizeEmail } from "../lib/email";
import { prisma } from "../lib/prisma";
import {
  clearUserAvatar,
  getUserProfile,
  presignAvatarUrl,
  pushPrefsFromProfile,
  setUserAvatar,
} from "../lib/userProfile";
import {
  badRequest,
  serverError,
  unauthorized,
} from "../lib/responses";
import {
  deleteObject,
  objectExists,
  presignPutObject,
  uploadsBucketName,
  UPLOAD_URL_EXPIRES_IN_SECONDS,
} from "../lib/s3";

async function meWithAvatar(userId: string, email: string) {
  const profile = await getUserProfile(prisma, userId);
  const push = pushPrefsFromProfile(profile);
  return {
    id: userId,
    email,
    displayName: profile?.displayName ?? null,
    avatarUrl: await presignAvatarUrl(profile),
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
    const method = (event.requestContext.http?.method ?? "POST").toUpperCase();
    const path = event.rawPath ?? event.requestContext.http?.path ?? "";

    // DELETE /me/avatar — clear profile photo
    if (method === "DELETE") {
      try {
        const { previousAvatarKey } = await clearUserAvatar(prisma, userId);
        if (previousAvatarKey) {
          await deleteObject({
            bucket: uploadsBucketName(),
            key: previousAvatarKey,
          });
        }
      } catch (error) {
        if (error instanceof Error && error.message === "PROFILE_REQUIRED") {
          return badRequest("Set a display name before updating a photo");
        }
        throw error;
      }

      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(await meWithAvatar(userId, email)),
      };
    }

    if (method !== "POST") return badRequest("Method not allowed");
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

    // POST /me/avatar — request a presigned PUT
    if (!path.endsWith("/complete")) {
      const contentType =
        typeof data.contentType === "string" ? data.contentType.trim() : "";
      if (!isAllowedAvatarContentType(contentType)) {
        return badRequest("Unsupported contentType");
      }

      const sizeBytes = parseAvatarSizeBytes(data.sizeBytes);
      if (sizeBytes == null) return badRequest("Invalid sizeBytes");

      const originalName =
        sanitizeOriginalName(data.originalName) ?? "avatar.jpg";
      const fileId = randomUUID();
      const key = avatarKey({ userId, fileId, originalName });
      const bucket = uploadsBucketName();
      const uploadUrl = await presignPutObject({ bucket, key, contentType });

      return {
        statusCode: 201,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key,
          uploadUrl,
          expiresIn: UPLOAD_URL_EXPIRES_IN_SECONDS,
          headers: { "Content-Type": contentType },
        }),
      };
    }

    // POST /me/avatar/complete — verify object and attach to profile
    const key = typeof data.key === "string" ? data.key.trim() : "";
    if (!key || !isOwnedAvatarKey(userId, key)) {
      return badRequest("Invalid key");
    }

    const contentType =
      typeof data.contentType === "string" ? data.contentType.trim() : "";
    if (!isAllowedAvatarContentType(contentType)) {
      return badRequest("Unsupported contentType");
    }

    const exists = await objectExists({
      bucket: uploadsBucketName(),
      key,
    });
    if (!exists) return badRequest("Upload not found in storage");

    try {
      const { previousAvatarKey } = await setUserAvatar(prisma, {
        userId,
        avatarKey: key,
        avatarContentType: contentType,
      });
      if (previousAvatarKey) {
        await deleteObject({
          bucket: uploadsBucketName(),
          key: previousAvatarKey,
        });
      }
    } catch (error) {
      if (error instanceof Error && error.message === "PROFILE_REQUIRED") {
        return badRequest("Set a display name before uploading a photo");
      }
      throw error;
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(await meWithAvatar(userId, email)),
    };
  } catch (error) {
    console.error("Failed /me/avatar:", error);
    return serverError("Failed to update avatar");
  }
};
