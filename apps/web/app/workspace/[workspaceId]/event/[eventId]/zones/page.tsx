"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { Badge, Box, Grid, HStack, Text, VStack } from "@chakra-ui/react";
import { fetchAuthSession } from "aws-amplify/auth";
import { LuMapPin, LuPlus } from "react-icons/lu";

import type { RootState } from "@av/store";
import {
  fetchRoomCoverage,
  fetchZoneCoverage,
  type RoomCoverage,
  type ZoneCoverage,
} from "@av/store";

import AddRoomModal from "../modals/AddRoomModal";
import CreateZoneModal from "../modals/CreateZoneModal";
import { AdminListRow } from "@/components/reusable/AdminListRow";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { EventContent } from "@/components/event/EventContent";
import { SectionLabel } from "@/components/reusable/PageShell";

function roomsForZone(
  rooms: { id: string; zoneId: string | null }[],
  zoneId: string,
) {
  return rooms.filter((room) => room.zoneId === zoneId);
}

export default function ZonesPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const workspaceId = params.workspaceId as string;
  const eventId = params.eventId as string;

  const [isAddRoomOpen, setIsAddRoomOpen] = useState(false);
  const [isCreateZoneOpen, setIsCreateZoneOpen] = useState(false);
  const [zoneCoverage, setZoneCoverage] = useState<
    Record<string, ZoneCoverage[]>
  >({});
  const [roomCoverage, setRoomCoverage] = useState<
    Record<string, RoomCoverage[]>
  >({});
  const [coverageLoading, setCoverageLoading] = useState(false);

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const event = useSelector((state: RootState) =>
    state.events.events.find((e) => e.id === eventId),
  );
  const eventsFetchStatus = useSelector(
    (state: RootState) => state.events.fetchStatus,
  );

  const unassigned = useMemo(
    () => event?.rooms.filter((room) => room.zoneId == null) ?? [],
    [event],
  );

  const loadCoverage = useCallback(async () => {
    if (!event) return;
    setCoverageLoading(true);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) return;

      const [zoneSettled, roomSettled] = await Promise.all([
        Promise.allSettled(
          event.zones.map(async (zone) => {
            const { coverage } = await fetchZoneCoverage(
              token,
              eventId,
              zone.id,
            );
            return [zone.id, coverage] as const;
          }),
        ),
        Promise.allSettled(
          unassigned.map(async (room) => {
            const { coverage } = await fetchRoomCoverage(
              token,
              eventId,
              room.id,
            );
            return [room.id, coverage] as const;
          }),
        ),
      ]);

      const zones: Record<string, ZoneCoverage[]> = {};
      for (const result of zoneSettled) {
        if (result.status === "fulfilled") {
          const [id, coverage] = result.value;
          zones[id] = coverage;
        }
      }
      const rooms: Record<string, RoomCoverage[]> = {};
      for (const result of roomSettled) {
        if (result.status === "fulfilled") {
          const [id, coverage] = result.value;
          rooms[id] = coverage;
        }
      }
      setZoneCoverage(zones);
      setRoomCoverage(rooms);
    } catch (err) {
      console.error("Failed to load zone coverage:", err);
    } finally {
      setCoverageLoading(false);
    }
  }, [event, eventId, unassigned]);

  useEffect(() => {
    if (searchParams.get("createZone") === "1") {
      setIsCreateZoneOpen(true);
      router.replace(`/workspace/${workspaceId}/event/${eventId}/zones`);
    }
  }, [searchParams, router, workspaceId, eventId]);

  useEffect(() => {
    if (authStatus === "authenticated" && event) {
      void loadCoverage();
    }
  }, [authStatus, event, loadCoverage]);

  if (!event && eventsFetchStatus === "succeeded") {
    return (
      <EventContent title="Zones & rooms">
        <Text color="gray.500">Event not found.</Text>
      </EventContent>
    );
  }

  if (!event) {
    return (
      <EventContent title="Zones & rooms">
        <Text color="gray.500">Loading…</Text>
      </EventContent>
    );
  }

  const base = `/workspace/${workspaceId}/event/${eventId}`;

  return (
    <>
      <AddRoomModal
        isOpen={isAddRoomOpen}
        onClose={() => setIsAddRoomOpen(false)}
      />
      <CreateZoneModal
        isOpen={isCreateZoneOpen}
        onClose={() => setIsCreateZoneOpen(false)}
      />

      <EventContent
        title="Zones & rooms"
        subtitle={
          coverageLoading ? "Loading coverage…" : `${event.zones.length} zones · ${event.rooms.length} rooms`
        }
        headerRight={
          <>
            <BaseButton
              variety="secondary"
              title="Add room"
              btnWidth="auto"
              onClick={() => setIsAddRoomOpen(true)}
            />
            <BaseButton
              title="+ Add zone"
              btnWidth="auto"
              onClick={() => setIsCreateZoneOpen(true)}
            />
          </>
        }
      >
        {event.zones.length === 0 && event.rooms.length === 0 ? (
          <BaseCard variant="outline" titleAlign="start">
            <VStack align="start" gap={3}>
              <Text fontSize="sm" color="gray.500">
                No zones or rooms yet. Create a zone or add a room to get
                started.
              </Text>
              <BaseButton
                title="+ Add zone"
                btnWidth="auto"
                onClick={() => setIsCreateZoneOpen(true)}
              />
            </VStack>
          </BaseCard>
        ) : (
          <VStack align="stretch" gap={5}>
            {event.zones.length > 0 ? (
              <VStack align="stretch" gap={3}>
                <SectionLabel>Zones</SectionLabel>
                <Grid
                  templateColumns={{
                    base: "1fr",
                    md: "repeat(2, minmax(0, 1fr))",
                  }}
                  gap={3}
                  alignItems="start"
                >
                  {event.zones.map((zone) => {
                    const zoneRooms = roomsForZone(event.rooms, zone.id);
                    const coverageCount = (zoneCoverage[zone.id] ?? []).length;
                    return (
                      <Box
                        key={zone.id}
                        as="button"
                        textAlign="left"
                        cursor="pointer"
                        onClick={() =>
                          router.push(`${base}/zones/${zone.id}`)
                        }
                        borderWidth={1}
                        borderColor="cardBorder"
                        borderRadius="lg"
                        bg="surface"
                        p={4}
                        _hover={{
                          borderColor: "blue.300",
                          bg: "color-mix(in srgb, var(--chakra-colors-buttonPrimaryBg) 4%, transparent)",
                        }}
                        transition="border-color 0.12s ease, background 0.12s ease"
                      >
                        <HStack justify="space-between" align="start" gap={3}>
                          <HStack align="start" gap={3} minW={0}>
                            <Box
                              w="36px"
                              h="36px"
                              borderRadius="md"
                              bg="color-mix(in srgb, var(--chakra-colors-buttonPrimaryBg) 12%, transparent)"
                              color="buttonPrimaryBg"
                              display="flex"
                              alignItems="center"
                              justifyContent="center"
                              flexShrink={0}
                            >
                              <LuMapPin size={18} />
                            </Box>
                            <Box minW={0}>
                              <Text
                                fontSize="md"
                                fontWeight="700"
                                color="text"
                                truncate
                              >
                                {zone.name}
                              </Text>
                              <Text fontSize="sm" color="gray.500" mt={0.5}>
                                {zoneRooms.length === 1
                                  ? "1 room"
                                  : `${zoneRooms.length} rooms`}
                                {" · "}
                                {coverageCount > 0
                                  ? `${coverageCount} on zone coverage`
                                  : "No zone coverage yet"}
                              </Text>
                            </Box>
                          </HStack>
                          <Badge size="sm" variant="outline" flexShrink={0}>
                            Open
                          </Badge>
                        </HStack>
                      </Box>
                    );
                  })}

                  <Box
                    as="button"
                    textAlign="left"
                    cursor="pointer"
                    onClick={() => setIsCreateZoneOpen(true)}
                    borderWidth={1}
                    borderStyle="dashed"
                    borderColor="cardBorder"
                    borderRadius="lg"
                    bg="transparent"
                    p={4}
                    minH="88px"
                    _hover={{
                      borderColor: "blue.300",
                      bg: "color-mix(in srgb, var(--chakra-colors-buttonPrimaryBg) 4%, transparent)",
                    }}
                  >
                    <HStack gap={3} color="gray.500">
                      <LuPlus size={18} />
                      <Box>
                        <Text fontSize="sm" fontWeight="600" color="text">
                          Add zone
                        </Text>
                        <Text fontSize="xs" color="gray.500">
                          Create a new zone for this event
                        </Text>
                      </Box>
                    </HStack>
                  </Box>
                </Grid>
              </VStack>
            ) : null}

            {unassigned.length > 0 ? (
              <VStack align="stretch" gap={2}>
                <SectionLabel>Unassigned rooms</SectionLabel>
                <Text fontSize="xs" color="gray.500">
                  Open a room to move it into a zone, or open a zone and use
                  “Add existing rooms”.
                </Text>
                {unassigned.map((room) => {
                  const coverageCount = (roomCoverage[room.id] ?? []).length;
                  return (
                    <AdminListRow
                      key={room.id}
                      title={room.name}
                      subtitle={
                        coverageCount > 0
                          ? `${coverageCount} staff assigned`
                          : "No coverage yet"
                      }
                      meta="Not in a zone · open to change zone"
                      href={`${base}/room/${room.id}`}
                    />
                  );
                })}
              </VStack>
            ) : null}
          </VStack>
        )}
      </EventContent>
    </>
  );
}
