"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Box, Text, VStack } from "@chakra-ui/react";
import { fetchAuthSession } from "aws-amplify/auth";

import type { AppDispatch, RootState } from "@av/store";
import { fetchEventsThunk, updateRoom } from "@av/store";

import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseModal } from "@/components/reusable/BaseModal";

type AssignRoomsToZoneModalProps = {
  isOpen: boolean;
  zoneId: string;
  zoneName: string;
  onClose: () => void;
};

function apiErrorMessage(err: unknown): string {
  if (
    err &&
    typeof err === "object" &&
    "response" in err &&
    err.response &&
    typeof err.response === "object" &&
    "data" in err.response &&
    err.response.data &&
    typeof err.response.data === "object" &&
    "error" in err.response.data &&
    typeof err.response.data.error === "string"
  ) {
    return err.response.data.error;
  }
  return "Could not move rooms. Try again.";
}

function RoomToggle({
  name,
  selected,
  onToggle,
}: {
  name: string;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <Box
      as="button"
      w="100%"
      display="flex"
      justifyContent="space-between"
      alignItems="center"
      gap={3}
      py={2}
      px={3}
      borderWidth={1}
      borderColor={selected ? "blue.400" : "cardBorder"}
      borderRadius="md"
      bg={selected ? "blue.50" : "surface"}
      _dark={{ bg: selected ? "whiteAlpha.100" : undefined }}
      onClick={onToggle}
      cursor="pointer"
    >
      <Text fontSize="sm" color="text" textAlign="left">
        {name}
      </Text>
      <Box
        w={4}
        h={4}
        borderWidth={2}
        borderColor={selected ? "blue.500" : "gray.400"}
        borderRadius="sm"
        bg={selected ? "blue.500" : "transparent"}
        flexShrink={0}
      />
    </Box>
  );
}

/** Move unassigned (or other-zone) rooms into an existing zone. */
export default function AssignRoomsToZoneModal({
  isOpen,
  zoneId,
  zoneName,
  onClose,
}: AssignRoomsToZoneModalProps) {
  const { workspaceId, eventId } = useParams<{
    workspaceId: string;
    eventId: string;
  }>();
  const dispatch = useDispatch<AppDispatch>();
  const event = useSelector((state: RootState) =>
    state.events.events.find((e) => e.id === eventId),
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

  const resetForm = () => {
    setSelectedRoomIds(new Set());
    setSubmitError(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) resetForm();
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
      handleClose();
    } catch (err) {
      setSubmitError(apiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={handleClose}
      title={`Add rooms to ${zoneName}`}
      size="lg"
      scrollBehavior="inside"
      contentProps={{ maxH: "85vh" }}
    >
      <BaseModal.Body>
        <VStack align="stretch" gap={4}>
          <Text fontSize="sm" color="gray.500">
            Move existing rooms into this zone. Rooms already in this zone are
            hidden.
          </Text>
          {movableRooms.length === 0 ? (
            <Text fontSize="sm" color="gray.500">
              No other rooms to move. Create a new room or unassign one first.
            </Text>
          ) : (
            <VStack align="stretch" gap={2}>
              {movableRooms.map((room) => {
                const currentZone = room.zoneId
                  ? event?.zones.find((z) => z.id === room.zoneId)?.name
                  : null;
                return (
                  <RoomToggle
                    key={room.id}
                    name={
                      currentZone
                        ? `${room.name} · ${currentZone}`
                        : `${room.name} · Unassigned`
                    }
                    selected={selectedRoomIds.has(room.id)}
                    onToggle={() => toggleRoom(room.id)}
                  />
                );
              })}
            </VStack>
          )}
          {submitError ? (
            <Text fontSize="sm" color="red.500">
              {submitError}
            </Text>
          ) : null}
        </VStack>
      </BaseModal.Body>
      <BaseModal.Footer>
        <BaseButton
          variety="tertiary"
          type="button"
          title="Cancel"
          btnWidth="auto"
          onClick={handleClose}
        />
        <BaseButton
          variety="primary"
          type="button"
          title={
            isSubmitting
              ? "Moving…"
              : selectedRoomIds.size > 0
                ? `Move ${selectedRoomIds.size} room${selectedRoomIds.size === 1 ? "" : "s"}`
                : "Move rooms"
          }
          btnWidth="auto"
          disabled={isSubmitting || selectedRoomIds.size === 0}
          onClick={() => void handleSubmit()}
        />
      </BaseModal.Footer>
    </BaseModal>
  );
}
