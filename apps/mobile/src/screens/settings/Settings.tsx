import React, { useCallback, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

import type { AppDispatch, RootState } from "@av/store";
import { fetchEventsThunk, fetchWorkspacesThunk } from "@av/store";
import { logoutThunk } from "@av/store/src/auth";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ListRow } from "../../../components/ListRow";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { UserAvatar } from "../../../components/UserAvatar";
import { HStack, Text, VStack, useColorMode } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import {
  clearLastSession,
  getLastSession,
  type LastSession,
} from "../../lib/lastSession";
import { canDeleteEvent } from "../../lib/viewMode";
import type { MainStackParamList } from "../../navigation/types";
import { navigateToWorkspaceSelector } from "../../navigation/navigateToWorkspaceSelector";

type SettingsNav = NativeStackNavigationProp<MainStackParamList, "settings">;

export default function Settings() {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation<SettingsNav>();
  const { colorMode } = useColorMode();
  const { text, muted } = useThemeColors();

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const user = useSelector((state: RootState) => state.auth.user);
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const events = useSelector((state: RootState) => state.events.events);

  const [session, setSession] = useState<LastSession | null>(null);
  const [permission, setPermission] = useState<string>("undetermined");

  useEffect(() => {
    void (async () => {
      const { status } = await Notifications.getPermissionsAsync();
      setPermission(status);
    })();
  }, []);

  useEffect(() => {
    if (authStatus === "authenticated" && workspaces.length === 0) {
      void dispatch(fetchWorkspacesThunk());
    }
  }, [authStatus, workspaces.length, dispatch]);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const next = await getLastSession();
        setSession(next);
        if (next) {
          void dispatch(fetchEventsThunk(next.workspaceId));
        }
        const { status } = await Notifications.getPermissionsAsync();
        setPermission(status);
      })();
    }, [dispatch]),
  );

  const activeWorkspace = workspaces.find(
    (w) => w.workspaceId === session?.workspaceId,
  );
  const currentEvent = events.find((e) => e.id === session?.eventId);
  const showEventRow =
    session != null &&
    activeWorkspace != null &&
    canDeleteEvent(activeWorkspace.roleRank);

  const onLogout = async () => {
    try {
      await dispatch(logoutThunk()).unwrap();
      await AsyncStorage.removeItem("inviteToken");
      await clearLastSession();
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  if (authStatus === "unauthenticated") {
    return null;
  }

  const headerName =
    user?.displayName?.trim() || user?.email || user?.id || "Account";

  return (
    <ScreenLayout title="Settings" showBack showMenu={false} maxW="640">
      <BaseCard variant="elevated">
        <HStack space={3} alignItems="center">
          <UserAvatar
            name={headerName}
            imageUri={user?.avatarUrl}
            size={56}
          />
          <VStack flex={1} space={0.5}>
            <Text
              fontSize="md"
              fontWeight="semibold"
              color={text}
              numberOfLines={1}
            >
              {headerName}
            </Text>
            <Text fontSize="sm" color={muted} numberOfLines={1}>
              {user?.email ??
                (activeWorkspace?.name
                  ? `${activeWorkspace.name}${currentEvent?.name ? ` · ${currentEvent.name}` : ""}`
                  : "Account & preferences")}
            </Text>
          </VStack>
        </HStack>
      </BaseCard>

      <VStack space={2} alignItems="stretch">
        <ListRow
          title="Profile"
          subtitle="Name and photo"
          onPress={() => navigation.navigate("settingsProfile")}
        />
        <ListRow
          title="Appearance"
          subtitle={colorMode === "dark" ? "Dark" : "Light"}
          onPress={() => navigation.navigate("settingsAppearance")}
        />
        <ListRow
          title="Notifications"
          subtitle={`Permission: ${permission}`}
          onPress={() => navigation.navigate("settingsNotifications")}
        />
        {showEventRow || session ? (
          <ListRow
            title="Current event"
            subtitle={currentEvent?.name ?? "Manage selected event"}
            onPress={() => navigation.navigate("settingsEvent")}
          />
        ) : null}
        <ListRow
          title="Developer"
          subtitle="Testing tools"
          onPress={() => navigation.navigate("devMenu")}
        />
      </VStack>

      <HStack space={2} flexWrap="wrap" mt={2}>
        <BaseButton
          title="Switch workspace"
          variety="tertiary"
          btnWidth="auto"
          onPress={() => navigateToWorkspaceSelector(navigation)}
        />
        <BaseButton
          title="Log out"
          variety="secondary"
          btnWidth="auto"
          onPress={() => void onLogout()}
        />
      </HStack>
    </ScreenLayout>
  );
}
