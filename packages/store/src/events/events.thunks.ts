import { createAsyncThunk } from "@reduxjs/toolkit";
import { getIdToken } from "@av/auth-client";

import {
  createEvent,
  deleteEvent,
  endEvent,
  fetchEvents,
  startEvent,
  updateEvent,
  type CreateEventInput,
  type EventsListResponse,
  type UpdateEventInput,
} from "../api/events.api";
import { withRetry } from "../api/retry";
import type { RootState } from "../createStore";

export type FetchEventsResult = EventsListResponse & {
  workspaceId: string;
};

export type CreateEventArgs = {
  workspaceId: string;
  data: CreateEventInput;
};

export type UpdateEventArgs = {
  workspaceId: string;
  eventId: string;
  data: UpdateEventInput;
};

export type DeleteEventArgs = {
  workspaceId: string;
  eventId: string;
};

export type EventLifecycleArgs = {
  workspaceId: string;
  eventId: string;
};

type EventLifecycleResult = {
  workspaceId: string;
  event: EventsListResponse["events"][number];
};

export const fetchEventsThunk = createAsyncThunk<
  FetchEventsResult,
  string,
  { rejectValue: string; state: RootState }
>(
  "events/fetchEvents",
  async (workspaceId, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      const data = await withRetry(() => fetchEvents(token, workspaceId), {
        attempts: 3,
        delayMs: 600,
      });
      return { workspaceId, events: data.events };
    } catch (err) {
      console.error("fetchEventsThunk failed:", err);
      return rejectWithValue("Could not load events");
    }
  },
  {
    // One in-flight list per workspace — overlapping calls were cancelling
    // each other's fulfilled handlers and leaving the UI stuck on loading.
    condition: (workspaceId, { getState }) => {
      const { events, auth } = getState();
      if (auth.status !== "authenticated") return false;
      if (
        events.workspaceId === workspaceId &&
        events.fetchStatus === "loading"
      ) {
        return false;
      }
      return true;
    },
  },
);

export const createEventThunk = createAsyncThunk<
  { workspaceId: string; event: EventsListResponse["events"][number] },
  CreateEventArgs,
  { rejectValue: string; state: RootState }
>(
  "events/createEvent",
  async ({ workspaceId, data }, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      const { event } = await createEvent(token, workspaceId, data);
      return { workspaceId, event };
    } catch (err) {
      console.error("createEventThunk failed:", err);
      return rejectWithValue("Could not create show");
    }
  },
  {
    condition: (_, { getState }) => {
      const { auth } = getState();
      return auth.status === "authenticated" && auth.user != null;
    },
  },
);

export const updateEventThunk = createAsyncThunk<
  {
    workspaceId: string;
    event: EventsListResponse["events"][number];
  },
  UpdateEventArgs,
  { rejectValue: string; state: RootState }
>(
  "events/updateEvent",
  async ({ workspaceId, eventId, data }, { rejectWithValue, getState }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      const { event } = await updateEvent(token, eventId, data);
      const existing = getState().events.events.find((e) => e.id === eventId);
      return {
        workspaceId,
        event: {
          ...event,
          zones: existing?.zones ?? [],
          rooms: existing?.rooms ?? [],
        },
      };
    } catch (err) {
      console.error("updateEventThunk failed:", err);
      return rejectWithValue("Could not update event");
    }
  },
  {
    condition: (_, { getState }) => {
      const { auth } = getState();
      return auth.status === "authenticated" && auth.user != null;
    },
  },
);

export const deleteEventThunk = createAsyncThunk<
  DeleteEventArgs,
  DeleteEventArgs,
  { rejectValue: string; state: RootState }
>(
  "events/deleteEvent",
  async ({ workspaceId, eventId }, { rejectWithValue }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      await deleteEvent(token, eventId);
      return { workspaceId, eventId };
    } catch (err) {
      console.error("deleteEventThunk failed:", err);
      return rejectWithValue("Could not delete event");
    }
  },
  {
    condition: (_, { getState }) => {
      const { auth } = getState();
      return auth.status === "authenticated" && auth.user != null;
    },
  },
);

export const startEventThunk = createAsyncThunk<
  EventLifecycleResult,
  EventLifecycleArgs,
  { rejectValue: string; state: RootState }
>(
  "events/startEvent",
  async ({ workspaceId, eventId }, { rejectWithValue, getState }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      const { event } = await startEvent(token, eventId);
      const existing = getState().events.events.find((e) => e.id === eventId);
      return {
        workspaceId,
        event: {
          ...event,
          zones: existing?.zones ?? [],
          rooms: existing?.rooms ?? [],
        },
      };
    } catch (err) {
      console.error("startEventThunk failed:", err);
      return rejectWithValue("Could not start event");
    }
  },
  {
    condition: (_, { getState }) => {
      const { auth } = getState();
      return auth.status === "authenticated" && auth.user != null;
    },
  },
);

export const endEventThunk = createAsyncThunk<
  EventLifecycleResult,
  EventLifecycleArgs,
  { rejectValue: string; state: RootState }
>(
  "events/endEvent",
  async ({ workspaceId, eventId }, { rejectWithValue, getState }) => {
    try {
      const token = await getIdToken();
      if (!token) {
        return rejectWithValue("No session token");
      }
      const { event } = await endEvent(token, eventId);
      const existing = getState().events.events.find((e) => e.id === eventId);
      return {
        workspaceId,
        event: {
          ...event,
          zones: existing?.zones ?? [],
          rooms: existing?.rooms ?? [],
        },
      };
    } catch (err) {
      console.error("endEventThunk failed:", err);
      return rejectWithValue("Could not end event");
    }
  },
  {
    condition: (_, { getState }) => {
      const { auth } = getState();
      return auth.status === "authenticated" && auth.user != null;
    },
  },
);
