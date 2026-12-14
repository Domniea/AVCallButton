import { getApiClient } from "./client";
import type { Role } from "../permissions";

export type WorkspaceInvite = {
  id: string;
  email: string;
  status: string;
  expiresAt: string;
  workspaceId: string;
  workspaceRoleId: string;
  invitedBy: string;
  createdAt: string;
  membershipType: string;
  role: string | null;
  roleRank: number;
  roleName: string;
};

export async function fetchWorkspaceInvites(
  token: string,
  workspaceId: string,
): Promise<{ invites: WorkspaceInvite[] }> {
  const api = getApiClient();
  const res = await api.get<{ invites: WorkspaceInvite[] }>(
    `/workspaces/${workspaceId}/invites`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function createWorkspaceInvite(
  token: string,
  workspaceId: string,
  data: { email: string; role: Role },
): Promise<{ invite: WorkspaceInvite }> {
  const api = getApiClient();
  const res = await api.post<{ invite: WorkspaceInvite }>(
    `/workspaces/${workspaceId}/invites`,
    data,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function resendWorkspaceInvite(
  token: string,
  workspaceId: string,
  inviteId: string,
): Promise<{ resent: true; invite: WorkspaceInvite }> {
  const api = getApiClient();
  const res = await api.post<{ resent: true; invite: WorkspaceInvite }>(
    `/workspaces/${workspaceId}/invites/${encodeURIComponent(inviteId)}/resend`,
    {},
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function revokeWorkspaceInvite(
  token: string,
  workspaceId: string,
  inviteId: string,
): Promise<void> {
  const api = getApiClient();
  await api.patch(
    `/workspaces/${workspaceId}/invites/${encodeURIComponent(inviteId)}/revoke`,
    {},
    { headers: { Authorization: `Bearer ${token}` } },
  );
}
