import { createAsyncThunk } from "@reduxjs/toolkit";
import { fetchAuthSession } from "aws-amplify/auth";

import {
  createOrgWorkspace,
  fetchWorkspaceRoles,
  fetchWorkspaces,
  updateWorkspace,
  updateWorkspaceRoles,
  type WorkspaceRoleSummary,
  type WorkspaceSummary,
  type WorkspacesListResponse,
} from "../api/workspaces.api";

async function requireToken(): Promise<string> {
  const session = await fetchAuthSession();
  const token = session.tokens?.idToken?.toString();
  if (!token) {
    throw new Error("No session token");
  }
  return token;
}

export const fetchWorkspacesThunk = createAsyncThunk<
  WorkspacesListResponse,
  void,
  { rejectValue: string }
>("workspace/fetchWorkspaces", async (_, { rejectWithValue }) => {
  try {
    const token = await requireToken();
    return await fetchWorkspaces(token);
  } catch (err) {
    console.error("fetchWorkspacesThunk failed:", err);
    return rejectWithValue("Could not load workspaces");
  }
});

export const createOrgWorkspaceThunk = createAsyncThunk<
  WorkspaceSummary,
  { name: string },
  { rejectValue: string }
>("workspace/createOrg", async ({ name }, { rejectWithValue }) => {
  try {
    const token = await requireToken();
    const res = await createOrgWorkspace(token, name);
    return res.workspace;
  } catch (err) {
    console.error("createOrgWorkspaceThunk failed:", err);
    return rejectWithValue("Could not create organization workspace");
  }
});

export const updateWorkspaceThunk = createAsyncThunk<
  WorkspaceSummary,
  { workspaceId: string; name: string },
  { rejectValue: string }
>("workspace/update", async ({ workspaceId, name }, { rejectWithValue }) => {
  try {
    const token = await requireToken();
    const res = await updateWorkspace(token, workspaceId, { name });
    return res.workspace;
  } catch (err) {
    console.error("updateWorkspaceThunk failed:", err);
    return rejectWithValue("Could not update workspace");
  }
});

export const fetchWorkspaceRolesThunk = createAsyncThunk<
  { workspaceId: string; roles: WorkspaceRoleSummary[] },
  { workspaceId: string },
  { rejectValue: string }
>("workspace/fetchRoles", async ({ workspaceId }, { rejectWithValue }) => {
  try {
    const token = await requireToken();
    const res = await fetchWorkspaceRoles(token, workspaceId);
    return { workspaceId, roles: res.roles };
  } catch (err) {
    console.error("fetchWorkspaceRolesThunk failed:", err);
    return rejectWithValue("Could not load workspace roles");
  }
});

export const updateWorkspaceRolesThunk = createAsyncThunk<
  { workspaceId: string; roles: WorkspaceRoleSummary[] },
  { workspaceId: string; roles: Array<{ rank: number; name: string }> },
  { rejectValue: string }
>(
  "workspace/updateRoles",
  async ({ workspaceId, roles }, { rejectWithValue }) => {
    try {
      const token = await requireToken();
      const res = await updateWorkspaceRoles(token, workspaceId, roles);
      return { workspaceId, roles: res.roles };
    } catch (err) {
      console.error("updateWorkspaceRolesThunk failed:", err);
      return rejectWithValue("Could not update role names");
    }
  },
);
