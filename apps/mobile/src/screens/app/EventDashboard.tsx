import React, { useState } from "react";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { BaseBottomSheet } from "../../../components/BaseBottomSheet";
import { BaseButton } from "../../../components/BaseButton";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { EventAlertBoard } from "../../event/EventAlertBoard";
import { LeadSetupChecklist } from "../../event/LeadSetupChecklist";
import { OverviewPhaseChrome } from "../../event/OverviewPhaseChrome";
import { PostEventSummary } from "../../event/PostEventSummary";
import { resolveEventPhase } from "../../event/eventPhase";
import { unassignedRooms } from "../../event/eventHelpers";
import { useEventPhaseOverride } from "../../hooks/useEventPhaseOverride";
import { useEventScreenData } from "../../event/useEventScreenData";
import type { DashStackParamList } from "../../navigation/types";

type EventDashboardNav = NativeStackNavigationProp<
  DashStackParamList,
  "eventHome"
>;
type EventDashboardRoute = RouteProp<DashStackParamList, "eventHome">;

/** Lead Overview — content switches by event phase (pre / live / post). */
export default function EventDashboard() {
  const navigation = useNavigation<EventDashboardNav>();
  const route = useRoute<EventDashboardRoute>();
  const { workspaceId, eventId } = route.params;
  const [manageOpen, setManageOpen] = useState(false);

  const {
    authStatus,
    event,
    eventsFetchStatus,
    assignments,
    pendingInvites,
    rosterMatchesEvent,
  } = useEventScreenData(workspaceId, eventId);
  const { override: phaseOverride } = useEventPhaseOverride();

  if (authStatus === "idle" || authStatus === "loading") {
    return <LoadingScreen message="Checking session…" />;
  }

  if (!event && eventsFetchStatus === "succeeded") {
    return <LoadingScreen message="Event not found" />;
  }

  if (!event) {
    return <LoadingScreen message="Loading event…" />;
  }

  const phase = resolveEventPhase(event, phaseOverride);
  const unassignedCount = unassignedRooms(event.rooms).length;
  const roomCount = event.rooms.length;
  const zoneCount = event.zones.length;
  const staffCount = rosterMatchesEvent ? assignments.length : 0;
  const pendingCount = rosterMatchesEvent ? pendingInvites.length : 0;
  // Creator is auto-rostered — "staff ready" means someone else (or a pending invite).
  const staffReady = staffCount > 1 || pendingCount > 0;
  const coverageAssignments =
    event.rooms.reduce((n, room) => n + (room.coverageCount ?? 0), 0) +
    event.zones.reduce((n, zone) => n + (zone.coverageCount ?? 0), 0);
  const coverageReady = coverageAssignments > 0;

  const structureHint = [
    `${zoneCount} zone${zoneCount === 1 ? "" : "s"}`,
    `${roomCount} room${roomCount === 1 ? "" : "s"}`,
    unassignedCount > 0 ? `${unassignedCount} not in a zone` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const goZones = () =>
    navigation.navigate("eventZones", { workspaceId, eventId });
  const goStaff = () =>
    navigation.navigate("eventStaff", { workspaceId, eventId });

  const setupChecks = [
    {
      id: "spaces",
      title: "Zones & rooms",
      subtitle:
        roomCount > 0
          ? structureHint
          : "Create the floor plan — add rooms (zones optional)",
      done: roomCount > 0,
      onPress: goZones,
    },
    {
      id: "staff",
      title: "Staff on roster",
      subtitle: staffReady
        ? `${staffCount} on roster${pendingCount > 0 ? ` · ${pendingCount} pending` : ""}`
        : "Invite or assign at least one other person",
      done: staffReady,
      onPress: goStaff,
    },
    {
      id: "coverage",
      title: "Coverage",
      subtitle: coverageReady
        ? `${coverageAssignments} assignment${coverageAssignments === 1 ? "" : "s"} on rooms/zones`
        : "Assign at least one tech to a room or zone",
      done: coverageReady,
      onPress: goZones,
    },
  ];

  return (
    <>
      <ScreenLayout title={event.name} maxW="720">
        <OverviewPhaseChrome
          status={event.status}
          phase={phase}
          hint={structureHint}
          overridden={phaseOverride != null}
        />

        {phase === "pre" ? (
          <LeadSetupChecklist
            checks={setupChecks}
            onManageZones={goZones}
            onManageStaff={goStaff}
          />
        ) : null}

        {phase === "live" ? (
          <>
            <EventAlertBoard
              workspaceId={workspaceId}
              eventId={eventId}
              enabled={authStatus === "authenticated"}
            />
            <BaseButton
              title="Manage"
              variety="tertiary"
              btnWidth="auto"
              onPress={() => setManageOpen(true)}
            />
          </>
        ) : null}

        {phase === "post" ? (
          <>
            <PostEventSummary
              eventName={event.name}
              cancelled={event.status?.toUpperCase() === "CANCELLED"}
              showMetricsStub
            />
            <EventAlertBoard
              workspaceId={workspaceId}
              eventId={eventId}
              enabled={authStatus === "authenticated"}
            />
            <BaseButton
              title="Manage"
              variety="tertiary"
              btnWidth="auto"
              onPress={() => setManageOpen(true)}
            />
          </>
        ) : null}
      </ScreenLayout>

      <BaseBottomSheet
        isOpen={manageOpen}
        onClose={() => setManageOpen(false)}
        title="Manage event"
        items={[
          {
            key: "zones",
            label: "Zones & rooms",
            onPress: goZones,
          },
          {
            key: "staff",
            label: "Staff",
            onPress: goStaff,
          },
        ]}
      />
    </>
  );
}
