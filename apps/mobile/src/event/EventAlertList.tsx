import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, Pressable } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { fetchAuthSession } from "aws-amplify/auth";
import { useSelector } from "react-redux";

import type {
  EventAlertListItem,
  EventAlertListResponse,
  RootState,
} from "@av/store";
import {
  claimEventAlert,
  requestEventAlertBackup,
  resolveEventAlert,
} from "@av/store";

import { BaseButton } from "../../components/BaseButton";
import { BaseCard } from "../../components/BaseCard";
import { BasePill } from "../../components/BasePill";
import { IconMoreButton } from "../../components/IconMoreButton";
import { InlineAction } from "../../components/InlineAction";
import { HStack, Text, VStack } from "../../components/ui/layout";
import { useColorMode } from "../../providers/ColorModeProvider";
import { useThemeColors } from "../../hooks/useThemeColors";
import type { RoomDetailParams } from "../navigation/types";
import {
  fetchAndSyncEventAlerts,
  getCachedEventAlerts,
  publishAlertBadgeCount,
  subscribeAlertList,
} from "../lib/alerts/alertBadgeCount";
import {
  AlertActionsSheet,
  type AlertActionsTarget,
} from "./AlertActionsSheet";
import {
  claimStatusLabel,
  formatAlertAge,
  priorityLabel,
  requesterTypeLabel,
  severityAccent,
  severityFromPriority,
  severityPillVariant,
  severitySoftBg,
  shouldShowClaimButton,
} from "./alertBoardUi";

type ListFilter = "active" | "pending" | "all";

type Nav = NativeStackNavigationProp<{ roomDetail: RoomDetailParams }>;

const EMPTY_COUNTS = {
  active: 0,
  pending: 0,
  urgent: 0,
  resolved: 0,
  all: 0,
};

function isActiveAlert(alert: EventAlertListItem): boolean {
  return alert.status === "OPEN" || alert.status === "ACKNOWLEDGED";
}

function alertMeta(
  alert: EventAlertListItem,
  myUserId: string | null | undefined,
): string {
  const parts: string[] = [];
  const who = requesterTypeLabel(alert.requesterType);
  if (who) parts.push(who);
  const claim = claimStatusLabel({
    status: alert.status,
    acknowledgedBy: alert.acknowledgedBy,
    myUserId,
    backupRequestedAt: alert.backupRequestedAt,
  });
  if (claim) parts.push(claim);
  if (alert.status === "RESOLVED") {
    parts.push("Resolved");
    const resolvedAge = formatAlertAge(alert.resolvedAt);
    if (resolvedAge) parts.push(resolvedAge);
  } else {
    const age = formatAlertAge(alert.createdAt);
    if (age) parts.push(age);
  }
  return parts.join(" · ");
}

function applyListData(
  data: EventAlertListResponse,
  setAlerts: (rows: EventAlertListItem[]) => void,
  setCounts: (counts: typeof EMPTY_COUNTS) => void,
) {
  setAlerts(data.alerts);
  setCounts({
    active: data.counts.active ?? 0,
    pending: data.counts.pending ?? 0,
    urgent: data.counts.urgent ?? 0,
    resolved: data.counts.resolved ?? 0,
    all: data.counts.all ?? data.alerts.length,
  });
}

