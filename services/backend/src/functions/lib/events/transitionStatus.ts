import type { Event } from "@prisma/client";

import { EventStatus } from "../prismaClient";

export type EventStatusTransition = "start" | "end";

export type TransitionResult =
  | {
      ok: true;
      data: {
        status: (typeof EventStatus)[keyof typeof EventStatus];
        startTime?: Date;
        endTime?: Date;
      };
    }
  | { ok: false; error: string; conflict?: boolean };

/**
 * Pure status transition rules for Start / End event.
 * Times are only stamped when missing (or early-ending a future endTime).
 */
export function planEventStatusTransition(
  event: Pick<Event, "status" | "startTime" | "endTime">,
  action: EventStatusTransition,
  now: Date = new Date(),
): TransitionResult {
  if (action === "start") {
    if (event.status === EventStatus.ACTIVE) {
      return { ok: false, error: "Event is already live", conflict: true };
    }
    if (
      event.status === EventStatus.ENDED ||
      event.status === EventStatus.CANCELLED
    ) {
      return { ok: false, error: "Ended events cannot be started again" };
    }
    if (event.status !== EventStatus.DRAFT) {
      return { ok: false, error: "Only setup events can be started" };
    }

    const data: {
      status: (typeof EventStatus)[keyof typeof EventStatus];
      startTime?: Date;
    } = {
      status: EventStatus.ACTIVE,
    };
    if (event.startTime == null) {
      data.startTime = now;
    }
    return { ok: true, data };
  }

  // end
  if (
    event.status === EventStatus.ENDED ||
    event.status === EventStatus.CANCELLED
  ) {
    return { ok: false, error: "Event is already ended", conflict: true };
  }
  if (event.status !== EventStatus.ACTIVE) {
    return {
      ok: false,
      error: "Only live events can be ended. Start the event first.",
    };
  }

  const data: {
    status: (typeof EventStatus)[keyof typeof EventStatus];
    endTime?: Date;
  } = {
    status: EventStatus.ENDED,
  };
  if (event.endTime == null || event.endTime.getTime() > now.getTime()) {
    data.endTime = now;
  }
  return { ok: true, data };
}
