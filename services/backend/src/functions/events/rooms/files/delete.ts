import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";

import { authorize } from "../../../lib/authorization";
import { FileBucket } from "../../../lib/prismaClient";
import { prisma } from "../../../lib/prisma";
import {
  badRequest,
  forbidden,
  notFound,
  serverError,
} from "../../../lib/responses";
import { bucketNameForEnum } from "../../../lib/s3";

const s3 = new S3Client({});

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;
    const eventId = event.pathParameters?.eventId;
    const roomId = event.pathParameters?.roomId;
    const fileId = event.pathParameters?.fileId;
    if (!eventId) return badRequest("Missing event id");
    if (!roomId) return badRequest("Missing room id");
    if (!fileId) return badRequest("Missing file id");

    const file = await prisma.file.findFirst({
      where: { id: fileId, eventId, roomId },
    });
    if (!file) return notFound("File not found");
    await authorize(userId, file.workspaceId, "event:update");

    if (file.bucket !== FileBucket.UPLOADS) {
      return badRequest("File is not an upload");
    }

    try {
      await s3.send(
        new DeleteObjectCommand({
          Bucket: bucketNameForEnum(file.bucket),
          Key: file.key,
        }),
      );
    } catch (err) {
      // Object may already be gone; still remove the DB row so the packet UI clears.
      console.warn("S3 delete for room file failed (continuing):", err);
    }

    await prisma.file.delete({ where: { id: file.id } });

    return {
      statusCode: 200,
      body: JSON.stringify({ deleted: true, fileId: file.id }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_AUTHORIZED") {
        return forbidden("Not a member of this workspace");
      }
      if (error.message === "FORBIDDEN") {
        return forbidden("Insufficient permissions");
      }
    }
    console.error("Failed to delete room file:", error);
    return serverError("Failed to delete room file");
  }
};
