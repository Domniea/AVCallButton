import { createAsyncThunk } from "@reduxjs/toolkit";
import { getIdToken } from "@av/auth-client";

import {
  createWorkspaceInvite,
  fetchWorkspaceInvites,
  resendWorkspaceInvite,
  revokeWorkspaceInvite,
  type WorkspaceInvite,
} from "../api/invites.api";
import type { Role } from "../permissions";

function apiErrorMessage(err: unknown, fallback: string): string {
  if (
    err &&
    typeof err === "object" &&
    "response" in err &&
    err.response &&
    typeof err.response === "object" &&
    "data" in err.response &&
    err.response.data &&
    typeof err.response.data === "object" &&
    "error" in err.response.data &&
    typeof err.response.data.error === "string"
  ) {
    return err.response.data.error;
  }
  return fallback;
}

export const fetchWorkspaceInvitesThunk = createAsyncThunk<
  { workspaceId: string; invites: WorkspaceInvite[] },
  string,
  { rejectValue: string }
>("invites/fetchWorkspaceInvites", async (workspaceId, { rejectWithValue }) => {
  try {
    const token = await getIdToken();
    if (!token) return rejectWithValue("No session token");
    const data = await fetchWorkspaceInvites(token, workspaceId);
    return { workspaceId, invites: data.invites };
  } catch (err) {
    console.error("fetchWorkspaceInvitesThunk failed:", err);
    return rejectWithValue(apiErrorMessage(err, "Could not load invites"));
  }
});

export const createWorkspaceInviteThunk = createAsyncThunk<
  { workspaceId: string; invite: WorkspaceInvite },
  { workspaceId: string; email: string; role: Role },
  { rejectValue: string }
>(
  "invites/createWorkspaceInvite",
  async ({ workspaceId, email, role }, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) return rejectWithValue("No session token");
      const { invite } = await createWorkspaceInvite(token, workspaceId, {
        email,
        role,
      });
      return { workspaceId, invite };
    } catch (err) {
      console.error("createWorkspaceInviteThunk failed:", err);
      return rejectWithValue(apiErrorMessage(err, "Could not send invite"));
    }
  },
);

export const resendWorkspaceInviteThunk = createAsyncThunk<
  { workspaceId: string; invite: WorkspaceInvite },
  { workspaceId: string; inviteId: string },
  { rejectValue: string }
>(
  "invites/resendWorkspaceInvite",
  async ({ workspaceId, inviteId }, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) return rejectWithValue("No session token");
      const { invite } = await resendWorkspaceInvite(
        token,
        workspaceId,
        inviteId,
      );
      return { workspaceId, invite };
    } catch (err) {
      console.error("resendWorkspaceInviteThunk failed:", err);
      return rejectWithValue(apiErrorMessage(err, "Could not resend invite"));
    }
  },
);

export const revokeWorkspaceInviteThunk = createAsyncThunk<
  { workspaceId: string; inviteId: string },
  { workspaceId: string; inviteId: string },
  { rejectValue: string }
>(
  "invites/revokeWorkspaceInvite",
  async ({ workspaceId, inviteId }, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) return rejectWithValue("No session token");
      await revokeWorkspaceInvite(token, workspaceId, inviteId);
      return { workspaceId, inviteId };
    } catch (err) {
      console.error("revokeWorkspaceInviteThunk failed:", err);
      return rejectWithValue(apiErrorMessage(err, "Could not revoke invite"));
    }
  },
);
