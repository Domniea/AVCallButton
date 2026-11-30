import React, { useCallback, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

import type { AppDispatch, RootState } from "@av/store";
import {
  fetchEventsThunk,
  fetchWorkspacesThunk,
  hasPermissionForRank,
} from "@av/store";
import { logoutThunk } from "@av/store/src/auth";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ListRow } from "../../../components/ListRow";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { UserAvatar } from "../../../components/UserAvatar";
import {
  HStack,
  Text,
  VStack,
  useColorMode,
} from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import {
  clearLastSession,
  getLastSession,
  type LastSession,
} from "../../lib/lastSession";
import type { MainStackParamList } from "../../navigation/types";
import { workspaceDisplayName } from "../../lib/workspaceDisplayName";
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

  const notifSubtitle = `Device permission: ${permission}`;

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
                (activeWorkspace
                  ? `${workspaceDisplayName(activeWorkspace)}${currentEvent?.name ? ` · ${currentEvent.name}` : ""}`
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
          title="Account"
          subtitle="Password and delete account"
          onPress={() => navigation.navigate("settingsAccount")}
        />
        <ListRow
          title="Appearance"
          subtitle={colorMode === "dark" ? "Dark" : "Light"}
          onPress={() => navigation.navigate("settingsAppearance")}
        />
        <ListRow
          title="Notifications"
          subtitle={notifSubtitle}
          onPress={() => navigation.navigate("settingsNotifications")}
        />
        <ListRow
          title="Devices"
          subtitle="Revoke push on lost phones"
          onPress={() => navigation.navigate("settingsDevices")}
        />
        {session ? (
          <ListRow
            title="Current event"
            subtitle={currentEvent?.name ?? "Manage selected event"}
            onPress={() => navigation.navigate("settingsEvent")}
          />
        ) : null}
        {activeWorkspace &&
        hasPermissionForRank(activeWorkspace.roleRank, "workspace:update") ? (
          <ListRow
            title="Workspace"
            subtitle={
              activeWorkspace.type === "org"
                ? `${workspaceDisplayName(activeWorkspace)} · name & ranks`
                : `${workspaceDisplayName(activeWorkspace)} · rank names`
            }
            onPress={() => navigation.navigate("settingsWorkspace")}
          />
        ) : null}
        <ListRow
          title="Developer"
          subtitle="Testing tools"
          onPress={() => navigation.navigate("devMenu")}
        />
        <ListRow
          title="About"
          subtitle="Version, privacy, support"
          onPress={() => navigation.navigate("settingsAbout")}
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
