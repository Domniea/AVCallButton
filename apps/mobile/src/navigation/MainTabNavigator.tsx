import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSelector } from "react-redux";

import type { RootState } from "@av/store";

import { useNavColors } from "../../hooks/useNavColors";
import { useAlertBadgeCount } from "../lib/alerts/useAlertBadgeCount";
import { useChatUnreadTotal } from "../lib/chat/useChatUnreadTotal";
import AlertsStackNavigator from "./AlertsStackNavigator";
import ChatStackNavigator from "./ChatStackNavigator";
import DashStackNavigator from "./DashStackNavigator";
import type { MainTabParamList } from "./types";

const Tab = createBottomTabNavigator<MainTabParamList>();
const TAB_CONTENT_HEIGHT = 52;

export default function MainTabNavigator() {
  const { tabBarBg, tabActive, tabInactive, tabBorder } = useNavColors();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 8);

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const authenticated = authStatus === "authenticated";
  const unreadTotal = useChatUnreadTotal(authenticated);
  const activeAlerts = useAlertBadgeCount(authenticated);
  const chatBadge =
    unreadTotal > 0 ? (unreadTotal > 99 ? "99+" : unreadTotal) : undefined;
  // Omit badge when 0 — bottom-tabs types are number | string only (not null).
  const alertsBadge =
    activeAlerts > 0 ? (activeAlerts > 99 ? "99+" : activeAlerts) : undefined;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: tabActive,
        tabBarInactiveTintColor: tabInactive,
        tabBarShowLabel: true,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
        tabBarItemStyle: {
          justifyContent: "center",
          paddingVertical: 4,
        },
        tabBarStyle: {
          backgroundColor: tabBarBg,
          borderTopColor: tabBorder,
          borderTopWidth: 1,
          height: TAB_CONTENT_HEIGHT + bottomInset,
          paddingTop: 4,
          paddingBottom: bottomInset,
        },
      }}
    >
      <Tab.Screen
        name="dash"
        component={DashStackNavigator}
        options={{
          title: "Overview",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="grid-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="alerts"
        component={AlertsStackNavigator}
        options={{
          title: "Alerts",
          tabBarBadge: alertsBadge,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="notifications-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="chat"
        component={ChatStackNavigator}
        options={{
          title: "Chat",
          tabBarBadge: chatBadge,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}
