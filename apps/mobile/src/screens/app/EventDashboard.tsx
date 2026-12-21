import React, { useState } from "react";
import {
  CommonActions,
  useNavigation,
  useRoute,
} from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { BaseBottomSheet } from "../../../components/BaseBottomSheet";
import { BaseButton } from "../../../components/BaseButton";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { EventAlertBoard } from "../../event/EventAlertBoard";
import { EventPacketCard } from "../../event/EventPacketCard";
import { LeadSetupChecklist } from "../../event/LeadSetupChecklist";
import { OverviewPhaseChrome } from "../../event/OverviewPhaseChrome";
import { PostEventSummary } from "../../event/PostEventSummary";
import { resolveEventPhase } from "../../event/eventPhase";
import { unassignedRooms } from "../../event/eventHelpers";
import { useEventPhaseOverride } from "../../hooks/useEventPhaseOverride";
import { useEventScreenData } from "../../event/useEventScreenData";
import {
  shareEventQrPacketPdf,
  type PrintableRoomCallSign,
} from "../../lib/printableRoomCallPdf";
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
  const { muted } = useThemeColors();
  const [manageOpen, setManageOpen] = useState(false);
  const [packetBusy, setPacketBusy] = useState(false);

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

  const shareQrPacket = () => {
    if (!event || event.rooms.length === 0 || packetBusy) return;
    setPacketBusy(true);
    const zoneNameById = new Map(
      event.zones.map((z) => [z.id, z.name] as const),
    );
    const zoneOrder = new Map(
      event.zones.map((z, index) => [z.id, index] as const),
    );
    const rooms: PrintableRoomCallSign[] = [...event.rooms]
      .sort((a, b) => {
        const aZone =
          a.zoneId == null
            ? Number.MAX_SAFE_INTEGER
            : (zoneOrder.get(a.zoneId) ?? Number.MAX_SAFE_INTEGER);
        const bZone =
          b.zoneId == null
            ? Number.MAX_SAFE_INTEGER
            : (zoneOrder.get(b.zoneId) ?? Number.MAX_SAFE_INTEGER);
        if (aZone !== bZone) return aZone - bZone;
        return (
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          a.name.localeCompare(b.name)
        );
      })
      .map((room) => ({
        roomName: room.name,
        callToken: room.callToken,
        eventName: event.name,
        zoneName: room.zoneId
          ? (zoneNameById.get(room.zoneId) ?? null)
          : null,
      }));

    void shareEventQrPacketPdf({ eventName: event.name, rooms })
      .catch((err) => {
        console.error("Failed to share event QR packet:", err);
      })
      .finally(() => setPacketBusy(false));
  };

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
      title: "Event team on roster",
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
          <>
            <LeadSetupChecklist
              checks={setupChecks}
              onManageZones={goZones}
              onManageStaff={goStaff}
            />
            <EventPacketCard
              eventName={event.name}
              rooms={event.rooms}
              zones={event.zones}
            />
          </>
        ) : null}

        {phase === "live" ? (
          <>
            <EventAlertBoard
              workspaceId={workspaceId}
              eventId={eventId}
              enabled={authStatus === "authenticated"}
            />
            <EventPacketCard
              eventName={event.name}
              rooms={event.rooms}
              zones={event.zones}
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
            <EventPacketCard
              eventName={event.name}
              rooms={event.rooms}
              zones={event.zones}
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
            label: "Event team",
            onPress: goStaff,
          },
          {
            key: "settings",
            label: "Event settings",
            onPress: () =>
              navigation.dispatch(
                CommonActions.navigate({ name: "settingsEvent" }),
              ),
          },
          {
            key: "packet",
            label: packetBusy
              ? "Preparing QR packet…"
              : event.rooms.length === 0
                ? "QR packet (no rooms)"
                : `Share QR packet (${event.rooms.length})`,
            onPress: shareQrPacket,
            isDisabled: packetBusy || event.rooms.length === 0,
          },
        ]}
      />
    </>
  );
}