/** Alert-centric list for the Alerts tab (Active / Pending / All). */
export function EventAlertList({
  workspaceId,
  eventId,
  enabled = true,
}: {
  workspaceId: string;
  eventId: string;
  enabled?: boolean;
}) {
  const navigation = useNavigation<Nav>();
  const { colorMode } = useColorMode();
  const { muted, text, border, primary, surface, bg } = useThemeColors();
  const myUserId = useSelector((state: RootState) => state.auth.user?.id);

  const cached = getCachedEventAlerts(eventId);
  const [actionTarget, setActionTarget] = useState<AlertActionsTarget | null>(
    null,
  );
  const [alerts, setAlerts] = useState<EventAlertListItem[]>(
    () => cached?.alerts ?? [],
  );
  const [counts, setCounts] = useState(() =>
    cached?.counts
      ? {
          active: cached.counts.active ?? 0,
          pending: cached.counts.pending ?? 0,
          urgent: cached.counts.urgent ?? 0,
          resolved: cached.counts.resolved ?? 0,
          all: cached.counts.all ?? cached.alerts.length,
        }
      : EMPTY_COUNTS,
  );
  const [status, setStatus] = useState<
    "idle" | "loading" | "succeeded" | "failed"
  >(cached ? "succeeded" : "idle");
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ListFilter>("active");
  const [isFocused, setIsFocused] = useState(false);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);

  const loadAlerts = useCallback(
    async (opts?: { quiet?: boolean }) => {
      if (!opts?.quiet) setStatus("loading");
      setError(null);
      try {
        const data = await fetchAndSyncEventAlerts(eventId);
        if (!data) throw new Error("Not signed in");
        applyListData(data, setAlerts, setCounts);
        setStatus("succeeded");
      } catch (err) {
        console.error("Failed to load event alerts:", err);
        setStatus("failed");
        setError(
          err instanceof Error ? err.message : "Could not load alerts",
        );
      }
    },
    [eventId],
  );

  // Ably invalidation (via badge sync) + backup poll update this list in the background.
  useEffect(() => {
    if (!enabled) return;
    return subscribeAlertList((syncedEventId, data) => {
      if (syncedEventId !== eventId) return;
      applyListData(data, setAlerts, setCounts);
      setStatus("succeeded");
      setError(null);
    });
  }, [enabled, eventId]);

  useFocusEffect(
    useCallback(() => {
      if (!enabled) {
        setIsFocused(false);
        return;
      }
      setIsFocused(true);
      const hasCache = getCachedEventAlerts(eventId) != null;
      void loadAlerts({ quiet: hasCache });
      return () => setIsFocused(false);
    }, [enabled, eventId, loadAlerts]),
  );

  // Refetch when returning to the app while Alerts is focused (Ably may have been suspended).
  useEffect(() => {
    if (!enabled || !isFocused) return;

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void loadAlerts({ quiet: true });
    });

    return () => {
      if (sub && typeof sub.remove === "function") sub.remove();
    };
  }, [enabled, isFocused, loadAlerts]);

  const filteredAlerts = useMemo(() => {
    if (filter === "active") return alerts.filter(isActiveAlert);
    if (filter === "pending") {
      return alerts.filter(
        (alert) => isActiveAlert(alert) && alert.priority === "MEDIUM",
      );
    }
    return alerts;
  }, [alerts, filter]);

  const patchAlert = useCallback((next: EventAlertListItem) => {
    setAlerts((rows) =>
      sortClientAlerts(rows.map((row) => (row.id === next.id ? next : row))),
    );
  }, []);

  const handleClaim = useCallback(
    async (alertId: string) => {
      const target = alerts.find((row) => row.id === alertId);
      if (!target || !isActiveAlert(target)) return;
      setBusyAlertId(alertId);
      setError(null);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) throw new Error("Not signed in");
        const result = await claimEventAlert(token, eventId, alertId);
        patchAlert({
          ...target,
          ...result.alert,
          roomName: target.roomName,
          zoneId: target.zoneId,
          zoneName: target.zoneName,
          coverageMemberCount: target.coverageMemberCount,
        });
        void loadAlerts({ quiet: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not claim alert");
      } finally {
        setBusyAlertId(null);
      }
    },
    [alerts, eventId, loadAlerts, patchAlert],
  );

  const handleBackup = useCallback(
    async (alertId: string) => {
      const target = alerts.find((row) => row.id === alertId);
      if (!target || !isActiveAlert(target)) return;
      setBusyAlertId(alertId);
      setError(null);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) throw new Error("Not signed in");
        const result = await requestEventAlertBackup(token, eventId, alertId);
        patchAlert({
          ...target,
          ...result.alert,
          roomName: target.roomName,
          zoneId: target.zoneId,
          zoneName: target.zoneName,
          coverageMemberCount: target.coverageMemberCount,
        });
        void loadAlerts({ quiet: true });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not request backup",
        );
      } finally {
        setBusyAlertId(null);
      }
    },
    [alerts, eventId, loadAlerts, patchAlert],
  );

  const handleResolve = useCallback(
    async (alertId: string) => {
      const previous = alerts;
      const previousCounts = counts;
      const target = alerts.find((row) => row.id === alertId);
      if (!target || !isActiveAlert(target)) return;

      setBusyAlertId(alertId);
      setError(null);

      const remainingActive = alerts.filter(
        (row) => row.id !== alertId && isActiveAlert(row),
      );
      const optimisticResolved: EventAlertListItem = {
        ...target,
        status: "RESOLVED",
        resolvedAt: new Date().toISOString(),
      };
      const nextAlerts = sortClientAlerts([
        ...remainingActive,
        optimisticResolved,
        ...alerts.filter(
          (row) => row.id !== alertId && row.status === "RESOLVED",
        ),
      ]);
      const nextActive = remainingActive.length;
      setAlerts(nextAlerts);
      setCounts({
        active: nextActive,
        pending: remainingActive.filter((row) => row.priority === "MEDIUM")
          .length,
        urgent: remainingActive.filter((row) => row.priority === "HIGH")
          .length,
        resolved: previousCounts.resolved + 1,
        all: remainingActive.length + previousCounts.resolved + 1,
      });
      // Bumps localEpoch so in-flight badge/list polls cannot revive the count.
      publishAlertBadgeCount(nextActive);

      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) throw new Error("Not signed in");
        await resolveEventAlert(token, eventId, alertId);
        void loadAlerts({ quiet: true });
      } catch (err) {
        setAlerts(previous);
        setCounts(previousCounts);
        publishAlertBadgeCount(previousCounts.active);
        setError(
          err instanceof Error ? err.message : "Could not resolve alert",
        );
      } finally {
        setBusyAlertId(null);
      }
    },
    [alerts, counts, eventId, loadAlerts],
  );

  const openRoomForAlert = useCallback(
    (alertId: string) => {
      const alert = alerts.find((row) => row.id === alertId);
      if (!alert) return;
      navigation.navigate("roomDetail", {
        workspaceId,
        eventId,
        roomId: alert.roomId,
      });
    },
    [alerts, eventId, navigation, workspaceId],
  );

  return (
    <>
    <BaseCard title="Alerts" titleAlign="start" variant="elevated">
      <Text fontSize="sm" color={muted} mb={2}>
        Active requests across rooms. Claim, backup, or resolve here — open a
        room for documents and coverage.
      </Text>

      <HStack space={1} mb={2} p={1} borderRadius="lg" bg={bg}>
        {(
          [
            ["active", `Active (${counts.active})`],
            ["pending", `Pending (${counts.pending})`],
            ["all", `All (${counts.all})`],
          ] as const
        ).map(([key, label]) => {
          const selected = filter === key;
          return (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              hitSlop={{ top: 4, bottom: 4 }}
              style={{
                flex: 1,
                paddingVertical: 7,
                paddingHorizontal: 6,
                borderRadius: 10,
                backgroundColor: selected ? surface : "transparent",
                alignItems: "center",
              }}
            >
              <Text
                fontSize="xs"
                fontWeight="semibold"
                color={selected ? primary : muted}
                numberOfLines={1}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </HStack>

      {status === "loading" && alerts.length === 0 ? (
        <Text fontSize="sm" color={muted}>
          Loading alerts…
        </Text>
      ) : null}

      {status === "failed" && error ? (
        <VStack space={2}>
          <Text fontSize="sm" color="red.500">
            {error}
          </Text>
          <BaseButton
            title="Retry"
            variety="tertiary"
            size="sm"
            btnWidth="auto"
            onPress={() => void loadAlerts()}
          />
        </VStack>
      ) : null}

      {status === "succeeded" && filteredAlerts.length === 0 ? (
        <Text fontSize="sm" color={muted}>
          {filter === "pending"
            ? "No when-available requests."
            : filter === "all"
              ? "No alerts yet."
              : "No active requests."}
        </Text>
      ) : null}

      <VStack space={1.5}>
        {filteredAlerts.map((alert) => {
          const severity = severityFromPriority(alert.priority);
          const active = isActiveAlert(alert);
          const zone = alert.zoneName ?? "No zone";
          const meta = alertMeta(alert, myUserId);
          const showClaim =
            active &&
            alert.status === "OPEN" &&
            shouldShowClaimButton(alert.coverageMemberCount);
          const busy = busyAlertId === alert.id;
          return (
            <VStack
              key={alert.id}
              space={1.5}
              borderWidth={1}
              borderColor={border}
              borderRadius="lg"
              px={2.5}
              py={2.5}
              style={{
                backgroundColor: active
                  ? severitySoftBg(severity, colorMode)
                  : surface,
                borderLeftWidth: 3,
                borderLeftColor: severityAccent(severity),
                opacity: active ? 1 : 0.72,
              }}
            >
              <HStack
                justifyContent="space-between"
                alignItems="flex-start"
                space={2}
              >
                <Text
                  flex={1}
                  fontSize="sm"
                  fontWeight="semibold"
                  color={text}
                  numberOfLines={1}
                  style={{ minWidth: 0 }}
                >
                  {alert.roomName}
                </Text>
                <BasePill
                  label={active ? priorityLabel(alert.priority) : "Resolved"}
                  variant={active ? severityPillVariant(severity) : "success"}
                />
              </HStack>
              <Text
                fontSize="sm"
                color={text}
                numberOfLines={3}
                style={{ lineHeight: 20 }}
              >
                {alert.message?.trim() || "No message provided"}
              </Text>
              <HStack space={1.5} alignItems="center">
                <Text
                  flex={1}
                  fontSize="xs"
                  color={muted}
                  numberOfLines={1}
                  style={{ minWidth: 0 }}
                >
                  {zone}
                  {meta ? ` · ${meta}` : ""}
                </Text>
                {active ? (
                  <HStack space={1} alignItems="center" flexShrink={0}>
                    {showClaim ? (
                      <BaseButton
                        title={busy ? "…" : "Claim"}
                        variety="secondary"
                        size="sm"
                        btnWidth="auto"
                        isDisabled={busyAlertId !== null}
                        onPress={() => void handleClaim(alert.id)}
                      />
                    ) : null}
                    <IconMoreButton
                      disabled={busyAlertId !== null}
                      accessibilityLabel={`Actions for ${alert.roomName}`}
                      onPress={() =>
                        setActionTarget({
                          id: alert.id,
                          roomName: alert.roomName,
                          showClaim,
                          backupAgain: Boolean(alert.backupRequestedAt),
                        })
                      }
                    />
                  </HStack>
                ) : (
                  <InlineAction
                    title="Open"
                    variant="outline"
                    icon="chevron-forward"
                    onPress={() =>
                      navigation.navigate("roomDetail", {
                        workspaceId,
                        eventId,
                        roomId: alert.roomId,
                      })
                    }
                  />
                )}
              </HStack>
            </VStack>
          );
        })}
      </VStack>
    </BaseCard>
    <AlertActionsSheet
      target={actionTarget}
      busy={busyAlertId !== null}
      onClose={() => setActionTarget(null)}
      onClaim={(id) => void handleClaim(id)}
      onBackup={(id) => void handleBackup(id)}
      onResolve={(id) => void handleResolve(id)}
      onOpenRoom={openRoomForAlert}
    />
    </>
  );
}

function sortClientAlerts(
  rows: EventAlertListItem[],
): EventAlertListItem[] {
  return [...rows].sort((a, b) => {
    const aActive = isActiveAlert(a);
    const bActive = isActiveAlert(b);
    if (aActive !== bActive) return aActive ? -1 : 1;
    if (aActive && bActive) {
      const rank = (p: EventAlertListItem["priority"]) =>
        p === "HIGH" ? 0 : 1;
      const byPriority = rank(a.priority) - rank(b.priority);
      if (byPriority !== 0) return byPriority;
      return (
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    }
    const aResolved = a.resolvedAt ? new Date(a.resolvedAt).getTime() : 0;
    const bResolved = b.resolvedAt ? new Date(b.resolvedAt).getTime() : 0;
    return bResolved - aResolved;
  });
}
