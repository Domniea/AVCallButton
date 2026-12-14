"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Badge, Box, HStack, Text, VStack } from "@chakra-ui/react";
import { fetchAuthSession } from "aws-amplify/auth";

import type { AppDispatch, RootState } from "@av/store";
import {
  fetchRosterThunk,
  fetchRoomCoverage,
  fetchZoneCoverage,
  hasPermissionForRank,
  personLabel,
  removeZoneCoverage,
  type RoomCoverage,
  type ZoneCoverage,
} from "@av/store";

import AssignCoverageModal, {
  type CoverageTarget,
} from "../../modals/AssignCoverageModal";
import AddRoomModal from "../../modals/AddRoomModal";
import AssignRoomsToZoneModal from "../../modals/AssignRoomsToZoneModal";
import { AdminListRow } from "@/components/reusable/AdminListRow";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { EventContent } from "@/components/event/EventContent";
import { SectionLabel } from "@/components/reusable/PageShell";

function coverageLabel(
  row: ZoneCoverage | RoomCoverage,
  rosterLabels: Map<string, string>,
) {
  const label =
    personLabel({
      displayName: row.membership.displayName,
      email: row.membership.email,
      fallback: "",
    }) ||
    rosterLabels.get(row.membershipId) ||
    "Staff";
  return `${label} · rank ${row.eventRank}`;
}

