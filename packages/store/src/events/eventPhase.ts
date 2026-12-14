/**
 * UI lifecycle for an event.
 * Maps EventStatus (+ optional endTime) → pre | live | post.
 */
export type EventPhase = "pre" | "live" | "post";

export type EventPhaseFields = {
  status: string;
  startTime?: string | null;
  endTime?: string | null;
};

export function resolveEventPhase(
  event: EventPhaseFields,
  /** Dev menu override — when set, skips real status/endTime. */
  override?: EventPhase | null,
): EventPhase {
  if (override) return override;

  const status = event.status?.toUpperCase?.() ?? event.status;

  if (status === "ENDED" || status === "CANCELLED") {
    return "post";
  }

  if (status === "DRAFT") {
    return "pre";
  }

  // ACTIVE (and any unknown status): live unless endTime has passed.
  if (event.endTime) {
    const end = new Date(event.endTime).getTime();
    if (Number.isFinite(end) && Date.now() > end) {
      return "post";
    }
  }

  if (status === "ACTIVE") {
    return "live";
  }

  // Fallback: treat unknown as live so ops UI stays available.
  return "live";
}

/** Overview pill / badge copy. */
export function phaseLabel(phase: EventPhase): string {
  if (phase === "pre") return "Setup";
  if (phase === "post") return "Ended";
  return "Live";
}

export function phasePillVariant(
  phase: EventPhase,
): "primary" | "warning" | "default" {
  if (phase === "pre") return "warning";
  if (phase === "post") return "default";
  return "primary";
}

function timeMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function sortByStartAsc<T extends EventPhaseFields>(a: T, b: T): number {
  const aStart = timeMs(a.startTime);
  const bStart = timeMs(b.startTime);
  if (aStart == null && bStart == null) return 0;
  if (aStart == null) return 1;
  if (bStart == null) return -1;
  return aStart - bStart;
}

function sortByEndDesc<T extends EventPhaseFields>(a: T, b: T): number {
  const aEnd = timeMs(a.endTime) ?? timeMs(a.startTime);
  const bEnd = timeMs(b.endTime) ?? timeMs(b.startTime);
  if (aEnd == null && bEnd == null) return 0;
  if (aEnd == null) return 1;
  if (bEnd == null) return -1;
  return bEnd - aEnd;
}

export type EventsByPhase<T extends EventPhaseFields> = {
  live: T[];
  upcoming: T[];
  history: T[];
};

/**
 * Workspace overview buckets:
 * - live: currently active
 * - upcoming: setup / not started
 * - history: ended / cancelled (metrics & post-event later)
 */
export function partitionEventsByPhase<T extends EventPhaseFields>(
  events: T[],
): EventsByPhase<T> {
  const live: T[] = [];
  const upcoming: T[] = [];
  const history: T[] = [];

  for (const event of events) {
    const phase = resolveEventPhase(event);
    if (phase === "live") live.push(event);
    else if (phase === "pre") upcoming.push(event);
    else history.push(event);
  }

  live.sort(sortByStartAsc);
  upcoming.sort(sortByStartAsc);
  history.sort(sortByEndDesc);

  return { live, upcoming, history };
}
