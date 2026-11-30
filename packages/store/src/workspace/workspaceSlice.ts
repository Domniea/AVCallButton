import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { logoutThunk } from "../auth/auth.thunks";
import {
  createOrgWorkspaceThunk,
  fetchWorkspaceRolesThunk,
  fetchWorkspacesThunk,
  updateWorkspaceRolesThunk,
  updateWorkspaceThunk,
} from "./workspace.thunks";
import type {
  WorkspaceRoleSummary,
  WorkspaceSummary,
} from "../api/workspaces.api";

export type WorkspaceFetchStatus = "idle" | "loading" | "succeeded" | "failed";

type WorkspaceState = {
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string | null;
  fetchStatus: WorkspaceFetchStatus;
  fetchError: string | null;
  /** Cached role display names keyed by workspaceId. */
  rolesByWorkspaceId: Record<string, WorkspaceRoleSummary[]>;
};

const initialState: WorkspaceState = {
  workspaces: [],
  activeWorkspaceId: null,
  fetchStatus: "idle",
  fetchError: null,
  rolesByWorkspaceId: {},
};

function pickActiveWorkspaceId(
  previousId: string | null,
  workspaces: WorkspaceSummary[],
): string | null {
  if (workspaces.length === 0) return null;
  const ids = new Set(workspaces.map((w) => w.workspaceId));
  if (previousId && ids.has(previousId)) return previousId;
  const personal = workspaces.find((w) => w.type === "personal");
  return personal?.workspaceId ?? workspaces[0]!.workspaceId;
}

const workspaceSlice = createSlice({
  name: "workspace",
  initialState,
  reducers: {
    setActiveWorkspace(state, action: PayloadAction<string | null>) {
      state.activeWorkspaceId = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchWorkspacesThunk.pending, (state) => {
        state.fetchStatus = "loading";
        state.fetchError = null;
      })
      .addCase(fetchWorkspacesThunk.fulfilled, (state, action) => {
        state.workspaces = action.payload.workspaces;
        state.activeWorkspaceId = pickActiveWorkspaceId(
          state.activeWorkspaceId,
          action.payload.workspaces,
        );
        state.fetchStatus = "succeeded";
        state.fetchError = null;
      })
      .addCase(fetchWorkspacesThunk.rejected, (state, action) => {
        state.fetchStatus = "failed";
        state.fetchError = action.payload ?? "Could not load workspaces";
      })
      .addCase(createOrgWorkspaceThunk.fulfilled, (state, action) => {
        const next = action.payload;
        const without = state.workspaces.filter(
          (w) => w.workspaceId !== next.workspaceId,
        );
        state.workspaces = [next, ...without];
        state.activeWorkspaceId = next.workspaceId;
      })
      .addCase(updateWorkspaceThunk.fulfilled, (state, action) => {
        const next = action.payload;
        state.workspaces = state.workspaces.map((w) =>
          w.workspaceId === next.workspaceId ? { ...w, ...next } : w,
        );
      })
      .addCase(fetchWorkspaceRolesThunk.fulfilled, (state, action) => {
        state.rolesByWorkspaceId[action.payload.workspaceId] =
          action.payload.roles;
      })
      .addCase(updateWorkspaceRolesThunk.fulfilled, (state, action) => {
        state.rolesByWorkspaceId[action.payload.workspaceId] =
          action.payload.roles;
        const myRole = state.workspaces.find(
          (w) => w.workspaceId === action.payload.workspaceId,
        );
        if (myRole) {
          const match = action.payload.roles.find(
            (r) => r.rank === myRole.roleRank,
          );
          if (match) {
            myRole.roleName = match.name;
          }
        }
      })
      .addCase(logoutThunk.fulfilled, () => initialState);
  },
});

export const { setActiveWorkspace } = workspaceSlice.actions;
export const workspaceReducer = workspaceSlice.reducer;
