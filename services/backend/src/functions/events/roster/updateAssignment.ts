import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { authorize } from "../../lib/authorization";
import { setEventStaffAssignment } from "../../lib/events/eventInvite";
import { eventAssignmentToAssignResponse } from "../../lib/mappers/roster";
import { membershipRoleToApi } from "../../lib/mappers/member";
import {
  parseWorkspaceRoleRank,
  roleKeyFromRank,
  roleRank,
} from "../../lib/permissions";
import { prisma } from "../../lib/prisma";
import {
  badRequest,
  forbidden,
  notFound,
  serverError,
} from "../../lib/responses";

/**
 * Change event rank and/or workspace tier for someone already on the roster.
 * Workspace role changes require `workspace:changeRole` (owner today).
 */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;
    const eventId = event.pathParameters?.eventId?.trim();
    const assignmentId = event.pathParameters?.assignmentId?.trim();
    if (!eventId) return badRequest("Missing eventId");
    if (!assignmentId) return badRequest("Missing assignmentId");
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

    const assignment = await prisma.eventAssignment.findFirst({
      where: { id: assignmentId, eventId },
      include: {
        membership: { include: { workspaceRole: true } },
        event: { select: { workspaceId: true } },
      },
    });
    if (!assignment) return notFound("Assignment not found");

    const workspaceId = assignment.event.workspaceId;
    const caller = await authorize(userId, workspaceId, "event:assignStaff");

    if (assignment.membership.userId === userId) {
      return forbidden("Cannot change your own rank");
    }

    const callerRank = caller.workspaceRole.rank;
    let membership = assignment.membership;

    const workspaceRoleRank = parseWorkspaceRoleRank(data.workspaceRoleRank);
    if (data.workspaceRoleRank !== undefined && data.workspaceRoleRank !== null) {
      if (workspaceRoleRank === null) {
        return badRequest("Invalid workspaceRoleRank");
      }
      if (workspaceRoleRank > callerRank) {
        return forbidden("Cannot promote above your own rank");
      }
      // Owners only for workspace tier changes (matches workspace:changeRole).
      await authorize(userId, workspaceId, "workspace:changeRole");

      const newRole = await prisma.workspaceRole.findUnique({
        where: {
          workspaceId_rank: { workspaceId, rank: workspaceRoleRank },
        },
      });
      if (!newRole) return badRequest("Workspace role not found for this rank");

      membership = await prisma.membership.update({
        where: { id: membership.id },
        data: { workspaceRoleId: newRole.uuid },
        include: { workspaceRole: true },
      });
    }

    const eventRank =
      data.eventRank !== undefined && data.eventRank !== null
        ? parseWorkspaceRoleRank(data.eventRank)
        : assignment.eventRank;
    if (eventRank === null) return badRequest("Invalid eventRank");
    if (eventRank > callerRank) {
      return forbidden("Cannot set event rank above your own rank");
    }
    if (eventRank > membership.workspaceRole.rank) {
      return badRequest(
        "Event rank cannot be greater than the workspace role rank",
      );
    }

    const updated = await setEventStaffAssignment(
      userId,
      eventId,
      membership,
      eventRank,
    );

    const roleKey = roleKeyFromRank(membership.workspaceRole.rank);

    return {
      statusCode: 200,
      body: JSON.stringify({
        assignment: eventAssignmentToAssignResponse(updated),
        member: membershipRoleToApi(membership),
        role: roleKey,
        // Help clients show a friendly label without another fetch.
        roleRank: membership.workspaceRole.rank,
        roleName: membership.workspaceRole.name,
        ownerRank: roleRank.owner,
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
      if (
        error.message === "Event rank cannot be greater than the workspace role rank" ||
        error.message === "Invalid event rank" ||
        error.message === "Membership not found" ||
        error.message === "Workspace role not found for membership"
      ) {
        return badRequest(error.message);
      }
    }
    console.error("Failed to update roster assignment:", error);
    return serverError("Failed to update staff rank");
  }
};
