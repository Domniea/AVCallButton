import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchAuthSession } from "aws-amplify/auth";

import type { AppDispatch, RootState } from "@av/store";
import { fetchEventsThunk, updateRoom } from "@av/store";

import { BaseBottomSheet } from "../../../components/BaseBottomSheet";
import { BaseButton } from "../../../components/BaseButton";
import {
  Pressable,
  Text,
  VStack,
  useColorModeValue,
} from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { apiErrorMessage } from "../../event/eventHelpers";

type AssignRoomsToZoneModalProps = {
  isOpen: boolean;
  workspaceId: string;
  eventId: string;
  zoneId: string;
  zoneName: string;
  onClose: () => void;
};

export default function AssignRoomsToZoneModal({
  isOpen,
  workspaceId,
  eventId,
  zoneId,
  zoneName,
  onClose,
}: AssignRoomsToZoneModalProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { muted, text } = useThemeColors();
  const rowBorder = useColorModeValue("cardBorder", "cardBorderDark");
  const surface = useColorModeValue("surface", "surfaceDark");
  const selectedBorder = useColorModeValue("blue.400", "blue.300");
  const selectedBg = useColorModeValue("blue.50", "whiteAlpha.100");

  const event = useSelector((state: RootState) =>
    state.events.workspaceId === workspaceId
      ? state.events.events.find((e) => e.id === eventId)
      : undefined,
  );

  const [selectedRoomIds, setSelectedRoomIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const movableRooms = useMemo(
    () => event?.rooms.filter((room) => room.zoneId !== zoneId) ?? [],
    [event?.rooms, zoneId],
  );

  useEffect(() => {
    if (!isOpen) {
      setSelectedRoomIds(new Set());
      setSubmitError(null);
    }
  }, [isOpen]);

  const toggleRoom = (roomId: string) => {
    setSelectedRoomIds((prev) => {
      const next = new Set(prev);
      if (next.has(roomId)) next.delete(roomId);
      else next.add(roomId);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (selectedRoomIds.size === 0) {
      setSubmitError("Select at least one room.");
      return;
    }
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) {
        setSubmitError("Not signed in.");
        return;
      }
      for (const roomId of selectedRoomIds) {
        await updateRoom(token, eventId, roomId, { zoneId });
      }
      await dispatch(fetchEventsThunk(workspaceId));
      onClose();
    } catch (err) {
      setSubmitError(apiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BaseBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={`Add rooms to ${zoneName}`}
      subtitle="Move existing rooms into this zone."
      variant="menu"
      footer={
        <BaseButton
          title={
            isSubmitting
              ? "Moving…"
              : selectedRoomIds.size > 0
                ? `Move ${selectedRoomIds.size}`
                : "Move rooms"
          }
          variety="primary"
          isDisabled={isSubmitting || selectedRoomIds.size === 0}
          onPress={() => void handleSubmit()}
        />
      }
    >
      <VStack space={2} px={1} pb={2}>
        {movableRooms.length === 0 ? (
          <Text fontSize="sm" color={muted}>
            No other rooms to move.
          </Text>
        ) : (
          movableRooms.map((room) => {
            const selected = selectedRoomIds.has(room.id);
            const currentZone = room.zoneId
              ? event?.zones.find((z) => z.id === room.zoneId)?.name
              : null;
            return (
              <Pressable
                key={room.id}
                onPress={() => toggleRoom(room.id)}
                py={2}
                px={3}
                borderWidth={1}
                borderRadius="md"
                borderColor={selected ? selectedBorder : rowBorder}
                bg={selected ? selectedBg : surface}
              >
                <Text fontSize="sm" color={text} fontWeight="600">
                  {room.name}
                </Text>
                <Text fontSize="xs" color={muted}>
                  {currentZone ?? "Unassigned"}
                </Text>
              </Pressable>
            );
          })
        )}
        {submitError ? (
          <Text fontSize="sm" color="red.500">
            {submitError}
          </Text>
        ) : null}
      </VStack>
    </BaseBottomSheet>
  );
}
