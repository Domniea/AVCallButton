"use client";

import React, { useEffect, useState } from "react";
import { Badge, HStack, Text, VStack } from "@chakra-ui/react";
import { useParams, useRouter } from "next/navigation";
import { useSelector, useDispatch } from "react-redux";

import type { RootState, AppDispatch } from "@av/store";
import {
  canAccessWorkspaceDash,
  fetchWorkspacesThunk,
  fetchEventsThunk,
  partitionEventsByPhase,
  phaseLabel,
  resolveEventPhase,
  setActiveWorkspace,
  type EventSummary,
} from "@av/store";
import { AdminListRow } from "@/components/reusable/AdminListRow";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { PageShell, SectionLabel } from "@/components/reusable/PageShell";
import { WorkspaceContent } from "@/components/workspace/WorkspaceContent";
import { ViewModeToggle } from "@/components/ViewModeToggle";
import { useViewMode } from "@/hooks/useViewMode";
import {
  canAccessAdminDash,
  resolveViewMode,
} from "@/lib/viewMode";
import { workspaceDisplayName } from "@/lib/workspaceDisplayName";
import CreateEventModal from "./modals/CreateEventModal";

function eventRowMeta(ev: EventSummary): string {
  return [
    ev.startTime ? new Date(ev.startTime).toLocaleString() : null,
    `${ev.zones.length} zone${ev.zones.length === 1 ? "" : "s"}`,
    `${ev.rooms.length} room${ev.rooms.length === 1 ? "" : "s"}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function phaseBadgePalette(
  phase: ReturnType<typeof resolveEventPhase>,
): "green" | "orange" | "gray" {
  if (phase === "live") return "green";
  if (phase === "pre") return "orange";
  return "gray";
}

function EventSection({
  label,
  hint,
  empty,
  events,
  workspaceId,
}: {
  label: string;
  hint?: string;
  empty: string;
  events: EventSummary[];
  workspaceId: string;
}) {
  return (
    <VStack align="stretch" gap={2}>
      <HStack justify="space-between" align="baseline" gap={2}>
        <SectionLabel>
          {label}
          {events.length > 0 ? ` · ${events.length}` : ""}
        </SectionLabel>
        {hint ? (
          <Text fontSize="xs" color="gray.500">
            {hint}
          </Text>
        ) : null}
      </HStack>
      {events.length === 0 ? (
        <Text fontSize="sm" color="gray.500">
          {empty}
        </Text>
      ) : (
        events.map((ev) => {
          const phase = resolveEventPhase(ev);
          return (
            <AdminListRow
              key={ev.id}
              title={ev.name}
              subtitle={eventRowMeta(ev)}
              href={`/workspace/${workspaceId}/event/${ev.id}`}
              rightElement={
                <Badge size="sm" colorPalette={phaseBadgePalette(phase)}>
                  {ev.status === "CANCELLED"
                    ? "Cancelled"
                    : phaseLabel(phase)}
                </Badge>
              }
            />
          );
        })
      )}
    </VStack>
  );
}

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
      <WorkspaceContent title="Overview">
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
      <WorkspaceContent title="Overview">
        <Text color="gray.500">Loading workspace…</Text>
      </WorkspaceContent>
    );
  }

  if (workspaceFetchStatus === "succeeded" && !workspace) {
    return (
      <WorkspaceContent title="Overview">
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

  const body = (
    <>
      {canToggleAdmin ? (
        <ViewModeToggle
          viewMode={effectiveViewMode}
          onToggle={onSwitchToCrew}
        />
      ) : null}

      <VStack align="stretch" gap={5}>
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
          <Text fontSize="sm" color="gray.500">
            {showWorkspaceDash
              ? "No events yet. Invite from People, or create an event to get started."
              : "No events yet. Open an event you’re assigned to."}
          </Text>
        )}

        {buckets ? (
          <>
            <EventSection
              label="Live"
              hint="Active now"
              empty="Nothing live right now."
              events={buckets.live}
              workspaceId={workspaceId}
            />
            <EventSection
              label="Upcoming"
              hint="In setup"
              empty="No upcoming events."
              events={buckets.upcoming}
              workspaceId={workspaceId}
            />
            <EventSection
              label="History"
              hint="Metrics & post-event"
              empty="Past events will land here with metrics and wrap-up."
              events={buckets.history}
              workspaceId={workspaceId}
            />
          </>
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
        >
          {body}
        </WorkspaceContent>
      ) : (
        <PageShell
          title={workspace ? workspaceDisplayName(workspace) : "Events"}
          subtitle={subtitle}
          maxW="720px"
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
