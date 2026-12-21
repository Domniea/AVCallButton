import type { Event, Membership, Workspace, WorkspaceRole } from "@prisma/client";

import { roleKeyFromRank } from "../permissions";
import { workspaceRoleFields } from "./role";

export type MembershipWithWorkspaceSummary = Membership & {
  workspace: Workspace & { _count: { events: number } };
  workspaceRole: WorkspaceRole;
};

export type MembershipWithDashboardWorkspace = Membership & {
  workspace: Workspace & {
    events: Event[];
    _count: { events: number };
  };
  workspaceRole: WorkspaceRole;
};

export type DisplayWorkspaceNameOptions = {
  /** Precomputed guest label, e.g. "Adam D.'s workspace". */
  guestOwnerLabel?: string | null;
};

/** API-facing label: home personal → "Personal"; guest personal → owner's short show name. */
export function displayWorkspaceName(
  workspace: Pick<Workspace, "type" | "name">,
  viewerUserId?: string,
  options?: DisplayWorkspaceNameOptions,
): string {
  if (workspace.type !== "personal") return workspace.name;
  if (viewerUserId && workspace.name === `Personal – ${viewerUserId}`) {
    return "Personal";
  }
  const guest = options?.guestOwnerLabel?.trim();
  if (guest) return guest;
  return "Host's show";
}

export function membershipToWorkspaceSummary(
  m: MembershipWithWorkspaceSummary,
  viewerUserId?: string,
  options?: DisplayWorkspaceNameOptions,
) {
  return {
    workspaceId: m.workspace.id,
    name: displayWorkspaceName(m.workspace, viewerUserId, options),
    type: m.workspace.type,
    /** INTERNAL = org/home member; EXTERNAL = event-queued seat. */
    membershipType: m.type,
    createdAt: m.workspace.createdAt,
    eventCount: m.workspace._count.events,
    ...workspaceRoleFields(m.workspaceRole),
  };
}

export function membershipToDashboardWorkspace(
  m: MembershipWithDashboardWorkspace,
  viewerUserId?: string,
  options?: DisplayWorkspaceNameOptions,
) {
  return {
    workspaceId: m.workspace.id,
    name: displayWorkspaceName(m.workspace, viewerUserId, options),
    type: m.workspace.type,
    membershipType: m.type,
    role: roleKeyFromRank(m.workspaceRole.rank),
    eventCount: m.workspace._count.events,
    recentEvents: m.workspace.events,
  };
}
