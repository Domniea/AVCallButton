import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";

import type { AppDispatch, RootState, WorkspaceSummary } from "@av/store";
import {
  canAccessWorkspaceDash,
  fetchEventsThunk,
  fetchWorkspacesThunk,
  setActiveWorkspace,
} from "@av/store";

import { UserAvatar } from "../../components/UserAvatar";
import { WorkspaceMark } from "../../components/WorkspaceMark";
import { phaseLabel, resolveEventPhase } from "../event/eventPhase";
import { useViewMode } from "../hooks/useViewMode";
import {
  clearLastSession,
  getLastSession,
  type LastSession,
} from "../lib/lastSession";
import { canAccessAdminDash, resolveViewMode } from "../lib/viewMode";
import { workspaceDisplayName } from "../lib/workspaceDisplayName";
import { useEventDrawer } from "./EventDrawerContext";
import type { MainStackParamList } from "./types";

const DRAWER_WIDTH = Math.min(300, Dimensions.get("window").width * 0.82);
const NAVY = "#101828";
const NAVY_MUTED = "#667085";
const NAVY_ACTIVE_BG = "rgba(59, 130, 246, 0.18)";
const ACCENT = "#3B82F6";

type DrawerNav = NativeStackNavigationProp<MainStackParamList>;

type DrawerItem = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  leadOnly?: boolean;
  /** Org manager+ only — workspace name, ranks, etc. */
  orgAdminOnly?: boolean;
  /** INTERNAL workspace members only (org dash / People). */
  requiresInternalWorkspace?: boolean;
};

