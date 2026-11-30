import type { MembershipStatus as MembershipStatusType } from "@prisma/client";

import { prisma } from "../prisma";
import { MembershipStatus } from "../prismaClient";

type CoverageRow = {
  membershipId: string;
  membership: { userId: string; status: MembershipStatusType };
};

const membershipQueryParams = {
  membershipId: true,
  membership: { select: { userId: true, status: true } },
} as const;

export type CoverageRecipient = {
  membershipId: string;
  userId: string;
  source: "room" | "zone";
};

/** Room ∪ zone coverage only (no leads). Used for Claim visibility + backup peers. */
export function mergeCoverageRecipients(input: {
  room: CoverageRow[];
  zone: CoverageRow[];
}): CoverageRecipient[] {
  const byMembership = new Map<string, CoverageRecipient>();

  const add = (row: CoverageRow, source: "room" | "zone") => {
    if (row.membership.status !== MembershipStatus.ACTIVE) return;
    if (byMembership.has(row.membershipId)) return;
    byMembership.set(row.membershipId, {
      membershipId: row.membershipId,
      userId: row.membership.userId,
      source,
    });
  };

  for (const row of input.room) add(row, "room");
  for (const row of input.zone) add(row, "zone");

  return [...byMembership.values()];
}

export async function resolveCoverageRecipients(params: {
  roomId: string;
  zoneId: string | null;
}): Promise<CoverageRecipient[]> {
  const { roomId, zoneId } = params;

  const [room, zone] = await Promise.all([
    prisma.eventRoomCoverage.findMany({
      where: { roomId },
      select: membershipQueryParams,
    }),
    zoneId
      ? prisma.eventZoneCoverage.findMany({
          where: { zoneId },
          select: membershipQueryParams,
        })
      : Promise.resolve([]),
  ]);

  return mergeCoverageRecipients({ room, zone });
}

/** Unique active coverage members for a room (room ∪ zone). */
export async function countRoomCoverageMembers(params: {
  roomId: string;
  zoneId: string | null;
}): Promise<number> {
  const rows = await resolveCoverageRecipients(params);
  return new Set(rows.map((row) => row.userId)).size;
}
