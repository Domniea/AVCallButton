import React, { useCallback, useState } from "react";
import { Alert } from "react-native";
import { useDispatch, useSelector } from "react-redux";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import type { AppDispatch, RootState } from "@av/store";
import { deleteEventThunk, fetchEventsThunk, fetchWorkspacesThunk } from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import {
  clearLastSession,
  getLastSession,
  type LastSession,
} from "../../lib/lastSession";
import { canDeleteEvent } from "../../lib/viewMode";
import { workspaceDisplayName } from "../../lib/workspaceDisplayName";
import type { MainStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<MainStackParamList, "settingsEvent">;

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

  return (
    <ScreenLayout title="Current event" showBack showMenu={false} maxW="640">
      <BaseCard title="Event" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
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
              Only leads and admins can delete the current event.
            </Text>
          )}
          {deleteEventStatus ? (
            <Text fontSize="sm" color={text}>
              {deleteEventStatus}
            </Text>
          ) : null}
        </VStack>
      </BaseCard>
    </ScreenLayout>
  );
}
