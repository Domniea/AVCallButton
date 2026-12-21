import { useEffect } from "react";
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSelector } from "react-redux";

import type { RootState } from "@av/store";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { useViewMode } from "../../hooks/useViewMode";
import { getLastSession } from "../../lib/lastSession";
import { resolveViewMode } from "../../lib/viewMode";
import type {
  DashStackParamList,
  MainStackParamList,
} from "../../navigation/types";
import EventDashboard from "./EventDashboard";
import CrewEventDashboard from "./CrewEventDashboard";

type EventHomeNav = NativeStackNavigationProp<DashStackParamList, "eventHome">;

/**
 * Post-event tab home: lead vs crew dashboard based on role + stored view mode.
 */
export default function EventHome() {
  const navigation = useNavigation<EventHomeNav>();
  const route = useRoute<RouteProp<DashStackParamList, "eventHome">>();
  const { viewMode } = useViewMode();
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const workspaceId = route.params?.workspaceId;
  const eventId = route.params?.eventId;

  useEffect(() => {
    if (workspaceId && eventId) return;
    let cancelled = false;
    void getLastSession().then((session) => {
      if (cancelled) return;
      if (!session) {
        navigation
          .getParent()
          ?.getParent()
          ?.navigate("workspaceSelector" as keyof MainStackParamList);
        return;
      }
      navigation.setParams(session);
    });
    return () => {
      cancelled = true;
    };
  }, [navigation, workspaceId, eventId]);

  if (!workspaceId || !eventId) {
    return <LoadingScreen message="Opening event…" />;
  }

  const workspace = workspaces.find((w) => w.workspaceId === workspaceId);
  const mode = resolveViewMode(workspace?.roleRank ?? 0, viewMode);

  return mode === "admin" ? <EventDashboard /> : <CrewEventDashboard />;
}
