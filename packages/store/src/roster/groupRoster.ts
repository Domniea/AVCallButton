import type { WorkspaceInvite } from "../api/invites.api";
import type { WorkspaceMember } from "../api/members.api";
import type { RosterAssignment, RosterPendingInvite } from "../api/roster.api";
import { personLabel } from "../lib/personLabel";
import { roleRank } from "../permissions";

/** Show the roster search field once the team is larger than this. */
export const ROSTER_SEARCH_THRESHOLD = 10;

export type RosterSectionKey = "pending" | "leads" | "crew" | "guests";

export type RosterSectionItem =
  | { kind: "assignment"; row: RosterAssignment }
  | { kind: "pending"; row: RosterPendingInvite };

export type RosterSection = {
  key: RosterSectionKey;
  title: string;
  items: RosterSectionItem[];
};

const SECTION_TITLES: Record<RosterSectionKey, string> = {
  pending: "Pending",
  leads: "Managers & leads",
  crew: "Crew",
  guests: "Guests",
};

function rankSection(eventRank: number): Exclude<RosterSectionKey, "pending"> {
  if (eventRank >= roleRank.lead) return "leads";
  if (eventRank >= roleRank.crew) return "crew";
  return "guests";
}

function labelFor(row: RosterAssignment | RosterPendingInvite): string {
  return personLabel({ displayName: row.displayName, email: row.email });
}

function matchesQuery(
  row: {
    displayName?: string | null;
    email?: string | null;
    roleName?: string | null;
    role?: string | null;
  },
  query: string,
): boolean {
  if (!query) return true;
  return [row.displayName, row.email, row.roleName, row.role].some((value) =>
    value?.toLowerCase().includes(query),
  );
}

function normalizeQuery(query: string | undefined): string {
  return query?.trim().toLowerCase() ?? "";
}

function emptyBuckets<T>(): Record<RosterSectionKey, T[]> {
  return { pending: [], leads: [], crew: [], guests: [] };
}

function toSections<T>(
  buckets: Record<RosterSectionKey, T[]>,
): { key: RosterSectionKey; title: string; items: T[] }[] {
  return (Object.keys(buckets) as RosterSectionKey[])
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({ key, title: SECTION_TITLES[key], items: buckets[key] }));
}

function byRankThenName(
  a: RosterAssignment | RosterPendingInvite,
  b: RosterAssignment | RosterPendingInvite,
): number {
  if (b.eventRank !== a.eventRank) return b.eventRank - a.eventRank;
  return labelFor(a).localeCompare(labelFor(b), undefined, {
    sensitivity: "base",
  });
}

/**
 * Event roster for display: pending invites first, then confirmed staff
 * grouped by event rank. Empty sections are omitted.
 */
export function groupEventRoster(params: {
  assignments: RosterAssignment[];
  pendingInvites: RosterPendingInvite[];
  query?: string;
}): RosterSection[] {
  const query = normalizeQuery(params.query);
  const buckets = emptyBuckets<RosterSectionItem>();

  for (const row of [...params.pendingInvites].sort(byRankThenName)) {
    if (matchesQuery(row, query)) buckets.pending.push({ kind: "pending", row });
  }
  for (const row of [...params.assignments].sort(byRankThenName)) {
    if (matchesQuery(row, query)) {
      buckets[rankSection(row.eventRank)].push({ kind: "assignment", row });
    }
  }

  return toSections(buckets);
}

export type WorkspacePeopleItem =
  | { kind: "member"; row: WorkspaceMember }
  | { kind: "invite"; row: WorkspaceInvite };

export type WorkspacePeopleSection = {
  key: RosterSectionKey;
  title: string;
  items: WorkspacePeopleItem[];
};

function memberLabel(m: WorkspaceMember): string {
  return personLabel({ displayName: m.displayName, email: m.email, fallback: m.userId });
}

/**
 * Workspace People for display: pending invites first, then members grouped
 * by workspace rank. Empty sections are omitted.
 */
export function groupWorkspacePeople(params: {
  members: WorkspaceMember[];
  invites: WorkspaceInvite[];
  query?: string;
}): WorkspacePeopleSection[] {
  const query = normalizeQuery(params.query);
  const buckets = emptyBuckets<WorkspacePeopleItem>();

  const invites = [...params.invites].sort(
    (a, b) => b.roleRank - a.roleRank || a.email.localeCompare(b.email),
  );
  for (const row of invites) {
    if (matchesQuery(row, query)) buckets.pending.push({ kind: "invite", row });
  }

  const members = [...params.members].sort(
    (a, b) =>
      b.roleRank - a.roleRank ||
      memberLabel(a).localeCompare(memberLabel(b), undefined, {
        sensitivity: "base",
      }),
  );
  for (const row of members) {
    if (matchesQuery(row, query)) {
      buckets[rankSection(row.roleRank)].push({ kind: "member", row });
    }
  }

  return toSections(buckets);
}
