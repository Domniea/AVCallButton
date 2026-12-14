import type { NavigatorScreenParams } from "@react-navigation/native";

export type AuthStackParamList = {
  login: undefined;
  signup: undefined;
  signupConfirm: { email: string };
  /** Optional `token` when opened via deep link, e.g. `invite?token=…` */
  invite: { token?: string };
};

/** Shared room detail params (Dash + Alerts stacks). */
export type RoomDetailParams = {
  workspaceId: string;
  eventId: string;
  roomId: string;
};

/** Dash tab stack: event home → zones/staff setup → zone/room detail (tabs stay visible). */
export type DashStackParamList = {
  eventHome: { workspaceId: string; eventId: string };
  eventZones: { workspaceId: string; eventId: string };
  eventStaff: { workspaceId: string; eventId: string };
  zoneDetail: { workspaceId: string; eventId: string; zoneId: string };
  roomDetail: RoomDetailParams;
};

/** Alerts tab: live board; room detail is for packet/docs only. */
export type AlertsStackParamList = {
  alertsHome: undefined;
  roomDetail: RoomDetailParams;
};

export type ChatStackParamList = {
  chatHome: undefined;
  chatThread: { threadId: string; title?: string };
  newDm: undefined;
};

/** Tabs only after an event is selected. Settings live in the drawer → MainStack. */
export type MainTabParamList = {
  dash: NavigatorScreenParams<DashStackParamList>;
  alerts: NavigatorScreenParams<AlertsStackParamList>;
  chat: NavigatorScreenParams<ChatStackParamList>;
};

export type MainStackParamList = {
  workspaceSelector: undefined;
  /** Workspace overview (events). INTERNAL members also get Staff/Settings tools. */
  eventSelector: { workspaceId: string };
  crewEventSelector: { workspaceId: string };
  workspaceStaff: { workspaceId: string };
  workspaceMemberDetail: {
    workspaceId: string;
    userId: string;
    email: string | null;
    displayName: string | null;
    roleName: string;
    roleRank: number;
    joinedAt: string;
  };
  workspaceSettings: { workspaceId: string };
  /** Account settings hub (pre-event + via event drawer). */
  settings: undefined;
  settingsProfile: undefined;
  settingsAccount: undefined;
  settingsAppearance: undefined;
  settingsNotifications: undefined;
  settingsDevices: undefined;
  settingsEvent: undefined;
  /** @deprecated Prefer workspaceSettings — kept for old links. */
  settingsWorkspace: undefined;
  settingsAbout: undefined;
  /** Developer tools (from Settings). */
  devMenu: undefined;
  /** Optional `token` when opened via deep link while signed in */
  invite: { token?: string };
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
};
