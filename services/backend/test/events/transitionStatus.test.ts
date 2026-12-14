import { describe, expect, it } from "vitest";

import { planEventStatusTransition } from "../../src/functions/lib/events/transitionStatus";
import { EventStatus } from "../../src/functions/lib/prismaClient";

const now = new Date("2026-06-15T12:00:00.000Z");

describe("planEventStatusTransition", () => {
  it("starts DRAFT → ACTIVE and stamps startTime when missing", () => {
    const result = planEventStatusTransition(
      { status: EventStatus.DRAFT, startTime: null, endTime: null },
      "start",
      now,
    );
    expect(result).toEqual({
      ok: true,
      data: { status: EventStatus.ACTIVE, startTime: now },
    });
  });

  it("keeps existing startTime when starting", () => {
    const startTime = new Date("2026-06-20T09:00:00.000Z");
    const result = planEventStatusTransition(
      { status: EventStatus.DRAFT, startTime, endTime: null },
      "start",
      now,
    );
    expect(result).toEqual({
      ok: true,
      data: { status: EventStatus.ACTIVE },
    });
  });

  it("rejects starting an ACTIVE event", () => {
    const result = planEventStatusTransition(
      { status: EventStatus.ACTIVE, startTime: null, endTime: null },
      "start",
      now,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.conflict).toBe(true);
  });

  it("ends ACTIVE → ENDED and stamps endTime when missing", () => {
    const result = planEventStatusTransition(
      { status: EventStatus.ACTIVE, startTime: null, endTime: null },
      "end",
      now,
    );
    expect(result).toEqual({
      ok: true,
      data: { status: EventStatus.ENDED, endTime: now },
    });
  });

  it("early-ends by pulling a future endTime back to now", () => {
    const endTime = new Date("2026-06-16T18:00:00.000Z");
    const result = planEventStatusTransition(
      { status: EventStatus.ACTIVE, startTime: null, endTime },
      "end",
      now,
    );
    expect(result).toEqual({
      ok: true,
      data: { status: EventStatus.ENDED, endTime: now },
    });
  });

  it("rejects ending a DRAFT event", () => {
    const result = planEventStatusTransition(
      { status: EventStatus.DRAFT, startTime: null, endTime: null },
      "end",
      now,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.conflict).toBeUndefined();
  });
});
