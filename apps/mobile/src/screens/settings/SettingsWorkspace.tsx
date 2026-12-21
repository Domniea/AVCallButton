import React, { useCallback, useState } from "react";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSelector } from "react-redux";

import type { RootState } from "@av/store";
import { canAccessWorkspaceDash } from "@av/store";

import { ScreenLayout } from "../../../components/ScreenLayout";
import { Text } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { getLastSession } from "../../lib/lastSession";
import type { MainStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<MainStackParamList>;

/**
 * Legacy entry — redirects INTERNAL members to workspace Overview / Settings.
 */
export default function SettingsWorkspace() {
  const navigation = useNavigation<Nav>();
  const { muted } = useThemeColors();
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const [message, setMessage] = useState("Opening workspace…");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const session = await getLastSession();
        const workspaceId =
          session?.workspaceId ??
          workspaces.find((w) => canAccessWorkspaceDash(w))?.workspaceId;
        if (!active) return;
        if (!workspaceId) {
          setMessage("Open an organization first to use organization tools.");
          return;
        }
        const ws = workspaces.find((w) => w.workspaceId === workspaceId);
        if (ws && !canAccessWorkspaceDash(ws)) {
          setMessage(
            "Organization tools are for internal members. Open an event you’re assigned to instead.",
          );
          return;
        }
        navigation.replace("eventSelector", { workspaceId });
      })();
      return () => {
        active = false;
      };
    }, [navigation, workspaces]),
  );

  return (
    <ScreenLayout title="Organization" showBack showMenu={false} maxW="640">
      <Text fontSize="sm" color={muted}>
        {message}
      </Text>
    </ScreenLayout>
  );
}
