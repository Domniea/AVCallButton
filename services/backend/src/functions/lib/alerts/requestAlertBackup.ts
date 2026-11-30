import type { Alert as AlertRow } from "@prisma/client";

import { prisma } from "../prisma";
import { AlertStatus, MembershipStatus } from "../prismaClient";
import { roleRank } from "../permissions";
import {
  lockEventRoom,
  recomputeRoomProjection,
  type RoomAlertProjection,
} from "./projection";
import { resolveCoverageRecipients } from "./coverageRecipients";

export type RequestAlertBackupParams = {
  eventId: string;
  alertId: string;
  requestedBy: string;
};

export type RequestAlertBackupResult = {
  alert: AlertRow;
  projection: RoomAlertProjection;
  notifyUserIds: string[];
  roomName: string;
};

/**
 * Flag backup requested; auto-claim if still OPEN.
 * Returns userIds to notify: coverage peers (exclude self) + event leads.
 * Caller sends push after commit. Lead mute must not suppress this list.
 */
export async function requestAlertBackup(
  params: RequestAlertBackupParams,
): Promise<RequestAlertBackupResult> {
  const { eventId, alertId, requestedBy } = params;

  const { alert, projection, roomName, zoneId } = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.alert.findFirst({
        where: { id: alertId, eventId },
        select: { id: true, roomId: true, status: true },
      });
      if (!existing) {
        throw new Error("ALERT_NOT_FOUND");
      }

      await lockEventRoom(tx, existing.roomId);

      const alertRow = await tx.alert.findFirst({
        where: { id: alertId, eventId },
      });
      if (!alertRow) {
        throw new Error("ALERT_NOT_FOUND");
      }

      if (alertRow.status === AlertStatus.RESOLVED) {
        throw new Error("ALERT_RESOLVED");
      }

      const room = await tx.eventRoom.findUniqueOrThrow({
        where: { id: alertRow.roomId },
        select: { name: true, zoneId: true },
      });

      const now = new Date();
      const data: {
        backupRequestedAt: Date;
        backupRequestedBy: string;
        status?: typeof AlertStatus.ACKNOWLEDGED;
        acknowledgedAt?: Date;
        acknowledgedBy?: string;
      } = {
        backupRequestedAt: now,
        backupRequestedBy: requestedBy,
      };

      // Auto-claim so the board shows who is stuck asking for help.
      if (alertRow.status === AlertStatus.OPEN) {
        data.status = AlertStatus.ACKNOWLEDGED;
        data.acknowledgedAt = now;
        data.acknowledgedBy = requestedBy;
      }

      const updated = await tx.alert.update({
        where: { id: alertRow.id },
        data,
      });

      const projection = await recomputeRoomProjection(tx, alertRow.roomId);
      return {
        alert: updated,
        projection,
        roomName: room.name,
        zoneId: room.zoneId,
      };
    },
  );

  const [coverage, leads] = await Promise.all([
    resolveCoverageRecipients({ roomId: alert.roomId, zoneId }),
    prisma.eventAssignment.findMany({
      where: {
        eventId,
        eventRank: { gte: roleRank.lead },
      },
      select: {
        membership: { select: { userId: true, status: true } },
      },
    }),
  ]);

  const notify = new Set<string>();
  for (const row of coverage) {
    if (row.userId !== requestedBy) notify.add(row.userId);
  }
  for (const row of leads) {
    if (row.membership.status !== MembershipStatus.ACTIVE) continue;
    if (row.membership.userId !== requestedBy) {
      notify.add(row.membership.userId);
    }
  }

  return {
    alert,
    projection,
    notifyUserIds: [...notify],
    roomName,
  };
}
