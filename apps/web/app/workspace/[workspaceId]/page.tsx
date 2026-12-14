"use client";

import React, { useEffect, useState } from "react";
import { Badge, Box, HStack, Text, VStack } from "@chakra-ui/react";
import { useParams, useRouter } from "next/navigation";
import { useSelector, useDispatch } from "react-redux";

import type { RootState, AppDispatch } from "@av/store";
import {
  canAccessWorkspaceDash,
  fetchWorkspacesThunk,
  fetchEventsThunk,
  partitionEventsByPhase,
  setActiveWorkspace,
} from "@av/store";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { PageShell } from "@/components/reusable/PageShell";
import { EventPhaseTabs } from "@/components/workspace/EventRail";
import { WorkspaceContent } from "@/components/workspace/WorkspaceContent";
import { ViewModeToggle } from "@/components/ViewModeToggle";
import { useViewMode } from "@/hooks/useViewMode";
import {
  canAccessAdminDash,
  resolveViewMode,
} from "@/lib/viewMode";
import { workspaceDisplayName } from "@/lib/workspaceDisplayName";
import CreateEventModal from "./modals/CreateEventModal";

const CONTENT_MAX_W = "1120px";

export default function WorkspacePage() {
  const params = useParams();
  const workspaceId = params.workspaceId as string;
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const { viewMode, setViewMode } = useViewMode();
  const [isCreateEventOpen, setIsCreateEventOpen] = useState(false);

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const workspaceFetchStatus = useSelector(
    (state: RootState) => state.workspace.fetchStatus,
  );

  const eventsWorkspaceId = useSelector(
    (state: RootState) => state.events.workspaceId,
  );
  const events = useSelector((state: RootState) => state.events.events);
  const eventsFetchStatus = useSelector(
    (state: RootState) => state.events.fetchStatus,
  );
  const eventsFetchError = useSelector(
    (state: RootState) => state.events.fetchError,
  );

  const eventsMatchRoute =
    eventsWorkspaceId === workspaceId && eventsFetchStatus === "succeeded";

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      router.replace("/");
    }
  }, [authStatus, router]);

  useEffect(() => {
    if (
      authStatus === "authenticated" &&
      workspaces.length === 0 &&
      workspaceFetchStatus === "idle"
    ) {
      void dispatch(fetchWorkspacesThunk());
    }
  }, [authStatus, workspaces.length, workspaceFetchStatus, dispatch]);

  useEffect(() => {
    if (!workspaceId) return;
    const ws = workspaces.find((w) => w.workspaceId === workspaceId);
    if (ws) {
      dispatch(setActiveWorkspace(workspaceId));
    }
  }, [workspaceId, workspaces, dispatch]);

  useEffect(() => {
    if (authStatus !== "authenticated" || !workspaceId) return;
    void dispatch(fetchEventsThunk(workspaceId));
  }, [authStatus, workspaceId, dispatch]);

  if (authStatus === "idle" || authStatus === "loading") {
    return (
      <WorkspaceContent title="Overview" maxW={CONTENT_MAX_W}>
        <Text color="gray.500">Checking session…</Text>
      </WorkspaceContent>
    );
  }

  if (authStatus === "unauthenticated") {
    return null;
  }

  const workspace = workspaces.find((w) => w.workspaceId === workspaceId);
  const canToggleAdmin = workspace
    ? canAccessAdminDash(workspace.roleRank)
    : false;
  const effectiveViewMode = workspace
    ? resolveViewMode(workspace.roleRank, viewMode)
    : "admin";

  const onSwitchToCrew = () => {
    setViewMode("crew");
    router.push(`/crew/workspace/${workspaceId}`);
  };

  if (workspaceFetchStatus === "loading" && workspaces.length === 0) {
    return (
      <WorkspaceContent title="Overview" maxW={CONTENT_MAX_W}>
        <Text color="gray.500">Loading workspace…</Text>
      </WorkspaceContent>
    );
  }

  if (workspaceFetchStatus === "succeeded" && !workspace) {
    return (
      <WorkspaceContent title="Overview" maxW={CONTENT_MAX_W}>
        <BaseCard title="Workspace not found" variant="outline" titleAlign="start">
          <Text color="gray.500" mb={3} fontSize="sm">
            You do not have access to this workspace, or the link is invalid.
          </Text>
          <BaseButton
            btnWidth="auto"
            title="Back to dashboard"
            onClick={() => router.push("/dashboard")}
          />
        </BaseCard>
      </WorkspaceContent>
    );
  }

  const canCreateShow = workspace ? canAccessAdminDash(workspace.roleRank) : false;
  const showWorkspaceDash = canAccessWorkspaceDash(workspace);
  const subtitle = workspace ? (
    <HStack flexWrap="wrap" gap={2} pt={0.5}>
      <Badge size="sm">{workspace.type}</Badge>
      {workspace.membershipType === "EXTERNAL" ? (
        <Badge size="sm" variant="outline">
          Event seat
        </Badge>
      ) : null}
      {workspace.role != null ? (
        <Badge size="sm" colorPalette="blue">
          {workspace.role}
        </Badge>
      ) : (
        <Badge size="sm" variant="outline">
          Role pending
        </Badge>
      )}
      <Text fontSize="xs" color="gray.500">
        {workspace.eventCount} event
        {workspace.eventCount === 1 ? "" : "s"}
      </Text>
    </HStack>
  ) : undefined;

  const headerRight = canCreateShow ? (
    <BaseButton
      title="Create event"
      btnWidth="auto"
      onClick={() => setIsCreateEventOpen(true)}
    />
  ) : undefined;

  const buckets =
    eventsMatchRoute && events.length > 0
      ? partitionEventsByPhase(events)
      : null;

  const eventHref = (eventId: string) =>
    `/workspace/${workspaceId}/event/${eventId}`;

  const body = (
    <>
      {canToggleAdmin ? (
        <ViewModeToggle
          viewMode={effectiveViewMode}
          onToggle={onSwitchToCrew}
        />
      ) : null}

      <VStack align="stretch" gap={8}>
        {eventsFetchStatus === "loading" && (
          <Text fontSize="sm" color="gray.500">
            Loading events…
          </Text>
        )}

        {eventsFetchStatus === "failed" && eventsFetchError && (
          <VStack align="start" gap={2}>
            <Text fontSize="sm" color="gray.500">
              {eventsFetchError}
            </Text>
            <BaseButton
              variety="tertiary"
              btnWidth="auto"
              title="Retry"
              onClick={() => void dispatch(fetchEventsThunk(workspaceId))}
            />
          </VStack>
        )}

        {eventsMatchRoute && events.length === 0 && (
          <BoxEmpty
            message={
              showWorkspaceDash
                ? "No events yet. Invite from People, or create an event to get started."
                : "No events yet. Open an event you’re assigned to."
            }
          />
        )}

        {buckets ? (
          <EventPhaseTabs
            live={buckets.live}
            setup={buckets.upcoming}
            history={buckets.history}
            hrefForEvent={eventHref}
          />
        ) : null}
      </VStack>
    </>
  );

  return (
    <>
      <CreateEventModal
        isOpen={isCreateEventOpen}
        onClose={() => setIsCreateEventOpen(false)}
      />
      {showWorkspaceDash ? (
        <WorkspaceContent
          title="Overview"
          subtitle={subtitle}
          headerRight={headerRight}
          maxW={CONTENT_MAX_W}
        >
          {body}
        </WorkspaceContent>
      ) : (
        <PageShell
          title={workspace ? workspaceDisplayName(workspace) : "Events"}
          subtitle={subtitle}
          maxW={CONTENT_MAX_W}
          backHref="/dashboard"
          backLabel="Dashboard"
          headerRight={headerRight}
        >
          {body}
        </PageShell>
      )}
    </>
  );
}

function BoxEmpty({ message }: { message: string }) {
  return (
    <Box
      borderWidth="1px"
      borderStyle="dashed"
      borderColor="cardBorder"
      borderRadius="xl"
      px={5}
      py={8}
    >
      <Text fontSize="sm" color="gray.500">
        {message}
      </Text>
    </Box>
  );
}
