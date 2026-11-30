import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import type { Prisma as PrismaTypes } from "@prisma/client";
import { MembershipStatus, Prisma } from "../lib/prismaClient";

import { prisma } from "../lib/prisma";
import { normalizeEmail } from "../lib/email";
import { serverError } from "../lib/responses";
import { membershipToWorkspaceSummary } from "../lib/mappers/workspace";
import { guestPersonalOwnerLabelsByWorkspaceId } from "../lib/personalWorkspaceOwnerLabels";
import { seedDefaultWorkspaceRoles } from "../lib/workspaceRoles";

const membershipInclude = {
  workspace: {
    include: { _count: { select: { events: true } } },
  },
  workspaceRole: true,
} as const;

type MembershipRow = PrismaTypes.MembershipGetPayload<{
  include: typeof membershipInclude;
}>;

/** Home personal workspace created by `ensurePersonalWorkspace` for this Cognito user. */
function isHomePersonalWorkspace(
  workspace: { type: string; name: string },
  userId: string,
): boolean {
  return (
    workspace.type === "personal" && workspace.name === `Personal – ${userId}`
  );
}

/**
 * One home personal workspace (deduped), plus every other membership — including
 * personal workspaces the user was invited into (roster/event invites).
 */
function membershipsForResponse(
  memberships: MembershipRow[],
  userId: string,
): MembershipRow[] {
  const homes = memberships
    .filter((m) => isHomePersonalWorkspace(m.workspace, userId))
    .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  const home = homes[0];

  const rest = memberships.filter((m) => {
    if (home && m.id === home.id) return false;
    // Drop duplicate home personals from races; keep guest personals + orgs.
    if (isHomePersonalWorkspace(m.workspace, userId)) return false;
    return true;
  });

  return home ? [home, ...rest] : rest;
}

async function ensurePersonalWorkspace(
  userId: string,
  email: string | null,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${userId}::text))`,
    );

    const existing = await tx.membership.findFirst({
      where: {
        userId,
        workspace: {
          type: "personal",
          name: `Personal – ${userId}`,
        },
      },
    });
    if (existing) return;

    const workspace = await tx.workspace.create({
      data: {
        name: `Personal – ${userId}`,
        type: "personal",
      },
    });

    const ownerRole = await seedDefaultWorkspaceRoles(tx, workspace.id);

    await tx.membership.create({
      data: {
        userId,
        email,
        workspaceId: workspace.id,
        workspaceRoleId: ownerRole.uuid,
        status: MembershipStatus.ACTIVE,
      },
    });
  });
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;
    const normalizedClaimEmail = normalizeEmail(claims.email);
    const email = normalizedClaimEmail === "" ? null : normalizedClaimEmail;

    await ensurePersonalWorkspace(userId, email);

    const memberships = await prisma.membership.findMany({
      where: { userId },
      include: membershipInclude,
    });

    const forResponse = membershipsForResponse(memberships, userId);
    const guestLabels = await guestPersonalOwnerLabelsByWorkspaceId({
      viewerUserId: userId,
      workspaces: forResponse.map((m) => m.workspace),
    });

    return {
      statusCode: 200,
      body: JSON.stringify({
        workspaces: forResponse.map((m) =>
          membershipToWorkspaceSummary(m, userId, {
            guestOwnerLabel: guestLabels.get(m.workspace.id),
          }),
        ),
      }),
    };
  } catch (error) {
    console.error("Failed to list workspaces:", error);
    return serverError("Failed to list workspaces");
  }
};
