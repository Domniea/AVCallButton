import React, { useEffect, useState } from "react";
import { VStack, Text, HStack } from "../../../components/ui/layout";
import { useDispatch, useSelector } from "react-redux";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";

import type { AppDispatch, RootState } from "@av/store";
import {
  canAccessWorkspaceDash,
  fetchWorkspacesThunk,
  fetchEventsThunk,
  setActiveWorkspace,
} from "@av/store";
import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { BasePill } from "../../../components/BasePill";
import { ListRow } from "../../../components/ListRow";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { canAccessAdminDash } from "../../lib/viewMode";
import { workspaceDisplayName } from "../../lib/workspaceDisplayName";
import CreateEventModal from "../app/CreateEventModal";
import type { MainStackParamList } from "../../navigation/types";
import {
  navigateToEventHome,
  navigateToWorkspaceSelector,
} from "../../navigation/navigateToWorkspaceSelector";

type EventSelectorNav = NativeStackNavigationProp<MainStackParamList, "eventSelector">;
type EventSelectorRoute = RouteProp<MainStackParamList, "eventSelector">;

export default function EventSelector() {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation<EventSelectorNav>();
  const route = useRoute<EventSelectorRoute>();
  const { workspaceId } = route.params;
  const [isCreateEventOpen, setIsCreateEventOpen] = useState(false);
  const { muted } = useThemeColors();

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const workspaceFetchStatus = useSelector(
    (state: RootState) => state.workspace.fetchStatus,
  );
  const eventsWorkspaceId = useSelector(
    (state: RootState) => state.events.workspaceId,
  );
  const events = useSelector((state: RootState) => state.events.events);
  const eventsFetchStatus = useSelector(
    (state: RootState) => state.events.fetchStatus,
  );
  const eventsFetchError = useSelector(
    (state: RootState) => state.events.fetchError,
  );

  const eventsMatchRoute =
    eventsWorkspaceId === workspaceId && eventsFetchStatus === "succeeded";

  useEffect(() => {
    if (
      authStatus === "authenticated" &&
      workspaces.length === 0 &&
      workspaceFetchStatus === "idle"
    ) {
      void dispatch(fetchWorkspacesThunk());
    }
  }, [authStatus, workspaces.length, workspaceFetchStatus, dispatch]);

  useEffect(() => {
    const ws = workspaces.find((w) => w.workspaceId === workspaceId);
    if (ws) {
      dispatch(setActiveWorkspace(workspaceId));
    }
  }, [workspaceId, workspaces, dispatch]);

  useEffect(() => {
    if (authStatus !== "authenticated" || !workspaceId) return;
    // Refetch when idle/failed, or when another screen stomped the store onto
    // a different workspace (drawer/settings/chat last-session prefetch).
    if (
      eventsWorkspaceId === workspaceId &&
      (eventsFetchStatus === "loading" || eventsFetchStatus === "succeeded")
    ) {
      return;
    }
    void dispatch(fetchEventsThunk(workspaceId));
  }, [
    authStatus,
    workspaceId,
    eventsWorkspaceId,
    eventsFetchStatus,
    dispatch,
  ]);

  if (authStatus === "idle" || authStatus === "loading") {
    return <LoadingScreen message="Checking session…" />;
  }

  if (authStatus === "unauthenticated") {
    return null;
  }

  const workspace = workspaces.find((w) => w.workspaceId === workspaceId);

  if (workspaceFetchStatus === "loading" && workspaces.length === 0) {
    return <LoadingScreen message="Loading workspace…" />;
  }

  if (workspaceFetchStatus === "succeeded" && !workspace) {
    return (
      <ScreenLayout title="Events" showMenu={false} maxW="720">
        <BaseButton
          title="Select a Workspace"
          variety="tertiary"
          btnWidth="auto"
          onPress={() => navigateToWorkspaceSelector(navigation)}
        />
        <BaseCard title="Workspace not found" variant="outline">
          <Text color={muted} mb={4} fontSize="sm">
            You do not have access to this workspace, or the link is invalid.
          </Text>
          <BaseButton
            title="Select a Workspace"
            onPress={() => navigateToWorkspaceSelector(navigation)}
          />
        </BaseCard>
      </ScreenLayout>
    );
  }

  const canCreateShow = workspace
    ? canAccessAdminDash(workspace.roleRank)
    : false;
  const showWorkspaceDash = canAccessWorkspaceDash(workspace);

  return (
    <>
      <CreateEventModal
        isOpen={isCreateEventOpen}
        workspaceId={workspaceId}
        onClose={() => setIsCreateEventOpen(false)}
      />
      <ScreenLayout
        title={showWorkspaceDash ? "Overview" : "Events"}
        subtitle={workspace ? workspaceDisplayName(workspace) : undefined}
        showMenu={false}
        maxW="720"
      >
        {workspace ? (
          <HStack space={2} flexWrap="wrap" alignItems="center">
            <BasePill label={workspace.type} />
            {workspace.membershipType === "EXTERNAL" ? (
              <BasePill label="Event seat" variant="warning" />
            ) : null}
            {workspace.role != null ? (
              <BasePill label={workspace.role} variant="primary" />
            ) : (
              <BasePill label="Role pending" variant="warning" />
            )}
            <Text fontSize="sm" color={muted}>
              {workspace.eventCount} event
              {workspace.eventCount === 1 ? "" : "s"}
            </Text>
          </HStack>
        ) : null}

        {showWorkspaceDash ? (
          <VStack space={2} alignItems="stretch">
            <Text fontSize="sm" color={muted}>
              Workspace tools
            </Text>
            <HStack space={2} flexWrap="wrap">
              <BaseButton
                title="Staff"
                variety="secondary"
                btnWidth="auto"
                onPress={() =>
                  navigation.navigate("workspaceStaff", { workspaceId })
                }
              />
              <BaseButton
                title="Settings"
                variety="secondary"
                btnWidth="auto"
                onPress={() =>
                  navigation.navigate("workspaceSettings", { workspaceId })
                }
              />
              <BaseButton
                title="Messaging"
                variety="tertiary"
                btnWidth="auto"
                isDisabled
                onPress={() => undefined}
              />
              <BaseButton
                title="Files"
                variety="tertiary"
                btnWidth="auto"
                isDisabled
                onPress={() => undefined}
              />
            </HStack>
          </VStack>
        ) : null}

        <BaseCard variant="outline">
          {canCreateShow && (
            <BaseButton
              title="Create show"
              onPress={() => setIsCreateEventOpen(true)}
            />
          )}

          {!eventsMatchRoute &&
            eventsFetchStatus !== "failed" &&
            !(
              eventsWorkspaceId === workspaceId &&
              eventsFetchStatus === "loading" &&
              events.length > 0
            ) && (
            <Text fontSize="sm" color={muted} mt={canCreateShow ? 3 : 0}>
              Loading events…
            </Text>
          )}

          {eventsWorkspaceId === workspaceId &&
            eventsFetchStatus === "failed" &&
            eventsFetchError && (
            <VStack space={2} alignItems="flex-start" mt={3}>
              <Text fontSize="sm" color={muted}>
                {eventsFetchError}
              </Text>
              <BaseButton
                title="Retry"
                variety="tertiary"
                btnWidth="auto"
                onPress={() => void dispatch(fetchEventsThunk(workspaceId))}
              />
            </VStack>
          )}

          {eventsWorkspaceId === workspaceId &&
            events.length === 0 &&
            eventsFetchStatus === "succeeded" && (
            <Text fontSize="sm" color={muted} mt={canCreateShow ? 3 : 0}>
              No events yet.
            </Text>
          )}

          {eventsWorkspaceId === workspaceId && events.length > 0 && (
            <VStack space={2} mt={3}>
              {events.map((ev) => {
                const subtitle = [
                  ev.status,
                  ev.startTime ? new Date(ev.startTime).toLocaleString() : null,
                  `${ev.zones.length} zone${ev.zones.length === 1 ? "" : "s"}`,
                  `${ev.rooms.length} room${ev.rooms.length === 1 ? "" : "s"}`,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <ListRow
                    key={ev.id}
                    title={ev.name}
                    subtitle={subtitle}
                      onPress={() =>
                        navigateToEventHome(navigation, workspaceId, ev.id)
                      }
                  />
                );
              })}
            </VStack>
          )}
        </BaseCard>

        <BaseButton
          title="Back"
          variety="tertiary"
          btnWidth="auto"
          onPress={() => navigateToWorkspaceSelector(navigation)}
        />
      </ScreenLayout>
    </>
  );
}
