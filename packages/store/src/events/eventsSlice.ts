import { createSlice } from "@reduxjs/toolkit";

import { logoutThunk } from "../auth/auth.thunks";
import {
  createEventThunk,
  deleteEventThunk,
  endEventThunk,
  fetchEventsThunk,
  startEventThunk,
  updateEventThunk,
} from "./events.thunks";
import type { EventSummary } from "../api/events.api";

export type EventsFetchStatus = "idle" | "loading" | "succeeded" | "failed";

type EventsState = {
  workspaceId: string | null;
  events: EventSummary[];
  fetchStatus: EventsFetchStatus;
  fetchError: string | null;
  /** Drop stale responses when switching workspaces quickly. */
  fetchRequestId: string | null;
};

const initialState: EventsState = {
  workspaceId: null,
  events: [],
  fetchStatus: "idle",
  fetchError: null,
  fetchRequestId: null,
};

const eventsSlice = createSlice({
  name: "events",
  initialState,
  reducers: {
    clearEvents(state) {
      state.workspaceId = null;
      state.events = [];
      state.fetchStatus = "idle";
      state.fetchError = null;
      state.fetchRequestId = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchEventsThunk.pending, (state, action) => {
        const workspaceId = action.meta.arg;
        // Keep prior rows while refetching the same workspace so a racing
        // second fetch doesn't blank the list mid-flight.
        if (state.workspaceId !== workspaceId) {
          state.events = [];
        }
        state.workspaceId = workspaceId;
        state.fetchStatus = "loading";
        state.fetchError = null;
        state.fetchRequestId = action.meta.requestId;
      })
      .addCase(fetchEventsThunk.fulfilled, (state, action) => {
        // Drop stale responses (older requestId or workspace already switched).
        if (state.fetchRequestId !== action.meta.requestId) return;
        if (state.workspaceId !== action.payload.workspaceId) return;
        state.events = action.payload.events;
        state.fetchStatus = "succeeded";
        state.fetchError = null;
      })
      .addCase(fetchEventsThunk.rejected, (state, action) => {
        if (state.fetchRequestId !== action.meta.requestId) return;
        if (state.workspaceId !== action.meta.arg) return;
        state.fetchStatus = "failed";
        state.fetchError = action.payload ?? "Could not load events";
        // Keep any previously shown events for this workspace.
      })
      .addCase(createEventThunk.fulfilled, (state, action) => {
        const { workspaceId, event } = action.payload;
        if (state.workspaceId === workspaceId) {
          state.events = [event, ...state.events];
          state.fetchStatus = "succeeded";
          state.fetchError = null;
        }
      })
      .addCase(updateEventThunk.fulfilled, (state, action) => {
        const { workspaceId, event } = action.payload;
        if (state.workspaceId !== workspaceId) return;
        state.events = state.events.map((row) =>
          row.id === event.id ? { ...row, ...event } : row,
        );
      })
      .addCase(startEventThunk.fulfilled, (state, action) => {
        const { workspaceId, event } = action.payload;
        if (state.workspaceId !== workspaceId) return;
        state.events = state.events.map((row) =>
          row.id === event.id ? { ...row, ...event } : row,
        );
      })
      .addCase(endEventThunk.fulfilled, (state, action) => {
        const { workspaceId, event } = action.payload;
        if (state.workspaceId !== workspaceId) return;
        state.events = state.events.map((row) =>
          row.id === event.id ? { ...row, ...event } : row,
        );
      })
      .addCase(deleteEventThunk.fulfilled, (state, action) => {
        const { workspaceId, eventId } = action.payload;
        if (state.workspaceId === workspaceId) {
          state.events = state.events.filter((event) => event.id !== eventId);
        }
      })
      .addCase(logoutThunk.fulfilled, () => initialState);
  },
});

export const { clearEvents } = eventsSlice.actions;
export const eventsReducer = eventsSlice.reducer;
