import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useNavColors } from "../../hooks/useNavColors";

import WorkspaceSelector from "../screens/select/WorkspaceSelector";
import EventSelector from "../screens/select/EventSelector";
import CrewEventSelector from "../screens/select/CrewEventSelector";
import Settings from "../screens/settings/Settings";
import SettingsAbout from "../screens/settings/SettingsAbout";
import SettingsAccount from "../screens/settings/SettingsAccount";
import SettingsAppearance from "../screens/settings/SettingsAppearance";
import SettingsDevices from "../screens/settings/SettingsDevices";
import SettingsEvent from "../screens/settings/SettingsEvent";
import SettingsNotifications from "../screens/settings/SettingsNotifications";
import SettingsProfile from "../screens/settings/SettingsProfile";
import SettingsWorkspace from "../screens/settings/SettingsWorkspace";
import WorkspaceStaff from "../screens/workspace/WorkspaceStaff";
import WorkspaceMemberDetail from "../screens/workspace/WorkspaceMemberDetail";
import WorkspaceSettings from "../screens/workspace/WorkspaceSettings";
import DevMenu from "../screens/dev/DevMenu";
import Invite from "../screens/auth/Invite";
import EventShellNavigator from "./EventShellNavigator";
import type { MainStackParamList } from "./types";

const Stack = createNativeStackNavigator<MainStackParamList>();

/** Post-auth stack — headerless; screens use ScreenLayout for title/back/safe area. */
export default function MainNavigator() {
  const { contentBg } = useNavColors();

  return (
    <Stack.Navigator
      initialRouteName="workspaceSelector"
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: contentBg },
        animation: "slide_from_right",
      }}
    >
      <Stack.Screen name="workspaceSelector" component={WorkspaceSelector} />
      <Stack.Screen name="eventSelector" component={EventSelector} />
      <Stack.Screen name="crewEventSelector" component={CrewEventSelector} />
      <Stack.Screen name="workspaceStaff" component={WorkspaceStaff} />
      <Stack.Screen
        name="workspaceMemberDetail"
        component={WorkspaceMemberDetail}
      />
      <Stack.Screen name="workspaceSettings" component={WorkspaceSettings} />
      <Stack.Screen name="settings" component={Settings} />
      <Stack.Screen name="settingsProfile" component={SettingsProfile} />
      <Stack.Screen name="settingsAccount" component={SettingsAccount} />
      <Stack.Screen name="settingsAppearance" component={SettingsAppearance} />
      <Stack.Screen
        name="settingsNotifications"
        component={SettingsNotifications}
      />
      <Stack.Screen name="settingsDevices" component={SettingsDevices} />
      <Stack.Screen name="settingsEvent" component={SettingsEvent} />
      <Stack.Screen name="settingsWorkspace" component={SettingsWorkspace} />
      <Stack.Screen name="settingsAbout" component={SettingsAbout} />
      <Stack.Screen name="devMenu" component={DevMenu} />
      <Stack.Screen name="invite" component={Invite} />
      <Stack.Screen
        name="MainTabs"
        component={EventShellNavigator}
        options={{ gestureEnabled: true }}
      />
    </Stack.Navigator>
  );
}
