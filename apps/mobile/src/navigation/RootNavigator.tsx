import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
} from "@react-navigation/native";
import { useSelector } from "react-redux";

import type { RootState } from "@av/store";
import { LoadingScreen } from "../../components/LoadingScreen";
import { useColorMode } from "../../providers/ColorModeProvider";
import { useNavColors } from "../../hooks/useNavColors";
import ProfileSetup from "../screens/onboarding/ProfileSetup";
import AuthNavigator from "./AuthNavigator";
import MainNavigator from "./MainNavigator";
import { navigationRef } from "./navigationRef";

// Auth and Main trees swap via ternary; linking covers both route maps.
const linking = {
  prefixes: [
    "avcallbutton://",
    "https://avcallbutton.com",
    "http://localhost:3000",
  ],
  config: {
    screens: {
      login: "login",
      signup: "signup",
      signupConfirm: "signup-confirm",
      invite: "invite",
      workspaceSelector: "workspaces",
      settings: "settings",
      devMenu: "dev",
      eventSelector: "workspace/:workspaceId",
      workspaceStaff: "workspace/:workspaceId/staff",
      workspaceSettings: "workspace/:workspaceId/settings",
      crewEventSelector: "crew/workspace/:workspaceId",
      MainTabs: {
        screens: {
          dash: {
            screens: {
              eventHome: "workspace/:workspaceId/event/:eventId",
              eventZones: "workspace/:workspaceId/event/:eventId/zones",
              eventStaff: "workspace/:workspaceId/event/:eventId/staff",
              zoneDetail: "workspace/:workspaceId/event/:eventId/zone/:zoneId",
              roomDetail: "workspace/:workspaceId/event/:eventId/room/:roomId",
            },
          },
          alerts: {
            screens: {
              alertsHome: "event/alerts",
              roomDetail: "event/alerts/room/:roomId",
            },
          },
          chat: {
            screens: {
              chatHome: "event/chat",
              chatThread: "event/chat/thread/:threadId",
              newDm: "event/chat/new",
            },
          },
        },
      },
    },
  },
} as const;

export default function RootNavigator() {
  const authStatus = useSelector((state: RootState) => state.auth.status);
  const user = useSelector((state: RootState) => state.auth.user);
  const { colorMode } = useColorMode();
  const { navThemeColors } = useNavColors();
  const isDark = colorMode === "dark";
  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      ...navThemeColors,
    },
  };

  let tree;
  if (authStatus === "idle" || authStatus === "loading") {
    tree = <LoadingScreen message="Checking session…" />;
  } else if (authStatus === "authenticated") {
    if (!user) {
      tree = <LoadingScreen message="Loading profile…" />;
    } else if (!user.displayName?.trim()) {
      tree = <ProfileSetup />;
    } else {
      tree = <MainNavigator />;
    }
  } else {
    tree = <AuthNavigator />;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking as any}
      theme={navTheme}
    >
      {tree}
    </NavigationContainer>
  );
}
