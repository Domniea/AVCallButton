import React, { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { VStack, Text } from "../../../components/ui/layout";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";

import type { RootState } from "@av/store";
import { hasPermissionForRank } from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ListRow } from "../../../components/ListRow";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { SectionHeader } from "../../../components/SectionHeader";
import { useThemeColors } from "../../../hooks/useThemeColors";
import AssignCoverageModal from "./AssignCoverageModal";
import AssignRoomsToZoneModal from "./AssignRoomsToZoneModal";
import { CoverageList } from "../../event/EventUi";
import { removingMembershipIdFor, roomsForZone } from "../../event/eventHelpers";
import { useEventCoverage } from "../../event/useEventCoverage";
import { useEventScreenData } from "../../event/useEventScreenData";
import type { DashStackParamList } from "../../navigation/types";

type ZoneDetailNav = NativeStackNavigationProp<
  DashStackParamList,
  "zoneDetail"
>;
type ZoneDetailRoute = RouteProp<DashStackParamList, "zoneDetail">;

export default function ZoneDetailScreen() {
  const navigation = useNavigation<ZoneDetailNav>();
  const route = useRoute<ZoneDetailRoute>();
  const { workspaceId, eventId, zoneId } = route.params;
  const { muted, text } = useThemeColors();
  const [assignCoverageModalOpen, setAssignCoverageModalOpen] = useState(false);
  const [assignRoomsOpen, setAssignRoomsOpen] = useState(false);

  const {
    authStatus,
    event,
    eventsFetchStatus,
    assignments,
    rosterMatchesEvent,
  } = useEventScreenData(workspaceId, eventId);

  const roleRank = useSelector((state: RootState) => {
    const ws = state.workspace.workspaces.find(
      (w) => w.workspaceId === workspaceId,
    );
    return ws?.roleRank ?? 0;
  });
  const canManageRooms = hasPermissionForRank(roleRank, "event:update");

  const coverageScope = useMemo(() => {
    if (!event) return { zoneIds: [zoneId], roomIds: [] as string[] };
    return {
      zoneIds: [zoneId],
      roomIds: roomsForZone(event.rooms, zoneId).map((room) => room.id),
    };
  }, [event, zoneId]);

  const {
    zoneCoverage,
    roomCoverage,
    coverageActionError,
    coverageLoadError,
    coverageLoading,
    loadCoverage,
    removingCoverage,
    handleCoverageAssigned,
    handleRemoveCoverage,
  } = useEventCoverage(eventId, event, coverageScope);

  if (authStatus === "idle" || authStatus === "loading") {
    return <LoadingScreen message="Checking session…" />;
  }

  if (!event && eventsFetchStatus === "succeeded") {
    return <LoadingScreen message="Event not found" />;
  }

  if (!event) {
    return <LoadingScreen message="Loading event…" />;
  }

  const zone = event.zones.find((z) => z.id === zoneId);
  if (!zone) {
    return (
      <ScreenLayout title="Zone not found" maxW="720">
        <Text fontSize="sm" color={muted}>
          This zone may have been removed.
        </Text>
      </ScreenLayout>
    );
  }

  const zoneRooms = roomsForZone(event.rooms, zone.id);
  const movableRoomCount = event.rooms.filter(
    (room) => room.zoneId !== zone.id,
  ).length;
  const roster = rosterMatchesEvent ? assignments : [];
  const zoneTarget = { kind: "zone" as const, id: zone.id, name: zone.name };
  const zoneRows = zoneCoverage[zone.id] ?? [];

  return (
    <>
      <ScreenLayout title={zone.name} subtitle={event.name} maxW="720">
        {coverageActionError ? (
          <Text fontSize="sm" color="red.500">
            {coverageActionError}
          </Text>
        ) : null}

        {coverageLoadError ? (
          <VStack space={2}>
            <Text fontSize="sm" color="red.500">
              {coverageLoadError}
            </Text>
            <BaseButton
              title="Retry"
              variety="tertiary"
              btnWidth="auto"
              onPress={() => void loadCoverage()}
            />
          </VStack>
        ) : null}

        <BaseCard variant="outline">
          {coverageLoading && zoneRows.length === 0 ? (
            <VStack space={2}>
              <Text fontSize="sm" fontWeight="semibold" color={text}>
                Zone coverage
              </Text>
              <Text fontSize="sm" color={muted}>
                Loading coverage…
              </Text>
            </VStack>
          ) : (
            <CoverageList
              rows={zoneRows}
              roster={roster}
              label="Zone coverage"
              onAdd={() => setAssignCoverageModalOpen(true)}
              onRemove={(membershipId) =>
                void handleRemoveCoverage(zoneTarget, membershipId)
              }
              removingMembershipId={removingMembershipIdFor(
                removingCoverage,
                "zone",
                zone.id,
              )}
            />
          )}
        </BaseCard>

        <VStack space={3}>
          <SectionHeader>
            {zoneRooms.length === 0 ? "Rooms" : `Rooms (${zoneRooms.length})`}
          </SectionHeader>

          {canManageRooms ? (
            <BaseButton
              title="Add existing rooms"
              variety="secondary"
              btnWidth="auto"
              isDisabled={movableRoomCount === 0}
              onPress={() => setAssignRoomsOpen(true)}
            />
          ) : null}

          {zoneRooms.length === 0 ? (
            <BaseCard variant="outline">
              <Text fontSize="sm" color={muted}>
                No rooms in this zone yet. Move existing rooms in, or create a
                new room from the zones list.
              </Text>
            </BaseCard>
          ) : (
            zoneRooms.map((room) => {
              const coverageCount = (roomCoverage[room.id] ?? []).length;
              const subtitle = coverageLoading
                ? "Loading coverage…"
                : coverageCount > 0
                  ? `${coverageCount} staff assigned`
                  : "No coverage yet";

              return (
                <ListRow
                  key={room.id}
                  title={room.name}
                  subtitle={subtitle}
                  meta="Manage room coverage"
                  onPress={() =>
                    navigation.navigate("roomDetail", {
                      workspaceId,
                      eventId,
                      roomId: room.id,
                    })
                  }
                />
              );
            })
          )}
        </VStack>
      </ScreenLayout>

      <AssignCoverageModal
        isOpen={assignCoverageModalOpen}
        eventId={eventId}
        target={zoneTarget}
        onClose={() => setAssignCoverageModalOpen(false)}
        onAssigned={handleCoverageAssigned}
      />
      <AssignRoomsToZoneModal
        isOpen={assignRoomsOpen}
        workspaceId={workspaceId}
        eventId={eventId}
        zoneId={zone.id}
        zoneName={zone.name}
        onClose={() => setAssignRoomsOpen(false)}
      />
    </>
  );
}
