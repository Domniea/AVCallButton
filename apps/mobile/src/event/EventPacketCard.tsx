import React, { useCallback, useMemo, useState } from "react";
import { Text, VStack } from "../../components/ui/layout";
import { BaseButton } from "../../components/BaseButton";
import { BaseCard } from "../../components/BaseCard";
import { useThemeColors } from "../../hooks/useThemeColors";
import {
  shareEventQrPacketPdf,
  type PrintableRoomCallSign,
} from "../lib/printableRoomCallPdf";

type PacketRoom = {
  id: string;
  name: string;
  callToken: string;
  zoneId: string | null;
  sortOrder?: number;
};

type PacketZone = {
  id: string;
  name: string;
};

type EventPacketCardProps = {
  eventName: string;
  rooms: PacketRoom[];
  zones: PacketZone[];
};

/** Lead Overview — share/print all-room QR signs as one PDF. */
export function EventPacketCard({
  eventName,
  rooms,
  zones,
}: EventPacketCardProps) {
  const { muted } = useThemeColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const packetRooms = useMemo((): PrintableRoomCallSign[] => {
    const zoneNameById = new Map(zones.map((z) => [z.id, z.name] as const));
    const zoneOrder = new Map(zones.map((z, index) => [z.id, index] as const));

    return [...rooms]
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
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name)
        );
      })
      .map((room) => ({
        roomName: room.name,
        callToken: room.callToken,
        eventName,
        zoneName: room.zoneId ? (zoneNameById.get(room.zoneId) ?? null) : null,
      }));
  }, [eventName, rooms, zones]);

  const onShare = useCallback(() => {
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        await shareEventQrPacketPdf({
          eventName,
          rooms: packetRooms,
        });
      } catch (err) {
        console.error("Failed to share event QR packet:", err);
        setError(
          err instanceof Error
            ? err.message
            : "Could not create the QR packet.",
        );
      } finally {
        setBusy(false);
      }
    })();
  }, [eventName, packetRooms]);

  return (
    <BaseCard title="Event packet" titleAlign="start" variant="outline">
      <VStack space={3}>
        <Text fontSize="sm" color={muted}>
          Printable QR signs for every room — one page each, ordered by zone.
          AirDrop, print, or share for install day.
        </Text>
        <BaseButton
          title={
            busy
              ? "Preparing…"
              : packetRooms.length === 0
                ? "No rooms yet"
                : `Share QR packet (${packetRooms.length})`
          }
          variety="primary"
          isDisabled={busy || packetRooms.length === 0}
          onPress={onShare}
        />
        {error ? (
          <Text fontSize="sm" color="red.500">
            {error}
          </Text>
        ) : null}
      </VStack>
    </BaseCard>
  );
}
