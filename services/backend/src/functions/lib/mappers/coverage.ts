import type { Membership, WorkspaceRole } from "@prisma/client";

type CoverageMembershipRow = Membership & {
  workspaceRole: WorkspaceRole;
};

type CoverageRowBase = {
  id: string;
  membershipId: string;
  eventRank: number;
  assignedBy: string;
  createdAt: Date;
  membership: CoverageMembershipRow;
};

function membershipToApi(
  membership: CoverageMembershipRow,
  displayName: string | null,
) {
  return {
    id: membership.id,
    userId: membership.userId,
    email: membership.email,
    displayName,
    workspaceRole: {
      uuid: membership.workspaceRole.uuid,
      name: membership.workspaceRole.name,
      rank: membership.workspaceRole.rank,
    },
  };
}

export function roomCoverageToApi(
  row: CoverageRowBase & { roomId: string },
  displayName: string | null,
) {
  return {
    id: row.id,
    roomId: row.roomId,
    membershipId: row.membershipId,
    eventRank: row.eventRank,
    assignedBy: row.assignedBy,
    createdAt: row.createdAt.toISOString(),
    membership: membershipToApi(row.membership, displayName),
  };
}

export function zoneCoverageToApi(
  row: CoverageRowBase & { zoneId: string },
  displayName: string | null,
) {
  return {
    id: row.id,
    zoneId: row.zoneId,
    membershipId: row.membershipId,
    eventRank: row.eventRank,
    assignedBy: row.assignedBy,
    createdAt: row.createdAt.toISOString(),
    membership: membershipToApi(row.membership, displayName),
  };
}
