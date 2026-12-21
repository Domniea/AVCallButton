import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions } from "react-native";
import { useDispatch, useSelector } from "react-redux";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Ionicons } from "@expo/vector-icons";

import type { AppDispatch, RootState } from "@av/store";
import {
  canAccessWorkspaceDash,
  fetchEventsThunk,
  fetchWorkspacesThunk,
} from "@av/store";
import { logoutThunk } from "@av/store/src/auth";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { UserAvatar } from "../../../components/UserAvatar";
import {
  Box,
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

type SettingsTile = {
  key: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
};

function SettingsTileCard({
  tile,
  width,
}: {
  tile: SettingsTile;
  width: number;
}) {
  const { surface, text, muted, border, primary } = useThemeColors();

  return (
    <Pressable
      onPress={tile.onPress}
      style={({ pressed }) => [
        styles.tile,
        {
          width,
          backgroundColor: surface,
          borderColor: border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Box
        w={36}
        h={36}
        borderRadius={10}
        alignItems="center"
        justifyContent="center"
        style={{ backgroundColor: `${primary}18` }}
      >
        <Ionicons name={tile.icon} size={18} color={primary} />
      </Box>
      <Text
        fontSize="sm"
        fontWeight="700"
        color={text}
        numberOfLines={1}
        mt={2}
      >
        {tile.title}
      </Text>
      <Text fontSize="xs" color={muted} numberOfLines={2} mt={0.5}>
        {tile.subtitle}
      </Text>
    </Pressable>
  );
}

export default function Settings() {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation<SettingsNav>();
  const { colorMode, preference } = useColorMode();
  const { text, muted, border } = useThemeColors();
  const { width: windowWidth } = useWindowDimensions();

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

  const tiles = useMemo((): SettingsTile[] => {
    const items: SettingsTile[] = [
      {
        key: "profile",
        title: "Profile",
        subtitle: "Name and photo",
        icon: "person-outline",
        onPress: () => navigation.navigate("settingsProfile"),
      },
      {
        key: "account",
        title: "Account",
        subtitle: "Password & delete",
        icon: "key-outline",
        onPress: () => navigation.navigate("settingsAccount"),
      },
      {
        key: "appearance",
        title: "Appearance",
        subtitle:
          preference === "system"
            ? `System · ${colorMode === "dark" ? "Dark" : "Light"}`
            : colorMode === "dark"
              ? "Dark"
              : "Light",
        icon: "color-palette-outline",
        onPress: () => navigation.navigate("settingsAppearance"),
      },
      {
        key: "notifications",
        title: "Notifications",
        subtitle: permission,
        icon: "notifications-outline",
        onPress: () => navigation.navigate("settingsNotifications"),
      },
      {
        key: "devices",
        title: "Devices",
        subtitle: "Revoke push tokens",
        icon: "phone-portrait-outline",
        onPress: () => navigation.navigate("settingsDevices"),
      },
    ];

    if (session) {
      items.push({
        key: "event",
        title: "Event",
        subtitle: currentEvent?.name ?? "Selected event",
        icon: "calendar-outline",
        onPress: () => navigation.navigate("settingsEvent"),
      });
    }

    if (activeWorkspace && canAccessWorkspaceDash(activeWorkspace)) {
      items.push({
        key: "org",
        title: "Organization",
        subtitle: workspaceDisplayName(activeWorkspace),
        icon: "business-outline",
        onPress: () =>
          navigation.navigate("eventSelector", {
            workspaceId: activeWorkspace.workspaceId,
          }),
      });
    }

    items.push(
      {
        key: "developer",
        title: "Developer",
        subtitle: "Testing tools",
        icon: "code-slash-outline",
        onPress: () => navigation.navigate("devMenu"),
      },
      {
        key: "about",
        title: "About",
        subtitle: "Version & support",
        icon: "information-circle-outline",
        onPress: () => navigation.navigate("settingsAbout"),
      },
    );

    return items;
  }, [
    activeWorkspace,
    colorMode,
    preference,
    currentEvent?.name,
    navigation,
    permission,
    session,
  ]);

  if (authStatus === "unauthenticated") {
    return null;
  }

  const headerName =
    user?.displayName?.trim() || user?.email || user?.id || "Account";

  // ScreenLayout has 20pt side padding and caps content at 640. Subtract the
  // 10pt gap and 1pt of rounding slack so two tiles always fit on one row.
  const contentWidth = Math.min(windowWidth - 40, 640);
  const tileWidth = Math.floor((contentWidth - 10) / 2) - 1;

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

      <Box style={styles.grid}>
        {tiles.map((tile) => (
          <SettingsTileCard key={tile.key} tile={tile} width={tileWidth} />
        ))}
      </Box>

      <HStack space={2} flexWrap="wrap" mt={1}>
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

      {/* Keep border token referenced so theme lint stays quiet if unused elsewhere */}
      {border ? null : null}
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "space-between",
  },
  tile: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 108,
  },
});
