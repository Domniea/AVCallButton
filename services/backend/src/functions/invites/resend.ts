import { randomUUID } from "crypto";
import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { InviteStatus } from "../lib/prismaClient";

import { prisma } from "../lib/prisma";
import { authorize } from "../lib/authorization";
import { inviteToApi } from "../lib/mappers/invite";
import {
  isValidEmailInput,
  normalizeEmail,
  sendInviteEmail,
} from "../lib/email";
import { badRequest, forbidden, notFound, serverError } from "../lib/responses";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    if (!isValidEmailInput(claims.email)) {
      return badRequest("Invalid or missing inviter email on token");
    }
    const inviterEmail = normalizeEmail(claims.email);

    const workspaceId = event.pathParameters?.workspaceId;
    const inviteId = event.pathParameters?.inviteId;
    if (!workspaceId) return badRequest("Missing workspace ID");
    if (!inviteId) return badRequest("Missing invite ID");

    await authorize(userId, workspaceId, "workspace:invite");

    const existing = await prisma.invite.findFirst({
      where: { id: inviteId, workspaceId },
      include: { workspaceRole: true, workspace: { select: { name: true } } },
    });
    if (!existing) return notFound("Invite not found");
    if (existing.status !== InviteStatus.PENDING) {
      return badRequest("Only pending invites can be resent");
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const invite = await prisma.invite.update({
      where: { id: existing.id },
      data: {
        token: randomUUID(),
        expiresAt,
        invitedBy: userId,
      },
      include: { workspaceRole: true },
    });

    await sendInviteEmail({
      to: invite.email,
      workspaceName: existing.workspace.name,
      inviterEmail,
      token: invite.token,
    });

    return {
      statusCode: 200,
      body: JSON.stringify({
        resent: true,
        invite: inviteToApi(invite, invite.workspaceRole),
      }),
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
    console.error("Failed to resend workspace invite:", error);
    return serverError("Failed to resend workspace invite");
  }
};
