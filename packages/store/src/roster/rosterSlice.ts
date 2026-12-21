import { createSlice } from "@reduxjs/toolkit";

import type {
  RosterAssignment,
  RosterPendingInvite,
} from "../api/roster.api";
import { logoutThunk } from "../auth/auth.thunks";
import { deletePendingInviteThunk, fetchRosterThunk } from "./roster.thunks";

export type RosterFetchStatus = "idle" | "loading" | "succeeded" | "failed";

type RosterState = {
  eventId: string | null;
  assignments: RosterAssignment[];
  pendingInvites: RosterPendingInvite[];
  fetchStatus: RosterFetchStatus;
  fetchError: string | null;
};

const initialState: RosterState = {
  eventId: null,
  assignments: [],
  pendingInvites: [],
  fetchStatus: "idle",
  fetchError: null,
};

const rosterSlice = createSlice({
  name: "roster",
  initialState,
  reducers: {
    clearRoster(state) {
      state.eventId = null;
      state.assignments = [];
      state.pendingInvites = [];
      state.fetchStatus = "idle";
      state.fetchError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchRosterThunk.pending, (state, action) => {
        const nextEventId = action.meta.arg;
        if (state.eventId !== nextEventId) {
          state.assignments = [];
          state.pendingInvites = [];
        }
        state.eventId = nextEventId;
        state.fetchStatus = "loading";
        state.fetchError = null;
      })
      .addCase(fetchRosterThunk.fulfilled, (state, action) => {
        // Ignore stale responses when a newer roster fetch already started.
        if (state.eventId !== action.payload.eventId) return;
        state.assignments = action.payload.assignments;
        state.pendingInvites = action.payload.pendingInvites;
        state.fetchStatus = "succeeded";
        state.fetchError = null;
      })
      .addCase(fetchRosterThunk.rejected, (state, action) => {
        if (state.eventId !== action.meta.arg) return;
        state.fetchStatus = "failed";
        state.fetchError = action.payload ?? "Could not load event roster";
        // Keep prior roster rows for this event when a refresh fails.
      })
      .addCase(deletePendingInviteThunk.fulfilled, (state, action) => {
        if (state.eventId !== action.payload.eventId) return;
        state.pendingInvites = state.pendingInvites.filter(
          (row) => row.id !== action.payload.eventInviteId,
        );
      })
      .addCase(logoutThunk.fulfilled, () => initialState);
  },
});

export const { clearRoster } = rosterSlice.actions;
export const rosterReducer = rosterSlice.reducer;
