import { getApiClient } from "./client";
import type { Role } from "../permissions";

export type MemberLookupFound = {
  found: true;
  kind: "member" | "pending_invite";
  email: string;
  workspaceRoleId: string;
  workspaceRoleRank: number;
  workspaceRole: string | null;
  workspaceRoleName: string;
  membershipId?: string;
  membershipStatus?: string;
  inviteId?: string;
};

export type MemberLookupNotFound = {
  found: false;
  kind: "none";
  email: string;
};

export type MemberLookupResponse = MemberLookupFound | MemberLookupNotFound;

export type WorkspaceMember = {
  id: string;
  userId: string;
  email: string | null;
  /** From UserProfile when present; otherwise null (UI falls back to email). */
  displayName: string | null;
  status: string;
  joinedAt: string;
  workspaceRoleId: string;
  role: string | null;
  roleRank: number;
  roleName: string;
};

/** Single-email workspace check for assign UI (no member list). */
export async function lookupMemberByEmail(
  token: string,
  workspaceId: string,
  email: string,
): Promise<MemberLookupResponse> {
  const api = getApiClient();
  const res = await api.get<MemberLookupResponse>(
    `/workspaces/${workspaceId}/members/lookup`,
    {
      params: { email },
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  return res.data;
}

export async function fetchWorkspaceMembers(
  token: string,
  workspaceId: string,
): Promise<WorkspaceMember[]> {
  const api = getApiClient();
  const res = await api.get<{ members: WorkspaceMember[] }>(
    `/workspaces/${encodeURIComponent(workspaceId)}/members`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data.members;
}

/** Owner-only workspace tier change (`PATCH .../members/{userId}`). */
export async function updateMemberWorkspaceRole(
  token: string,
  workspaceId: string,
  userId: string,
  role: Role,
): Promise<void> {
  const api = getApiClient();
  await api.patch(
    `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}`,
    { role },
    { headers: { Authorization: `Bearer ${token}` } },
  );
}

/** Owner-only remove from org (`DELETE .../members/{userId}`). */
export async function removeWorkspaceMember(
  token: string,
  workspaceId: string,
  userId: string,
): Promise<void> {
  const api = getApiClient();
  await api.delete(
    `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
}
