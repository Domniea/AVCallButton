import { createSlice } from "@reduxjs/toolkit";

import { logoutThunk } from "../auth/auth.thunks";
import type { WorkspaceInvite } from "../api/invites.api";
import {
  createWorkspaceInviteThunk,
  fetchWorkspaceInvitesThunk,
  resendWorkspaceInviteThunk,
  revokeWorkspaceInviteThunk,
} from "./invites.thunks";

export type InvitesFetchStatus = "idle" | "loading" | "succeeded" | "failed";

type InvitesState = {
  workspaceId: string | null;
  invites: WorkspaceInvite[];
  fetchStatus: InvitesFetchStatus;
  fetchError: string | null;
};

const initialState: InvitesState = {
  workspaceId: null,
  invites: [],
  fetchStatus: "idle",
  fetchError: null,
};

const invitesSlice = createSlice({
  name: "invites",
  initialState,
  reducers: {
    clearInvites() {
      return initialState;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchWorkspaceInvitesThunk.pending, (state, action) => {
        const workspaceId = action.meta.arg;
        if (state.workspaceId !== workspaceId) {
          state.invites = [];
        }
        state.workspaceId = workspaceId;
        state.fetchStatus = "loading";
        state.fetchError = null;
      })
      .addCase(fetchWorkspaceInvitesThunk.fulfilled, (state, action) => {
        if (state.workspaceId !== action.payload.workspaceId) return;
        state.invites = action.payload.invites;
        state.fetchStatus = "succeeded";
        state.fetchError = null;
      })
      .addCase(fetchWorkspaceInvitesThunk.rejected, (state, action) => {
        if (state.workspaceId !== action.meta.arg) return;
        state.fetchStatus = "failed";
        state.fetchError = action.payload ?? "Could not load invites";
      })
      .addCase(createWorkspaceInviteThunk.fulfilled, (state, action) => {
        if (state.workspaceId !== action.payload.workspaceId) return;
        const next = action.payload.invite;
        state.invites = [
          next,
          ...state.invites.filter((row) => row.id !== next.id),
        ];
        state.fetchStatus = "succeeded";
      })
      .addCase(resendWorkspaceInviteThunk.fulfilled, (state, action) => {
        if (state.workspaceId !== action.payload.workspaceId) return;
        const next = action.payload.invite;
        state.invites = state.invites.map((row) =>
          row.id === next.id ? next : row,
        );
      })
      .addCase(revokeWorkspaceInviteThunk.fulfilled, (state, action) => {
        if (state.workspaceId !== action.payload.workspaceId) return;
        state.invites = state.invites.filter(
          (row) => row.id !== action.payload.inviteId,
        );
      })
      .addCase(logoutThunk.fulfilled, () => initialState);
  },
});

export const { clearInvites } = invitesSlice.actions;
export const invitesReducer = invitesSlice.reducer;
