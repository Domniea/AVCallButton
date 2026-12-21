import { createAsyncThunk } from "@reduxjs/toolkit";
import { getIdToken } from "@av/auth-client";

import {
  assignStaff,
  AssignStaffData,
  deletePendingRosterInvite,
  fetchEventRoster,
  resendPendingRosterInvite,
  updateRosterAssignment,
  type AssignStaffResponse,
  type EventRosterResponse,
  type UpdateRosterAssignmentData,
} from "../api/roster.api";
import {
  assignStaffErrorMessage,
  assignStaffSuccessMessage,
  type AssignStaffApiStatus,
} from "../members/assignStaffOutcome";
import { withRetry } from "../api/retry";
import type { RootState } from "../createStore";
import { canViewRoster } from "../permissions";

export type FetchRosterResult = EventRosterResponse & {
  eventId: string;
};

function workspaceRoleRank(state: RootState): number | null {
  const workspaceId =
    state.events.workspaceId ?? state.workspace.activeWorkspaceId;
  if (!workspaceId) return null;
  const row = state.workspace.workspaces.find(
    (w) => w.workspaceId === workspaceId,
  );
  return row?.roleRank ?? null;
}

export const fetchRosterThunk = createAsyncThunk<
  FetchRosterResult,
  string,
  { rejectValue: string; state: RootState }
>(
  "roster/fetchRoster",
  async (eventId, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      const data = await withRetry(() => fetchEventRoster(token, eventId), {
        attempts: 3,
        delayMs: 600,
      });
      return { eventId, ...data };
    } catch (err) {
      const status =
        err &&
        typeof err === "object" &&
        "response" in err &&
        err.response &&
        typeof err.response === "object" &&
        "status" in err.response
          ? Number(err.response.status)
          : null;
      // Crew (< lead) is not allowed to view roster — skip noisy errors if a
      // call slips past the condition before workspace rank is known.
      if (status !== 403) {
        console.error("fetchRosterThunk failed:", err);
      }
      return rejectWithValue("Could not load event roster");
    }
  },
  {
    condition: (eventId, { getState }) => {
      const state = getState();
      const { auth, roster } = state;
      if (auth.status !== "authenticated" || auth.user == null) {
        return false;
      }
      if (roster.fetchStatus === "loading" && roster.eventId === eventId) {
        return false;
      }
      const rank = workspaceRoleRank(state);
      if (rank != null && !canViewRoster(rank)) {
        return false;
      }
      return true;
    },
  },
);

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

export type AssignStaffThunkResult = {
  eventId: string;
  status: AssignStaffApiStatus;
  message: string;
  email: string;
};

export const assignStaffThunk = createAsyncThunk<
  AssignStaffThunkResult,
  { eventId: string; data: AssignStaffData },
  { rejectValue: string }
>("roster/assignStaff", async ({ eventId, data }, { rejectWithValue }) => {
  try {
    const token = await getIdToken();
    if (!token) {
      return rejectWithValue("No session token");
    }
    const result: AssignStaffResponse = await assignStaff(token, eventId, data);
    const status = result.status;
    if (
      status !== "queued_workspace_and_event_invite" &&
      status !== "reactivated_and_assigned" &&
      status !== "assigned"
    ) {
      return rejectWithValue("Unexpected assign response.");
    }
    return {
      eventId,
      status,
      email: data.email,
      message: assignStaffSuccessMessage(status, data.email),
    };
  } catch (err) {
    console.error("assignStaffThunk failed:", err);
    return rejectWithValue(
      assignStaffErrorMessage(apiErrorMessage(err, "Could not assign staff")),
    );
  }
});

export const updateRosterAssignmentThunk = createAsyncThunk<
  string,
  {
    eventId: string;
    assignmentId: string;
    data: UpdateRosterAssignmentData;
  },
  { rejectValue: string }
>(
  "roster/updateAssignment",
  async ({ eventId, assignmentId, data }, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      await updateRosterAssignment(token, eventId, assignmentId, data);
      return eventId;
    } catch (err) {
      console.error("updateRosterAssignmentThunk failed:", err);
      return rejectWithValue(
        apiErrorMessage(err, "Could not update staff rank"),
      );
    }
  },
);

export const resendPendingInviteThunk = createAsyncThunk<
  string,
  { eventId: string; eventInviteId: string },
  { rejectValue: string }
>(
  "roster/resendPendingInvite",
  async ({ eventId, eventInviteId }, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      await resendPendingRosterInvite(token, eventId, eventInviteId);
      return eventId;
    } catch (err) {
      console.error("resendPendingInviteThunk failed:", err);
      return rejectWithValue(apiErrorMessage(err, "Could not resend invite"));
    }
  },
);

export const deletePendingInviteThunk = createAsyncThunk<
  { eventId: string; eventInviteId: string },
  { eventId: string; eventInviteId: string },
  { rejectValue: string }
>(
  "roster/deletePendingInvite",
  async ({ eventId, eventInviteId }, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      await deletePendingRosterInvite(token, eventId, eventInviteId);
      return { eventId, eventInviteId };
    } catch (err) {
      console.error("deletePendingInviteThunk failed:", err);
      return rejectWithValue(apiErrorMessage(err, "Could not remove invite"));
    }
  },
);