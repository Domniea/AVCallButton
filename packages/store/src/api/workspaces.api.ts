import { getApiClient } from "./client";

/** Shape of each workspace row from `GET /workspaces`. */
export type WorkspaceSummary = {
  workspaceId: string;
  name: string;
  type: string;
  /**
   * Membership seat on this workspace.
   * INTERNAL = org/home member (workspace dash). EXTERNAL = event-queued.
   * Omitted on older API responses — treat as INTERNAL.
   */
  membershipType?: "INTERNAL" | "EXTERNAL" | string;
  role: string | null;
  roleRank: number;
  roleName: string;
  createdAt: string;
  eventCount: number;
};

export type WorkspacesListResponse = {
  workspaces: WorkspaceSummary[];
};

export type WorkspaceRoleSummary = {
  uuid: string;
  rank: number;
  name: string;
  description: string;
};

export type WorkspaceRolesResponse = {
  roles: WorkspaceRoleSummary[];
};

export type CreateOrgResponse = {
  workspace: WorkspaceSummary;
};

export type UpdateWorkspaceResponse = {
  workspace: WorkspaceSummary;
};

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export async function fetchWorkspaces(
  token: string,
): Promise<WorkspacesListResponse> {
  const api = getApiClient();
  const res = await api.get<WorkspacesListResponse>("/workspaces", {
    headers: authHeaders(token),
  });
  return res.data;
}

export async function createOrgWorkspace(
  token: string,
  name: string,
): Promise<CreateOrgResponse> {
  const api = getApiClient();
  const res = await api.post<CreateOrgResponse>(
    "/workspaces/org",
    { name },
    { headers: authHeaders(token) },
  );
  return res.data;
}

export async function updateWorkspace(
  token: string,
  workspaceId: string,
  data: { name: string },
): Promise<UpdateWorkspaceResponse> {
  const api = getApiClient();
  const res = await api.patch<UpdateWorkspaceResponse>(
    `/workspaces/${workspaceId}`,
    data,
    { headers: authHeaders(token) },
  );
  return res.data;
}

export async function fetchWorkspaceRoles(
  token: string,
  workspaceId: string,
): Promise<WorkspaceRolesResponse> {
  const api = getApiClient();
  const res = await api.get<WorkspaceRolesResponse>(
    `/workspaces/${workspaceId}/roles`,
    { headers: authHeaders(token) },
  );
  return res.data;
}

export async function updateWorkspaceRoles(
  token: string,
  workspaceId: string,
  roles: Array<{ rank: number; name: string }>,
): Promise<WorkspaceRolesResponse> {
  const api = getApiClient();
  const res = await api.patch<WorkspaceRolesResponse>(
    `/workspaces/${workspaceId}/roles`,
    { roles },
    { headers: authHeaders(token) },
  );
  return res.data;
}
