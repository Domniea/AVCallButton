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

/** API-facing label: home personal → "Personal"; guest personal → "Shared workspace". */
export function displayWorkspaceName(
  workspace: Pick<Workspace, "type" | "name">,
  viewerUserId?: string,
): string {
  if (workspace.type !== "personal") return workspace.name;
  if (viewerUserId && workspace.name === `Personal – ${viewerUserId}`) {
    return "Personal";
  }
  // Invited into someone else's personal workspace — avoid a second "Personal" label.
  return "Shared workspace";
}

export function membershipToWorkspaceSummary(
  m: MembershipWithWorkspaceSummary,
  viewerUserId?: string,
) {
  return {
    workspaceId: m.workspace.id,
    name: displayWorkspaceName(m.workspace, viewerUserId),
    type: m.workspace.type,
    createdAt: m.workspace.createdAt,
    eventCount: m.workspace._count.events,
    ...workspaceRoleFields(m.workspaceRole),
  };
}

export function membershipToDashboardWorkspace(
  m: MembershipWithDashboardWorkspace,
  viewerUserId?: string,
) {
  return {
    workspaceId: m.workspace.id,
    name: displayWorkspaceName(m.workspace, viewerUserId),
    type: m.workspace.type,
    role: roleKeyFromRank(m.workspaceRole.rank),
    eventCount: m.workspace._count.events,
    recentEvents: m.workspace.events,
  };
}
