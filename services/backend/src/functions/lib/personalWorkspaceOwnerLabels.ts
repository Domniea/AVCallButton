import { MembershipStatus } from "./prismaClient";
import { prisma } from "./prisma";
import { guestPersonalWorkspaceLabel } from "./displayName";
import { OWNER_RANK } from "./workspaceRoles";

/**
 * For guest personal workspaces, resolve a short owner label ("Adam D.'s workspace").
 * Home personals (name === Personal – viewerId) are omitted.
 */
export async function guestPersonalOwnerLabelsByWorkspaceId(params: {
  viewerUserId: string;
  workspaces: Array<{ id: string; type: string; name: string }>;
}): Promise<Map<string, string>> {
  const guestIds = params.workspaces
    .filter(
      (ws) =>
        ws.type === "personal" &&
        ws.name !== `Personal – ${params.viewerUserId}`,
    )
    .map((ws) => ws.id);

  const labels = new Map<string, string>();
  if (guestIds.length === 0) return labels;

  const owners = await prisma.membership.findMany({
    where: {
      workspaceId: { in: guestIds },
      status: MembershipStatus.ACTIVE,
      workspaceRole: { rank: OWNER_RANK },
    },
    select: {
      workspaceId: true,
      email: true,
      userId: true,
    },
  });

  const ownerUserIds = [...new Set(owners.map((o) => o.userId))];
  const profiles =
    ownerUserIds.length === 0
      ? []
      : await prisma.userProfile.findMany({
          where: { userId: { in: ownerUserIds } },
          select: { userId: true, displayName: true },
        });
  const profileByUserId = new Map(
    profiles.map((p) => [p.userId, p.displayName] as const),
  );

  for (const owner of owners) {
    if (labels.has(owner.workspaceId)) continue;
    labels.set(
      owner.workspaceId,
      guestPersonalWorkspaceLabel({
        displayName: profileByUserId.get(owner.userId) ?? null,
        email: owner.email,
      }),
    );
  }

  return labels;
}