export default function ZoneDetailPage() {
  const params = useParams();
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const workspaceId = params.workspaceId as string;
  const eventId = params.eventId as string;
  const zoneId = params.zoneId as string;
  const authStatus = useSelector((state: RootState) => state.auth.status);

  const [assignOpen, setAssignOpen] = useState(false);
  const [addRoomOpen, setAddRoomOpen] = useState(false);
  const [assignRoomsOpen, setAssignRoomsOpen] = useState(false);
  const [zoneRows, setZoneRows] = useState<ZoneCoverage[]>([]);
  const [roomCoverage, setRoomCoverage] = useState<
    Record<string, RoomCoverage[]>
  >({});
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [removingMembershipId, setRemovingMembershipId] = useState<
    string | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const event = useSelector((state: RootState) =>
    state.events.events.find((e) => e.id === eventId),
  );
  const eventsFetchStatus = useSelector(
    (state: RootState) => state.events.fetchStatus,
  );
  const assignments = useSelector(
    (state: RootState) => state.roster.assignments,
  );
  const rosterEventId = useSelector((state: RootState) => state.roster.eventId);
  const rosterLabels = useMemo(() => {
    const map = new Map<string, string>();
    if (rosterEventId !== eventId) return map;
    for (const a of assignments) {
      map.set(
        a.membershipId,
        personLabel({ displayName: a.displayName, email: a.email }),
      );
    }
    return map;
  }, [assignments, rosterEventId, eventId]);

  const workspace = useSelector((state: RootState) =>
    state.workspace.workspaces.find((w) => w.workspaceId === workspaceId),
  );
  const canManageRooms = workspace
    ? hasPermissionForRank(workspace.roleRank, "event:update")
    : false;

  const zone = event?.zones.find((z) => z.id === zoneId);
  const zoneRooms = useMemo(
    () => event?.rooms.filter((room) => room.zoneId === zoneId) ?? [],
    [event, zoneId],
  );
  const movableRoomCount =
    event?.rooms.filter((room) => room.zoneId !== zoneId).length ?? 0;

  const zoneTarget: CoverageTarget = {
    kind: "zone",
    id: zoneId,
    name: zone?.name ?? "Zone",
  };

  const loadCoverage = useCallback(async () => {
    setCoverageLoading(true);
    setActionError(null);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) return;

      const [{ coverage: zoneCoverage }, roomSettled] = await Promise.all([
        fetchZoneCoverage(token, eventId, zoneId),
        Promise.allSettled(
          zoneRooms.map(async (room) => {
            const { coverage } = await fetchRoomCoverage(
              token,
              eventId,
              room.id,
            );
            return [room.id, coverage] as const;
          }),
        ),
      ]);

      setZoneRows(zoneCoverage);
      const rooms: Record<string, RoomCoverage[]> = {};
      for (const result of roomSettled) {
        if (result.status === "fulfilled") {
          const [id, coverage] = result.value;
          rooms[id] = coverage;
        }
      }
      setRoomCoverage(rooms);
    } catch (err) {
      console.error("Failed to load zone detail coverage:", err);
      setActionError("Could not load coverage.");
    } finally {
      setCoverageLoading(false);
    }
  }, [eventId, zoneId, zoneRooms]);

  useEffect(() => {
    if (authStatus === "authenticated" && eventId) {
      void dispatch(fetchRosterThunk(eventId));
    }
  }, [authStatus, eventId, dispatch]);

  useEffect(() => {
    if (event && zone) void loadCoverage();
  }, [event, zone, loadCoverage]);

  const handleRemove = useCallback(
    async (membershipId: string) => {
      setRemovingMembershipId(membershipId);
      setActionError(null);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) return;
        await removeZoneCoverage(token, eventId, zoneId, membershipId);
        setZoneRows((prev) =>
          prev.filter((row) => row.membershipId !== membershipId),
        );
      } catch (err) {
        console.error(err);
        setActionError("Could not remove coverage.");
      } finally {
        setRemovingMembershipId(null);
      }
    },
    [eventId, zoneId],
  );

  if (!event && eventsFetchStatus === "succeeded") {
    return (
      <EventContent title="Zone">
        <Text color="gray.500">Event not found.</Text>
      </EventContent>
    );
  }

  if (!event) {
    return (
      <EventContent title="Zone">
        <Text color="gray.500">Loading…</Text>
      </EventContent>
    );
  }

  if (!zone) {
    return (
      <EventContent
        title="Zone not found"
        headerRight={
          <BaseButton
            variety="tertiary"
            title="Back to zones"
            btnWidth="auto"
            onClick={() =>
              router.push(`/workspace/${workspaceId}/event/${eventId}/zones`)
            }
          />
        }
      >
        <Text color="gray.500">This zone may have been removed.</Text>
      </EventContent>
    );
  }

  const base = `/workspace/${workspaceId}/event/${eventId}`;

  return (
    <>
      <AssignCoverageModal
        isOpen={assignOpen}
        target={zoneTarget}
        onClose={() => setAssignOpen(false)}
        onAssigned={() => {
          void loadCoverage();
          setAssignOpen(false);
        }}
      />
      <AddRoomModal
        isOpen={addRoomOpen}
        onClose={() => setAddRoomOpen(false)}
      />
      <AssignRoomsToZoneModal
        isOpen={assignRoomsOpen}
        zoneId={zone.id}
        zoneName={zone.name}
        onClose={() => setAssignRoomsOpen(false)}
      />

      <EventContent
        title={zone.name}
        subtitle={
          <HStack gap={2} pt={0.5} flexWrap="wrap">
            <Badge size="sm" variant="outline">
              {zoneRooms.length} room{zoneRooms.length === 1 ? "" : "s"}
            </Badge>
            <Badge size="sm" variant="outline" colorPalette="gray">
              {zoneRows.length} on zone coverage
            </Badge>
          </HStack>
        }
        headerRight={
          <>
            <BaseButton
              variety="tertiary"
              title="← Zones"
              btnWidth="auto"
              onClick={() => router.push(`${base}/zones`)}
            />
            <BaseButton
              variety="secondary"
              title="Assign crew"
              btnWidth="auto"
              onClick={() => setAssignOpen(true)}
            />
            {canManageRooms ? (
              <BaseButton
                variety="secondary"
                title="Add existing rooms"
                btnWidth="auto"
                disabled={movableRoomCount === 0}
                onClick={() => setAssignRoomsOpen(true)}
              />
            ) : null}
            <BaseButton
              title="+ Add room"
              btnWidth="auto"
              onClick={() => setAddRoomOpen(true)}
            />
          </>
        }
      >
        {actionError ? (
          <Text fontSize="sm" color="red.500">
            {actionError}
          </Text>
        ) : null}

        <BaseCard title="Zone coverage" titleAlign="start" variant="outline">
          <VStack align="stretch" gap={2}>
            {coverageLoading && zoneRows.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                Loading coverage…
              </Text>
            ) : zoneRows.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                No zone coverage yet. Assign crew who float this whole zone.
              </Text>
            ) : (
              zoneRows.map((row) => {
                const isRemoving = removingMembershipId === row.membershipId;
                return (
                  <AdminListRow
                    key={row.id}
                    title={coverageLabel(row, rosterLabels)}
                    compact
                    rightElement={
                      <BaseButton
                        variety="tertiary"
                        title={isRemoving ? "Removing…" : "Remove"}
                        btnWidth="auto"
                        disabled={isRemoving}
                        onClick={() => void handleRemove(row.membershipId)}
                      />
                    }
                  />
                );
              })
            )}
          </VStack>
        </BaseCard>

        <VStack align="stretch" gap={2}>
          <SectionLabel>
            Rooms{zoneRooms.length > 0 ? ` (${zoneRooms.length})` : ""}
          </SectionLabel>

          {zoneRooms.length === 0 ? (
            <BaseCard variant="outline">
              <Text fontSize="sm" color="gray.500">
                No rooms in this zone yet. Add a new room, or move existing
                rooms in with “Add existing rooms”.
              </Text>
            </BaseCard>
          ) : (
            <Box
              borderWidth={1}
              borderColor="cardBorder"
              borderRadius="lg"
              bg="surface"
              overflow="hidden"
            >
              <HStack
                px={3}
                py={2}
                borderBottomWidth={1}
                borderColor="cardBorder"
                bg="bg"
                display={{ base: "none", md: "flex" }}
              >
                <Text flex={1.4} fontSize="xs" fontWeight="700" color="gray.500">
                  Room
                </Text>
                <Text flex={1} fontSize="xs" fontWeight="700" color="gray.500">
                  Coverage
                </Text>
                <Box w="24px" />
              </HStack>
              <VStack align="stretch" gap={0}>
                {zoneRooms.map((room, index) => {
                  const count = (roomCoverage[room.id] ?? []).length;
                  const coverageText = coverageLoading
                    ? "Loading…"
                    : count > 0
                      ? `${count} staff`
                      : "None assigned";
                  return (
                    <HStack
                      key={room.id}
                      as="button"
                      textAlign="left"
                      w="100%"
                      px={3}
                      py={3}
                      cursor="pointer"
                      borderTopWidth={index === 0 ? 0 : 1}
                      borderColor="cardBorder"
                      _hover={{
                        bg: "color-mix(in srgb, var(--chakra-colors-buttonPrimaryBg) 5%, transparent)",
                      }}
                      onClick={() => router.push(`${base}/room/${room.id}`)}
                    >
                      <Text
                        flex={{ base: 1, md: 1.4 }}
                        fontSize="sm"
                        fontWeight="600"
                        color="text"
                        truncate
                      >
                        {room.name}
                      </Text>
                      <Text
                        flex={1}
                        fontSize="sm"
                        color="gray.500"
                        display={{ base: "none", md: "block" }}
                      >
                        {coverageText}
                      </Text>
                      <Text fontSize="sm" color="gray.400" flexShrink={0}>
                        ›
                      </Text>
                    </HStack>
                  );
                })}
              </VStack>
            </Box>
          )}
        </VStack>
      </EventContent>
    </>
  );
}
