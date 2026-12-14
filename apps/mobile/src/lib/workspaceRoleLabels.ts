import type { WorkspaceRoleSummary } from "@av/store";
import { ASSIGN_WORKSPACE_ROLE_OPTIONS } from "@av/store/src/members/assignStaffRoles";

const DEFAULT_BY_RANK = new Map<number, string>(
  ASSIGN_WORKSPACE_ROLE_OPTIONS.map((o) => [o.rank, o.label]),
);

/** Prefer workspace custom rank names; fall back to Guest/Crew/Lead/Manager. */
export function labelForRank(
  rank: number,
  roles?: WorkspaceRoleSummary[] | null,
): string {
  const custom = roles?.find((r) => r.rank === rank)?.name?.trim();
  if (custom) return custom;
  return DEFAULT_BY_RANK.get(rank) ?? `Rank ${rank}`;
}

export function rankOptionsFromRoles(
  ranks: number[],
  roles?: WorkspaceRoleSummary[] | null,
): Array<{ label: string; rank: number }> {
  return ranks.map((rank) => ({
    rank,
    label: labelForRank(rank, roles),
  }));
}
