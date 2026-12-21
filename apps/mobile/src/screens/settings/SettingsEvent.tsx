import React, { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView } from "react-native";
import { useDispatch, useSelector } from "react-redux";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import type { AppDispatch, RootState } from "@av/store";
import {
  deleteEventThunk,
  endEventThunk,
  fetchEventsThunk,
  fetchWorkspacesThunk,
  startEventThunk,
  updateEventThunk,
} from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { BaseInput } from "../../../components/BaseInput";
import { DateTimeField } from "../../../components/DateTimeField";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { phaseLabel, resolveEventPhase } from "../../event/eventPhase";
import {
  clearLastSession,
  getLastSession,
  type LastSession,
} from "../../lib/lastSession";
import {
  canDeleteEvent,
  canEditEventDetails,
  canManageEventLifecycle,
} from "../../lib/viewMode";
import { workspaceDisplayName } from "../../lib/workspaceDisplayName";
import type { MainStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<MainStackParamList, "settingsEvent">;

function parseIso(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export default function SettingsEvent() {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation<Nav>();
  const { text, muted } = useThemeColors();

  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const events = useSelector((state: RootState) => state.events.events);

  const [session, setSession] = useState<LastSession | null>(null);
  const [isDeletingEvent, setIsDeletingEvent] = useState(false);
  const [deleteEventStatus, setDeleteEventStatus] = useState<string | null>(
    null,
  );

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [venue, setVenue] = useState("");
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [endTime, setEndTime] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [lifecycleStatus, setLifecycleStatus] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const next = await getLastSession();
        setSession(next);
        if (next) {
          void dispatch(fetchEventsThunk(next.workspaceId));
        }
      })();
    }, [dispatch]),
  );

  const activeWorkspace = workspaces.find(
    (w) => w.workspaceId === session?.workspaceId,
  );
  const currentEvent = events.find((e) => e.id === session?.eventId);
  const canDelete =
    session != null &&
    activeWorkspace != null &&
    canDeleteEvent(activeWorkspace.roleRank);
  const canEdit =
    activeWorkspace != null &&
    canEditEventDetails(activeWorkspace.roleRank, currentEvent?.status);
  const canLifecycle =
    activeWorkspace != null &&
    canManageEventLifecycle(activeWorkspace.roleRank);
  const statusUpper = currentEvent?.status?.toUpperCase?.() ?? null;
  const canStart = canLifecycle && statusUpper === "DRAFT";
  const canEnd = canLifecycle && statusUpper === "ACTIVE";

  useEffect(() => {
    if (!currentEvent) return;
    setName(currentEvent.name);
    setLocation(currentEvent.location ?? "");
    setVenue(currentEvent.venue ?? "");
    setStartTime(parseIso(currentEvent.startTime));
    setEndTime(parseIso(currentEvent.endTime));
    setSaveStatus(null);
  }, [currentEvent?.id, currentEvent?.name, currentEvent?.location, currentEvent?.venue, currentEvent?.startTime, currentEvent?.endTime]);

  const onStartEvent = useCallback(() => {
    if (!session || !canStart) return;
    setLifecycleBusy(true);
    setLifecycleStatus(null);
    void dispatch(
      startEventThunk({
        workspaceId: session.workspaceId,
        eventId: session.eventId,
      }),
    )
      .unwrap()
      .then(() => setLifecycleStatus("Event is live."))
      .catch((err) => {
        setLifecycleStatus(
          typeof err === "string" ? err : "Could not start event.",
        );
      })
      .finally(() => setLifecycleBusy(false));
  }, [session, canStart, dispatch]);

  const onEndEvent = useCallback(() => {
    if (!session || !canEnd) return;
    Alert.alert(
      "End event?",
      "This moves the event to History and stops guest calls.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "End event",
          style: "destructive",
          onPress: () => {
            setLifecycleBusy(true);
            setLifecycleStatus(null);
            void dispatch(
              endEventThunk({
                workspaceId: session.workspaceId,
                eventId: session.eventId,
              }),
            )
              .unwrap()
              .then(() => setLifecycleStatus("Event ended."))
              .catch((err) => {
                setLifecycleStatus(
                  typeof err === "string" ? err : "Could not end event.",
                );
              })
              .finally(() => setLifecycleBusy(false));
          },
        },
      ],
    );
  }, [session, canEnd, dispatch]);

  const onSaveDetails = useCallback(() => {
    if (!session || !currentEvent || !canEdit) return;
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setSaveStatus("Event name must be at least 2 characters.");
      return;
    }
    if (startTime && endTime && endTime.getTime() < startTime.getTime()) {
      setSaveStatus("End must be after start.");
      return;
    }

    setSaving(true);
    setSaveStatus(null);
    void dispatch(
      updateEventThunk({
        workspaceId: session.workspaceId,
        eventId: session.eventId,
        data: {
          name: trimmedName,
          location: location.trim() || null,
          venue: venue.trim() || null,
          startTime: startTime ? startTime.toISOString() : null,
          endTime: endTime ? endTime.toISOString() : null,
        },
      }),
    )
      .unwrap()
      .then(() => setSaveStatus("Event details saved."))
      .catch((err) => {
        setSaveStatus(
          typeof err === "string" ? err : "Could not save event details.",
        );
      })
      .finally(() => setSaving(false));
  }, [
    canEdit,
    currentEvent,
    dispatch,
    endTime,
    location,
    name,
    session,
    startTime,
    venue,
  ]);

  const onDeleteEvent = useCallback(() => {
    if (!session) return;

    const eventLabel = currentEvent?.name ?? "this event";
    Alert.alert(
      "Delete event?",
      `Delete “${eventLabel}”? This removes zones, rooms, roster, chat, and coverage. This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setIsDeletingEvent(true);
              setDeleteEventStatus(null);
              try {
                await dispatch(
                  deleteEventThunk({
                    workspaceId: session.workspaceId,
                    eventId: session.eventId,
                  }),
                ).unwrap();
                await clearLastSession();
                setSession(null);
                void dispatch(fetchWorkspacesThunk());
                navigation.navigate("eventSelector", {
                  workspaceId: session.workspaceId,
                });
              } catch (err) {
                console.error("Delete event failed:", err);
                setDeleteEventStatus(
                  typeof err === "string" ? err : "Could not delete event",
                );
              } finally {
                setIsDeletingEvent(false);
              }
            })();
          },
        },
      ],
    );
  }, [session, currentEvent?.name, dispatch, navigation]);

  const statusLabel = currentEvent
    ? phaseLabel(resolveEventPhase(currentEvent))
    : null;

  return (
    <ScreenLayout title="Event settings" showBack showMenu={false} maxW="640">
      <ScrollView keyboardShouldPersistTaps="handled">
        <VStack space={3} alignItems="stretch" pb={8}>
          <BaseCard title="Event" titleAlign="start" variant="outline">
            <VStack space={2} alignItems="stretch">
              <Text fontSize="sm" color={muted}>
                {currentEvent?.name
                  ? `Selected: ${currentEvent.name}`
                  : session
                    ? "An event is selected, but details haven’t loaded yet."
                    : "No event selected."}
              </Text>
              {activeWorkspace ? (
                <Text fontSize="sm" color={muted}>
                  Workspace: {workspaceDisplayName(activeWorkspace)}
                </Text>
              ) : null}
              {statusLabel ? (
                <Text fontSize="sm" color={muted}>
                  Phase: {statusLabel}
                </Text>
              ) : null}
            </VStack>
          </BaseCard>

          {canEdit ? (
            <BaseCard
              title="Edit details"
              titleAlign="start"
              variant="outline"
            >
              <VStack space={3} alignItems="stretch">
                <Text fontSize="sm" color={muted}>
                  Lead+ can edit while the event is still in Setup. Details lock
                  once Live.
                </Text>
                <BaseInput
                  label="Event name"
                  value={name}
                  onChangeText={setName}
                />
                <BaseInput
                  label="Location"
                  value={location}
                  onChangeText={setLocation}
                  placeholder="Optional"
                />
                <BaseInput
                  label="Venue"
                  value={venue}
                  onChangeText={setVenue}
                  placeholder="Optional"
                />
                <DateTimeField
                  label="Starts"
                  value={startTime}
                  onChange={setStartTime}
                />
                <DateTimeField
                  label="Ends"
                  value={endTime}
                  onChange={setEndTime}
                  minimumDate={startTime ?? undefined}
                />
                <BaseButton
                  title={saving ? "Saving…" : "Save details"}
                  variety="primary"
                  btnWidth="100%"
                  isDisabled={saving}
                  onPress={onSaveDetails}
                />
                {saveStatus ? (
                  <Text fontSize="sm" color={text}>
                    {saveStatus}
                  </Text>
                ) : null}
              </VStack>
            </BaseCard>
          ) : currentEvent ? (
            <BaseCard title="Details" titleAlign="start" variant="outline">
              <VStack space={2} alignItems="stretch">
                <Text fontSize="sm" color={muted}>
                  {currentEvent.status?.toUpperCase() === "DRAFT"
                    ? "Only leads and above can edit event details."
                    : "Event details are locked after Setup (Live / Ended)."}
                </Text>
                {currentEvent.startTime ? (
                  <Text fontSize="sm" color={text}>
                    Starts: {new Date(currentEvent.startTime).toLocaleString()}
                  </Text>
                ) : null}
                {currentEvent.endTime ? (
                  <Text fontSize="sm" color={text}>
                    Ends: {new Date(currentEvent.endTime).toLocaleString()}
                  </Text>
                ) : null}
              </VStack>
            </BaseCard>
          ) : null}

          {currentEvent ? (
            <BaseCard title="Lifecycle" titleAlign="start" variant="outline">
              <VStack space={3} alignItems="stretch">
                <Text fontSize="sm" color={muted}>
                  Events normally move Setup → Live → History from schedule. Use
                  these only to start early or end early — changes apply for
                  everyone (not a local preview).
                </Text>
                {canStart ? (
                  <BaseButton
                    title={lifecycleBusy ? "Starting…" : "Start event"}
                    variety="primary"
                    btnWidth="100%"
                    isDisabled={lifecycleBusy}
                    onPress={onStartEvent}
                  />
                ) : null}
                {canEnd ? (
                  <BaseButton
                    title={lifecycleBusy ? "Ending…" : "End event"}
                    variety="secondary"
                    btnWidth="100%"
                    isDisabled={lifecycleBusy}
                    onPress={onEndEvent}
                  />
                ) : null}
                {!canStart && !canEnd ? (
                  <Text fontSize="sm" color={muted}>
                    {statusUpper === "ENDED" || statusUpper === "CANCELLED"
                      ? "This event is already in History."
                      : canLifecycle
                        ? "No lifecycle action available right now."
                        : "Lead+ can start or end the event from here."}
                  </Text>
                ) : null}
                {lifecycleStatus ? (
                  <Text fontSize="sm" color={text}>
                    {lifecycleStatus}
                  </Text>
                ) : null}
              </VStack>
            </BaseCard>
          ) : null}

          <BaseCard title="Danger zone" titleAlign="start" variant="outline">
            <VStack space={3} alignItems="stretch">
              {canDelete ? (
                <BaseButton
                  title={isDeletingEvent ? "Deleting…" : "Delete event"}
                  variety="secondary"
                  btnWidth="100%"
                  isDisabled={isDeletingEvent}
                  onPress={onDeleteEvent}
                />
              ) : (
                <Text fontSize="sm" color={muted}>
                  Only managers and owners can delete the current event.
                </Text>
              )}
              {deleteEventStatus ? (
                <Text fontSize="sm" color={text}>
                  {deleteEventStatus}
                </Text>
              ) : null}
            </VStack>
          </BaseCard>
        </VStack>
      </ScrollView>
    </ScreenLayout>
  );
}
