import { randomUUID } from "crypto";
import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { EventInviteStatus, InviteStatus } from "../../lib/prismaClient";

import { prisma } from "../../lib/prisma";
import { authorize } from "../../lib/authorization";
import { sendInviteEmail, isValidEmailInput, normalizeEmail } from "../../lib/email";
import { badRequest, forbidden, notFound, serverError } from "../../lib/responses";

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

    const eventId = event.pathParameters?.eventId;
    const eventInviteId = event.pathParameters?.eventInviteId;
    if (!eventId) return badRequest("Missing event id");
    if (!eventInviteId) return badRequest("Missing event invite id");

    const dbEvent = await prisma.event.findUnique({
      where: { id: eventId },
      select: { workspaceId: true, workspace: { select: { name: true } } },
    });
    if (!dbEvent) return notFound("Event not found");

    await authorize(userId, dbEvent.workspaceId, "event:assignStaff");

    const eventInvite = await prisma.eventInvite.findFirst({
      where: { id: eventInviteId, eventId },
      include: { invite: true },
    });
    if (!eventInvite) {
      return notFound("Pending roster invite not found for this event");
    }
    if (eventInvite.status !== EventInviteStatus.PENDING) {
      return badRequest("Only pending roster invites can be resent");
    }
    if (!eventInvite.inviteId || !eventInvite.invite) {
      return badRequest("This pending row has no workspace invite to resend");
    }
    if (eventInvite.invite.status !== InviteStatus.PENDING) {
      return badRequest("Workspace invite is no longer pending");
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const invite = await prisma.invite.update({
      where: { id: eventInvite.invite.id },
      data: {
        token: randomUUID(),
        expiresAt,
        invitedBy: userId,
      },
    });

    await sendInviteEmail({
      to: invite.email,
      workspaceName: dbEvent.workspace.name,
      inviterEmail,
      token: invite.token,
    });

    return {
      statusCode: 200,
      body: JSON.stringify({
        resent: true,
        id: eventInvite.id,
        email: invite.email,
        expiresAt: invite.expiresAt.toISOString(),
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
    console.error("Failed to resend pending roster invite:", error);
    return serverError("Failed to resend pending roster invite");
  }
};
