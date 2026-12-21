"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Badge, HStack, Text, VStack } from "@chakra-ui/react";

import type { AppDispatch, RootState } from "@av/store";
import {
  deleteEventThunk,
  endEventThunk,
  phaseLabel,
  resolveEventPhase,
  startEventThunk,
  updateEventThunk,
} from "@av/store";

import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { BaseInput } from "@/components/reusable/BaseInput";
import { EventContent } from "@/components/event/EventContent";
import {
  canDeleteEvent,
  canEditEventDetails,
  canManageEventLifecycle,
} from "@/lib/viewMode";

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDatetimeLocalValue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export default function EventSettingsPage() {
  const params = useParams();
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const workspaceId = params.workspaceId as string;
  const eventId = params.eventId as string;

  const workspace = useSelector((state: RootState) =>
    state.workspace.workspaces.find((w) => w.workspaceId === workspaceId),
  );
  const event = useSelector((state: RootState) =>
    state.events.events.find((e) => e.id === eventId),
  );
  const eventsFetchStatus = useSelector(
    (state: RootState) => state.events.fetchStatus,
  );

  const roleRank = workspace?.roleRank ?? 0;
  const canEdit = canEditEventDetails(roleRank, event?.status);
  const canLifecycle = canManageEventLifecycle(roleRank);
  const canDelete = canDeleteEvent(roleRank);
  const statusUpper = event?.status?.toUpperCase?.() ?? null;
  const canStart = canLifecycle && statusUpper === "DRAFT";
  const canEnd = canLifecycle && statusUpper === "ACTIVE";

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [venue, setVenue] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [lifecycleStatus, setLifecycleStatus] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!event) return;
    setName(event.name);
    setLocation(event.location ?? "");
    setVenue(event.venue ?? "");
    setStartTime(toDatetimeLocalValue(event.startTime));
    setEndTime(toDatetimeLocalValue(event.endTime));
    setSaveStatus(null);
  }, [
    event?.id,
    event?.name,
    event?.location,
    event?.venue,
    event?.startTime,
    event?.endTime,
  ]);

  const onSaveDetails = useCallback(async () => {
    if (!event || !canEdit) return;
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setSaveStatus("Event name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    setSaveStatus(null);
    try {
      await dispatch(
        updateEventThunk({
          workspaceId,
          eventId,
          data: {
            name: trimmedName,
            location: location.trim() || null,
            venue: venue.trim() || null,
            startTime: fromDatetimeLocalValue(startTime),
            endTime: fromDatetimeLocalValue(endTime),
          },
        }),
      ).unwrap();
      setSaveStatus("Event details saved.");
    } catch (err) {
      setSaveStatus(
        typeof err === "string" ? err : "Could not save event details.",
      );
    } finally {
      setSaving(false);
    }
  }, [
    canEdit,
    dispatch,
    endTime,
    event,
    eventId,
    location,
    name,
    startTime,
    venue,
    workspaceId,
  ]);

  const onStartEvent = useCallback(async () => {
    setLifecycleBusy(true);
    setLifecycleStatus(null);
    try {
      await dispatch(startEventThunk({ workspaceId, eventId })).unwrap();
      setLifecycleStatus("Event is live.");
    } catch (err) {
      setLifecycleStatus(
        typeof err === "string" ? err : "Could not start event.",
      );
    } finally {
      setLifecycleBusy(false);
    }
  }, [dispatch, eventId, workspaceId]);

  const onEndEvent = useCallback(async () => {
    const confirmed = window.confirm(
      "End this event now? It will move to History and guest calls will stop.",
    );
    if (!confirmed) return;
    setLifecycleBusy(true);
    setLifecycleStatus(null);
    try {
      await dispatch(endEventThunk({ workspaceId, eventId })).unwrap();
      setLifecycleStatus("Event ended.");
    } catch (err) {
      setLifecycleStatus(typeof err === "string" ? err : "Could not end event.");
    } finally {
      setLifecycleBusy(false);
    }
  }, [dispatch, eventId, workspaceId]);

  const onDeleteEvent = useCallback(async () => {
    const label = event?.name ?? "this event";
    const confirmed = window.confirm(
      `Delete “${label}”? This removes zones, rooms, roster, chat, and coverage. This cannot be undone.`,
    );
    if (!confirmed) return;
    setDeleting(true);
    setDeleteStatus(null);
    try {
      await dispatch(deleteEventThunk({ workspaceId, eventId })).unwrap();
      router.replace(`/workspace/${workspaceId}`);
    } catch (err) {
      setDeleteStatus(
        typeof err === "string" ? err : "Could not delete event.",
      );
      setDeleting(false);
    }
  }, [dispatch, event?.name, eventId, router, workspaceId]);

  if (!event && eventsFetchStatus === "succeeded") {
    return (
      <EventContent title="Event settings">
        <Text color="gray.500">Event not found.</Text>
      </EventContent>
    );
  }

  if (!event) {
    return (
      <EventContent title="Event settings">
        <Text color="gray.500">Loading event…</Text>
      </EventContent>
    );
  }

  const phase = resolveEventPhase(event);

  return (
    <EventContent
      title="Event settings"
      subtitle={
        <HStack gap={2} pt={0.5} flexWrap="wrap">
          <Badge size="sm">{phaseLabel(phase)}</Badge>
          <Text fontSize="sm" color="gray.500">
            {event.name}
          </Text>
        </HStack>
      }
      maxW="720px"
    >
      <VStack align="stretch" gap={4}>
        {canEdit ? (
          <BaseCard title="Edit details" titleAlign="start" variant="outline">
            <VStack align="stretch" gap={3}>
              <Text fontSize="sm" color="gray.500">
                Lead+ can edit while the event is still in Setup. Details lock
                once Live.
              </Text>
              <BaseInput
                label="Event name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <BaseInput
                label="Location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Optional"
              />
              <BaseInput
                label="Venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Optional"
              />
              <BaseInput
                label="Starts"
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
              <BaseInput
                label="Ends"
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
              <BaseButton
                title={saving ? "Saving…" : "Save details"}
                variety="primary"
                btnWidth="auto"
                disabled={saving}
                onClick={() => void onSaveDetails()}
              />
              {saveStatus ? (
                <Text fontSize="sm" color="gray.500">
                  {saveStatus}
                </Text>
              ) : null}
            </VStack>
          </BaseCard>
        ) : (
          <BaseCard title="Details" titleAlign="start" variant="outline">
            <VStack align="stretch" gap={2}>
              <Text fontSize="sm" color="gray.500">
                {statusUpper === "DRAFT"
                  ? "Only leads and above can edit event details."
                  : "Event details are locked after Setup (Live / Ended)."}
              </Text>
              {event.startTime ? (
                <Text fontSize="sm">
                  Starts: {new Date(event.startTime).toLocaleString()}
                </Text>
              ) : null}
              {event.endTime ? (
                <Text fontSize="sm">
                  Ends: {new Date(event.endTime).toLocaleString()}
                </Text>
              ) : null}
            </VStack>
          </BaseCard>
        )}

        <BaseCard title="Lifecycle" titleAlign="start" variant="outline">
          <VStack align="stretch" gap={3}>
            <Text fontSize="sm" color="gray.500">
              Events normally move Setup → Live → History from schedule. Use
              these only to start early or end early — changes apply for
              everyone (not a local preview).
            </Text>
            <HStack gap={2} flexWrap="wrap">
              {canStart ? (
                <BaseButton
                  title={lifecycleBusy ? "Starting…" : "Start event"}
                  variety="primary"
                  btnWidth="auto"
                  disabled={lifecycleBusy}
                  onClick={() => void onStartEvent()}
                />
              ) : null}
              {canEnd ? (
                <BaseButton
                  title={lifecycleBusy ? "Ending…" : "End event"}
                  variety="secondary"
                  btnWidth="auto"
                  disabled={lifecycleBusy}
                  onClick={() => void onEndEvent()}
                />
              ) : null}
              {!canStart && !canEnd ? (
                <Text fontSize="sm" color="gray.500">
                  {statusUpper === "ENDED" || statusUpper === "CANCELLED"
                    ? "This event is already in History."
                    : "Lead+ can start or end the event from here."}
                </Text>
              ) : null}
            </HStack>
            {lifecycleStatus ? (
              <Text fontSize="sm" color="gray.500">
                {lifecycleStatus}
              </Text>
            ) : null}
          </VStack>
        </BaseCard>

        <BaseCard title="Danger zone" titleAlign="start" variant="outline">
          <VStack align="stretch" gap={3}>
            {canDelete ? (
              <BaseButton
                title={deleting ? "Deleting…" : "Delete event"}
                variety="secondary"
                btnWidth="auto"
                disabled={deleting}
                onClick={() => void onDeleteEvent()}
              />
            ) : (
              <Text fontSize="sm" color="gray.500">
                Only managers and owners can delete this event.
              </Text>
            )}
            {deleteStatus ? (
              <Text fontSize="sm" color="red.500">
                {deleteStatus}
              </Text>
            ) : null}
          </VStack>
        </BaseCard>
      </VStack>
    </EventContent>
  );
}