export function AppDrawer() {
  const { isOpen, closeDrawer } = useEventDrawer();
  const navigation = useNavigation<DrawerNav>();
  const dispatch = useDispatch<AppDispatch>();
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const [visible, setVisible] = useState(false);
  const [session, setSession] = useState<LastSession | null>(null);
  const [workspaceSheetOpen, setWorkspaceSheetOpen] = useState(false);

  const { viewMode } = useViewMode();
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const events = useSelector((state: RootState) => state.events.events);
  const eventsWorkspaceId = useSelector(
    (state: RootState) => state.events.workspaceId,
  );
  const eventsWorkspaceIdRef = useRef(eventsWorkspaceId);
  eventsWorkspaceIdRef.current = eventsWorkspaceId;
  const crewDetail = useSelector(
    (state: RootState) => state.crewDash.eventDetail,
  );
  const crewEventId = useSelector((state: RootState) => state.crewDash.eventId);
  const user = useSelector((state: RootState) => state.auth.user);

  useEffect(() => {
    if (!isOpen) return;
    void getLastSession().then((next) => {
      setSession(next);
      // Only prefetch when the store is already on this workspace (or empty).
      // Fetching a different last-session workspace races EventSelector and can
      // leave the events screen stuck on "Loading events…".
      const currentEventsWorkspaceId = eventsWorkspaceIdRef.current;
      if (
        next?.workspaceId &&
        (currentEventsWorkspaceId == null ||
          currentEventsWorkspaceId === next.workspaceId)
      ) {
        void dispatch(fetchEventsThunk(next.workspaceId));
      }
    }).catch(() => setSession(null));
    void dispatch(fetchWorkspacesThunk());
  }, [isOpen, dispatch]);

  useEffect(() => {
    if (isOpen) {
      setVisible(true);
      Animated.timing(slide, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }).start();
      return;
    }
    setWorkspaceSheetOpen(false);
    Animated.timing(slide, {
      toValue: -DRAWER_WIDTH,
      duration: 180,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setVisible(false);
    });
  }, [isOpen, slide]);

  const workspace = workspaces.find(
    (w) => w.workspaceId === session?.workspaceId,
  );
  const eventFromList =
    eventsWorkspaceId === session?.workspaceId
      ? events.find((e) => e.id === session?.eventId)
      : undefined;
  const eventFromCrew =
    crewEventId === session?.eventId ? crewDetail?.event : undefined;
  const event = eventFromList ?? eventFromCrew;
  const roleRank = workspace?.roleRank ?? 0;
  const mode = resolveViewMode(roleRank, viewMode);
  const isLead = mode === "admin" && canAccessAdminDash(roleRank);
  const roleLabel =
    (crewEventId === session?.eventId
      ? crewDetail?.assignment?.roleName?.trim()
      : null) ||
    workspace?.roleName?.trim() ||
    workspace?.role?.trim() ||
    null;
  const eventStatusLabel = event?.status
    ? phaseLabel(resolveEventPhase(event))
    : null;
  const youLabel =
    user?.displayName?.trim() || user?.email?.split("@")[0] || null;

  const runAndClose = useCallback(
    (action: () => void) => {
      closeDrawer();
      requestAnimationFrame(action);
    },
    [closeDrawer],
  );

  const openWorkspaceSwitcher = useCallback(() => {
    // Keep drawer open; sheet renders as a top layer inside the same Modal.
    setWorkspaceSheetOpen(true);
  }, []);

  const openWorkspaceEvents = useCallback(
    (ws: WorkspaceSummary) => {
      setWorkspaceSheetOpen(false);
      dispatch(setActiveWorkspace(ws.workspaceId));
      // Drop old event session so MainTabs hooks don't refetch the previous workspace.
      void clearLastSession();
      const nextMode = resolveViewMode(ws.roleRank, viewMode);
      const admin =
        nextMode === "admin" && canAccessAdminDash(ws.roleRank);
      runAndClose(() => {
        if (admin) {
          navigation.navigate("eventSelector", {
            workspaceId: ws.workspaceId,
          });
        } else {
          navigation.navigate("crewEventSelector", {
            workspaceId: ws.workspaceId,
          });
        }
      });
    },
    [dispatch, navigation, runAndClose, viewMode],
  );

  const onDrawerRequestClose = useCallback(() => {
    if (workspaceSheetOpen) {
      setWorkspaceSheetOpen(false);
      return;
    }
    closeDrawer();
  }, [closeDrawer, workspaceSheetOpen]);

  const goTab = useCallback(
    (
      tab: "dash" | "alerts" | "chat",
      dashScreen?: "eventHome" | "eventZones" | "eventStaff",
    ) => {
      runAndClose(() => {
        if (tab === "alerts") {
          navigation.navigate("MainTabs", {
            screen: "alerts",
            params: { screen: "alertsHome" },
          });
          return;
        }
        if (tab === "chat") {
          navigation.navigate("MainTabs", {
            screen: "chat",
            params: { screen: "chatHome" },
          });
          return;
        }
        if (!dashScreen || !session) {
          navigation.navigate("MainTabs");
          return;
        }
        navigation.navigate("MainTabs", {
          screen: "dash",
          params: {
            screen: dashScreen,
            params: {
              workspaceId: session.workspaceId,
              eventId: session.eventId,
            },
          },
        });
      });
    },
    [navigation, runAndClose, session],
  );

  const items = useMemo((): DrawerItem[] => {
    const rows: DrawerItem[] = [
      {
        key: "overview",
        label: "Overview",
        icon: "grid-outline",
        onPress: () => goTab("dash", "eventHome"),
      },
      {
        key: "alerts",
        label: "Alerts",
        icon: "notifications-outline",
        onPress: () => goTab("alerts"),
      },
      {
        key: "chat",
        label: "Chat",
        icon: "chatbubble-outline",
        onPress: () => goTab("chat"),
      },
      {
        key: "zones",
        label: "Zones & rooms",
        icon: "map-outline",
        leadOnly: true,
        onPress: () => goTab("dash", "eventZones"),
      },
      {
        key: "staff",
        label: "Event team",
        icon: "people-outline",
        leadOnly: true,
        onPress: () => goTab("dash", "eventStaff"),
      },
      {
        key: "workspaceHome",
        label: "Organization",
        icon: "business-outline",
        requiresInternalWorkspace: true,
        onPress: () =>
          runAndClose(() => {
            if (!session?.workspaceId) return;
            navigation.navigate("eventSelector", {
              workspaceId: session.workspaceId,
            });
          }),
      },
      {
        key: "settings",
        label: "Account",
        icon: "settings-outline",
        onPress: () => runAndClose(() => navigation.navigate("settings")),
      },
    ];
    return rows.filter((row) => {
      if (row.requiresInternalWorkspace) {
        return Boolean(workspace && canAccessWorkspaceDash(workspace));
      }
      if (row.leadOnly) return isLead;
      return true;
    });
  }, [goTab, isLead, navigation, runAndClose, session?.workspaceId, workspace]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onDrawerRequestClose}
      statusBarTranslucent
    >
      {/* Full-screen host so the sheet can cover drawer + tabs. */}
      <View style={styles.host}>
        <View style={styles.root}>
          <Animated.View
            style={[
              styles.panel,
              {
                width: DRAWER_WIDTH,
                paddingTop: insets.top + 16,
                paddingBottom: insets.bottom + 16,
                transform: [{ translateX: slide }],
              },
            ]}
          >
            <View style={styles.brandBlock}>
              <Text style={styles.brand}>AV Call</Text>
              <Text style={styles.brandSub} numberOfLines={1}>
                {event?.name ?? "No event selected"}
              </Text>
              {workspace ? (
                <Pressable
                  onPress={openWorkspaceSwitcher}
                  style={({ pressed }) => [
                    styles.workspaceSwitch,
                    pressed && styles.navItemPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Switch workspace"
                >
                  <WorkspaceMark
                    name={workspaceDisplayName(workspace)}
                    type={workspace.type}
                    size={32}
                  />
                  <View style={styles.workspaceSwitchText}>
                    <Text style={styles.workspaceSwitchLabel} numberOfLines={1}>
                      {workspaceDisplayName(workspace)}
                    </Text>
                    <Text style={styles.workspaceSwitchHint}>
                      Tap to switch
                    </Text>
                  </View>
                  <Ionicons name="chevron-down" size={18} color="#D0D5DD" />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.eventInfo}>
              <Text style={styles.sectionLabel}>This event</Text>
              {eventStatusLabel ? (
                <Text style={styles.infoLine}>
                  Status: {eventStatusLabel}
                </Text>
              ) : null}
              {roleLabel ? (
                <Text style={styles.infoLine} numberOfLines={1}>
                  Your role: {roleLabel}
                </Text>
              ) : null}
              {event?.location ? (
                <Text style={styles.infoLine} numberOfLines={1}>
                  Location: {event.location}
                </Text>
              ) : null}
              {event?.venue ? (
                <Text style={styles.infoLine} numberOfLines={1}>
                  Venue: {event.venue}
                </Text>
              ) : null}
              {youLabel ? (
                <View style={styles.youRow}>
                  <UserAvatar
                    name={youLabel}
                    imageUri={user?.avatarUrl}
                    size={28}
                  />
                  <Text style={styles.infoLine} numberOfLines={1}>
                    {youLabel}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.nav}>
              {items.map((item) => (
                <Pressable
                  key={item.key}
                  onPress={item.onPress}
                  style={({ pressed }) => [
                    styles.navItem,
                    pressed && styles.navItemPressed,
                  ]}
                >
                  <Ionicons name={item.icon} size={20} color="#E4E7EC" />
                  <Text style={styles.navLabel}>{item.label}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.footer}>
              <Pressable
                onPress={() =>
                  runAndClose(() => {
                    if (!session) {
                      navigation.navigate("workspaceSelector");
                      return;
                    }
                    if (isLead) {
                      navigation.navigate("eventSelector", {
                        workspaceId: session.workspaceId,
                      });
                    } else {
                      navigation.navigate("crewEventSelector", {
                        workspaceId: session.workspaceId,
                      });
                    }
                  })
                }
                style={({ pressed }) => [
                  styles.navItem,
                  pressed && styles.navItemPressed,
                ]}
              >
                <Ionicons
                  name="swap-horizontal-outline"
                  size={20}
                  color={ACCENT}
                />
                <Text style={[styles.navLabel, { color: ACCENT }]}>
                  Switch event
                </Text>
              </Pressable>
            </View>
          </Animated.View>

          {/* Remaining screen — tap to dismiss (more reliable than absolute backdrop). */}
          <Pressable
            style={styles.dismissArea}
            onPress={onDrawerRequestClose}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
          />
        </View>

        {workspaceSheetOpen ? (
          <View style={styles.sheetLayer}>
            <Pressable
              style={styles.sheetScrim}
              onPress={() => setWorkspaceSheetOpen(false)}
            />
            <View
              style={[
                styles.sheetCard,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
            >
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>Workspaces</Text>
              <Text style={styles.sheetSubtitle}>
                Pick a workspace, then choose an event
              </Text>
              {workspaces.map((ws) => {
                const label = workspaceDisplayName(ws);
                const current = ws.workspaceId === workspace?.workspaceId;
                return (
                  <Pressable
                    key={ws.workspaceId}
                    onPress={() => openWorkspaceEvents(ws)}
                    style={({ pressed }) => [
                      styles.sheetRow,
                      pressed && styles.sheetRowPressed,
                    ]}
                  >
                    <WorkspaceMark name={label} type={ws.type} size={36} />
                    <View style={styles.sheetRowText}>
                      <Text
                        style={[
                          styles.sheetRowLabel,
                          current && styles.sheetRowLabelActive,
                        ]}
                        numberOfLines={1}
                      >
                        {current ? `✓ ${label}` : label}
                      </Text>
                      <Text style={styles.sheetRowMeta}>
                        {ws.type === "org" ? "Org" : "Personal"}
                        {ws.eventCount > 0
                          ? ` · ${ws.eventCount} events`
                          : ""}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => setWorkspaceSheetOpen(false)}
                style={({ pressed }) => [
                  styles.sheetCancel,
                  pressed && styles.sheetRowPressed,
                ]}
              >
                <Text style={styles.sheetCancelLabel}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
  root: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  dismissArea: {
    flex: 1,
    height: "100%",
  },
  panel: {
    height: "100%",
    backgroundColor: NAVY,
    paddingHorizontal: 16,
  },
  brandBlock: {
    marginBottom: 20,
    paddingHorizontal: 8,
    gap: 4,
  },
  brand: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  brandSub: {
    color: "#F8F9FB",
    fontSize: 14,
    fontWeight: "600",
  },
  workspaceSwitch: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    gap: 10,
    marginTop: 6,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  workspaceSwitchText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  workspaceSwitchLabel: {
    color: "#F8F9FB",
    fontSize: 14,
    fontWeight: "600",
  },
  workspaceSwitchHint: {
    color: NAVY_MUTED,
    fontSize: 11,
  },
  eventInfo: {
    marginBottom: 16,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.06)",
    gap: 4,
  },
  sectionLabel: {
    color: NAVY_MUTED,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  infoLine: {
    color: "#D0D5DD",
    fontSize: 12,
    flexShrink: 1,
  },
  youRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  nav: {
    flex: 1,
    gap: 4,
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  navItemPressed: {
    backgroundColor: NAVY_ACTIVE_BG,
  },
  navLabel: {
    color: "#E4E7EC",
    fontSize: 15,
    fontWeight: "600",
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.12)",
    paddingTop: 12,
  },
  sheetLayer: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-end",
    zIndex: 20,
    elevation: 20,
  },
  sheetScrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheetCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 8,
    paddingHorizontal: 8,
    maxHeight: "78%",
  },
  sheetHandle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(128,128,128,0.45)",
    marginBottom: 8,
  },
  sheetTitle: {
    textAlign: "center",
    fontSize: 14,
    fontWeight: "600",
    color: "#667085",
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  sheetSubtitle: {
    textAlign: "center",
    fontSize: 12,
    color: "#98A2B3",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  sheetRowPressed: {
    backgroundColor: "rgba(0,0,0,0.04)",
  },
  sheetRowText: {
    flex: 1,
    minWidth: 0,
  },
  sheetRowLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#101828",
  },
  sheetRowLabelActive: {
    color: ACCENT,
  },
  sheetRowMeta: {
    marginTop: 2,
    fontSize: 12,
    color: "#667085",
  },
  sheetCancel: {
    marginTop: 4,
    paddingVertical: 14,
    alignItems: "center",
  },
  sheetCancelLabel: {
    fontSize: 16,
    fontWeight: "500",
    color: "#667085",
  },
});
