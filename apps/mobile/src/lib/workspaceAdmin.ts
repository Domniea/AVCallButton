import { hasPermissionForRank, type WorkspaceSummary } from "@av/store";

/** Org workspace admin (name, ranks, invites). Personal settings are overview-only for now. */
export function canManageOrgWorkspace(
  workspace: Pick<WorkspaceSummary, "type" | "roleRank"> | null | undefined,
): boolean {
  if (!workspace || workspace.type !== "org") return false;
  return hasPermissionForRank(workspace.roleRank, "workspace:update");
}
