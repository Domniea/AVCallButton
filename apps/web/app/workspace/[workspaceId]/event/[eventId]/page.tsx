"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { Badge, Grid, HStack, Text, VStack } from "@chakra-ui/react";
import { getIdToken } from "@av/auth-client";

import type { RootState } from "@av/store";
import {
  fetchEventAlertBoard,
  type AlertBoardCounts,
} from "@av/store";

import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { EventContent } from "@/components/event/EventContent";
import { downloadEventQrPacketPdf } from "@/lib/printableRoomCallPdf";

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone?: "urgent" | "pending" | "ok" | "neutral";
}) {
  const valueColor =
    tone === "urgent"
      ? "red.500"
      : tone === "pending"
        ? "orange.500"
        : tone === "ok"
          ? "green.600"
          : "text";

  return (
    <BaseCard variant="outline" p={3.5}>
      <Text fontSize="xs" fontWeight="700" color="gray.500" mb={1}>
        {label}
      </Text>
      <Text fontSize="2xl" fontWeight="700" color={valueColor} lineHeight="1">
        {value}
      </Text>
    </BaseCard>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  if (!value) return null;
  return (
    <HStack justify="space-between" align="baseline" gap={3}>
      <Text fontSize="xs" color="gray.500" flexShrink={0}>
        {label}
      </Text>
      <Text fontSize="sm" color="text" textAlign="right">
        {value}
      </Text>
    </HStack>
  );
}

export default function EventOverviewPage() {
  const params = useParams();
  const router = useRouter();
  const workspaceId = params.workspaceId as string;
  const eventId = params.eventId as string;

  const [counts, setCounts] = useState<AlertBoardCounts | null>(null);
  const [countsError, setCountsError] = useState<string | null>(null);
  const [packetBusy, setPacketBusy] = useState(false);
  const [packetError, setPacketError] = useState<string | null>(null);

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const event = useSelector((state: RootState) =>
    state.events.events.find((e) => e.id === eventId),
  );
  const eventsFetchStatus = useSelector(
    (state: RootState) => state.events.fetchStatus,
  );

  const base = `/workspace/${workspaceId}/event/${eventId}`;

  const packetRooms = useMemo(() => {
    if (!event) return [];
    const zoneNameById = new Map(
      event.zones.map((zone) => [zone.id, zone.name] as const),
    );
    const zoneOrder = new Map(
      event.zones.map((zone, index) => [zone.id, index] as const),
    );

    return [...event.rooms]
      .sort((a, b) => {
        const aZone = a.zoneId == null ? Number.MAX_SAFE_INTEGER : (zoneOrder.get(a.zoneId) ?? Number.MAX_SAFE_INTEGER);
        const bZone = b.zoneId == null ? Number.MAX_SAFE_INTEGER : (zoneOrder.get(b.zoneId) ?? Number.MAX_SAFE_INTEGER);
        if (aZone !== bZone) return aZone - bZone;
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name);
      })
      .map((room) => ({
        roomName: room.name,
        callToken: room.callToken,
        eventName: event.name,
        zoneName: room.zoneId ? zoneNameById.get(room.zoneId) ?? null : null,
      }));
  }, [event]);

  const onDownloadQrPacket = useCallback(async () => {
    if (!event) return;
    setPacketBusy(true);
    setPacketError(null);
    try {
      await downloadEventQrPacketPdf({
        eventName: event.name,
        rooms: packetRooms,
      });
    } catch (err) {
      setPacketError(
        err instanceof Error ? err.message : "Could not build QR packet.",
      );
    } finally {
      setPacketBusy(false);
    }
  }, [event, packetRooms]);

  const loadCounts = useCallback(async () => {
    setCountsError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const board = await fetchEventAlertBoard(token, eventId);
      setCounts(board.counts);
    } catch (err) {
      console.error("Failed to load alert board:", err);
      setCountsError("Could not load live counts.");
    }
  }, [eventId]);

  useEffect(() => {
    if (authStatus === "authenticated") void loadCounts();
  }, [authStatus, loadCounts]);

  if (!event && eventsFetchStatus === "succeeded") {
    return (
      <EventContent title="Overview">
        <Text color="gray.500">Event not found.</Text>
      </EventContent>
    );
  }

  if (!event) {
    return (
      <EventContent title="Overview">
        <Text color="gray.500">Loading event…</Text>
      </EventContent>
    );
  }

  const formattedStart = event.startTime
    ? new Date(event.startTime).toLocaleString()
    : null;
  const formattedEnd = event.endTime
    ? new Date(event.endTime).toLocaleString()
    : null;

  return (
    <EventContent
      title="Overview"
      subtitle={
        <HStack gap={2} pt={0.5} flexWrap="wrap">
          <Badge textTransform="capitalize" size="sm">
            {event.status}
          </Badge>
          <Text fontSize="sm" color="gray.500">
            {event.name}
          </Text>
        </HStack>
      }
      headerRight={
        <BaseButton
          title="Open chat"
          variety="secondary"
          btnWidth="auto"
          onClick={() => router.push(`${base}/chat`)}
        />
      }
    >
      <Grid
        templateColumns={{
          base: "repeat(2, minmax(0, 1fr))",
          md: "repeat(4, minmax(0, 1fr))",
        }}
        gap={3}
        alignItems="start"
      >
        <MetricCard
          label="Urgent alerts"
          value={counts?.urgent ?? "—"}
          tone="urgent"
        />
        <MetricCard
          label="Pending"
          value={counts?.pending ?? "—"}
          tone="pending"
        />
        <MetricCard
          label="Rooms clear"
          value={counts?.clear ?? "—"}
          tone="ok"
        />
        <MetricCard label="Total rooms" value={event.rooms.length} />
      </Grid>

      {countsError ? (
        <HStack gap={2}>
          <Text fontSize="sm" color="red.500">
            {countsError}
          </Text>
          <BaseButton
            variety="tertiary"
            title="Retry"
            btnWidth="auto"
            onClick={() => void loadCounts()}
          />
        </HStack>
      ) : null}

      <Grid
        templateColumns={{ base: "1fr", lg: "minmax(0, 1fr) minmax(0, 1fr)" }}
        gap={4}
        alignItems="start"
      >
        <BaseCard title="Event details" titleAlign="start" variant="outline">
          <VStack align="stretch" gap={2}>
            <DetailRow label="Location" value={event.location} />
            <DetailRow label="Venue" value={event.venue} />
            <DetailRow label="Starts" value={formattedStart} />
            <DetailRow label="Ends" value={formattedEnd} />
            {!event.location &&
              !event.venue &&
              !formattedStart &&
              !formattedEnd && (
                <Text fontSize="sm" color="gray.500">
                  No location or schedule set yet.
                </Text>
              )}
          </VStack>
        </BaseCard>

        <BaseCard title="Event packet" titleAlign="start" variant="outline">
          <VStack align="stretch" gap={3}>
            <Text fontSize="sm" color="gray.500">
              Printable QR signs for every room — one page each, ordered by
              zone. Use for install day posting and sharing.
            </Text>
            <BaseButton
              title={
                packetBusy
                  ? "Building PDF…"
                  : packetRooms.length === 0
                    ? "No rooms yet"
                    : `Download QR packet (${packetRooms.length})`
              }
              variety="primary"
              btnWidth="auto"
              disabled={packetBusy || packetRooms.length === 0}
              onClick={() => void onDownloadQrPacket()}
            />
            {packetError ? (
              <Text fontSize="sm" color="red.500">
                {packetError}
              </Text>
            ) : null}
            <Text fontSize="xs" color="gray.500">
              {event.zones.length} zones · {event.rooms.length} rooms
            </Text>
            <Text fontSize="xs" color="gray.500">
              Event file uploads (run-of-show, floor plans) will live here next
              — separate from room docs and schedule tools.
            </Text>
          </VStack>
        </BaseCard>
      </Grid>
    </EventContent>
  );
}
