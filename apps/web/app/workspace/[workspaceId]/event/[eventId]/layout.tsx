"use client";

import { useEffect, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Box, Text } from "@chakra-ui/react";

import type { AppDispatch, RootState } from "@av/store";
import { fetchEventsThunk, fetchWorkspacesThunk } from "@av/store";

import { EventAppShell } from "@/components/event/EventAppShell";

export default function EventLayout({ children }: { children: ReactNode }) {
  const params = useParams();
  const workspaceId = params.workspaceId as string;
  const eventId = params.eventId as string;
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const event = useSelector((state: RootState) =>
    state.events.events.find((e) => e.id === eventId),
  );
  const eventsFetchStatus = useSelector(
    (state: RootState) => state.events.fetchStatus,
  );
  const eventsWorkspaceId = useSelector(
    (state: RootState) => state.events.workspaceId,
  );

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      router.replace("/");
    }
  }, [authStatus, router]);

  useEffect(() => {
    if (authStatus === "authenticated") {
      void dispatch(fetchWorkspacesThunk());
    }
  }, [authStatus, dispatch]);

  useEffect(() => {
    if (authStatus !== "authenticated" || !workspaceId) return;
    if (
      eventsFetchStatus === "idle" ||
      eventsWorkspaceId !== workspaceId
    ) {
      void dispatch(fetchEventsThunk(workspaceId));
    }
  }, [
    authStatus,
    workspaceId,
    eventsFetchStatus,
    eventsWorkspaceId,
    dispatch,
  ]);

  if (authStatus === "idle" || authStatus === "loading") {
    return (
      <Box
        h="100vh"
        bg="bg"
        display="flex"
        alignItems="center"
        justifyContent="center"
      >
        <Text color="gray.500">Checking session…</Text>
      </Box>
    );
  }

  if (authStatus === "unauthenticated") {
    return null;
  }

  return (
    <EventAppShell
      workspaceId={workspaceId}
      eventId={eventId}
      eventName={event?.name}
    >
      {children}
    </EventAppShell>
  );
}
