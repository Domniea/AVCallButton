import type { WorkspaceSummary } from "../api/workspaces.api";

/**
 * Workspace dash / org tools (Staff, Settings, Messaging, Files) are for
 * INTERNAL members. EXTERNAL (event-queued) seats stay event-scoped for now.
 */
export function canAccessWorkspaceDash(
  workspace:
    | Pick<WorkspaceSummary, "membershipType">
    | null
    | undefined,
): boolean {
  if (!workspace) return false;
  const kind = workspace.membershipType ?? "INTERNAL";
  return kind === "INTERNAL";
}
