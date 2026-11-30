import type { Alert as AlertRow } from "@prisma/client";

import { prisma } from "../prisma";
import { AlertStatus } from "../prismaClient";
import {
  lockEventRoom,
  recomputeRoomProjection,
  type RoomAlertProjection,
} from "./projection";

export type AcknowledgeRoomAlertParams = {
  eventId: string;
  alertId: string;
  acknowledgedBy: string;
};

export type AcknowledgeRoomAlertResult = {
  alert: AlertRow;
  projection: RoomAlertProjection;
  alreadyClaimed: boolean;
};

/**
 * Claim an active alert (OPEN → ACKNOWLEDGED). Idempotent for the same actor.
 * Throws CLAIMED_BY_OTHER if another crew member already claimed it.
 * Ack does not clear room color (projection unchanged aside from lock refresh).
 */
export async function acknowledgeRoomAlert(
  params: AcknowledgeRoomAlertParams,
): Promise<AcknowledgeRoomAlertResult> {
  const { eventId, alertId, acknowledgedBy } = params;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.alert.findFirst({
      where: { id: alertId, eventId },
      select: { id: true, roomId: true, status: true },
    });
    if (!existing) {
      throw new Error("ALERT_NOT_FOUND");
    }

    await lockEventRoom(tx, existing.roomId);

    const alert = await tx.alert.findFirst({
      where: { id: alertId, eventId },
    });
    if (!alert) {
      throw new Error("ALERT_NOT_FOUND");
    }

    if (alert.status === AlertStatus.RESOLVED) {
      throw new Error("ALERT_RESOLVED");
    }

    const projection = await recomputeRoomProjection(tx, alert.roomId);

    if (
      alert.status === AlertStatus.ACKNOWLEDGED &&
      alert.acknowledgedBy === acknowledgedBy
    ) {
      return { alert, projection, alreadyClaimed: true };
    }

    if (
      alert.status === AlertStatus.ACKNOWLEDGED &&
      alert.acknowledgedBy != null &&
      alert.acknowledgedBy !== acknowledgedBy
    ) {
      throw new Error("CLAIMED_BY_OTHER");
    }

    const updated = await tx.alert.update({
      where: { id: alert.id },
      data: {
        status: AlertStatus.ACKNOWLEDGED,
        acknowledgedAt: new Date(),
        acknowledgedBy,
      },
    });

    return { alert: updated, projection, alreadyClaimed: false };
  });
}
