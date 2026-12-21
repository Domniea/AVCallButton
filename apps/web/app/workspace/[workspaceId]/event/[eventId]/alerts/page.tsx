"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import {
  Badge,
  Box,
  Flex,
  HStack,
  Text,
  VStack,
} from "@chakra-ui/react";
import { getIdToken } from "@av/auth-client";

import type { RootState } from "@av/store";
import {
  claimEventAlert,
  fetchEventAlerts,
  fetchRoomCoverage,
  personLabel,
  requestEventAlertBackup,
  resolveEventAlert,
  type EventAlertListCounts,
  type EventAlertListItem,
  type RoomCoverage,
} from "@av/store";

import { useLeadAlertSnooze } from "@/components/event/LeadAlertSnooze";
import { AdminListRow } from "@/components/reusable/AdminListRow";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { SectionLabel } from "@/components/reusable/PageShell";

type ListFilter = "active" | "pending" | "all";

const EMPTY_COUNTS: EventAlertListCounts = {
  active: 0,
  pending: 0,
  urgent: 0,
  resolved: 0,
  all: 0,
};

function isActiveAlert(alert: EventAlertListItem): boolean {
  return alert.status === "OPEN" || alert.status === "ACKNOWLEDGED";
}

function shouldShowClaimButton(
  coverageMemberCount: number | null | undefined,
): boolean {
  return (coverageMemberCount ?? 0) >= 2;
}

function claimStatusLabel(opts: {
  status: string;
  acknowledgedBy: string | null | undefined;
  myUserId: string | null | undefined;
  backupRequestedAt?: string | null;
}): string | null {
  const parts: string[] = [];
  if (opts.backupRequestedAt) parts.push("Backup requested");
  if (opts.status === "ACKNOWLEDGED") {
    if (opts.myUserId && opts.acknowledgedBy === opts.myUserId) {
      parts.push("Claimed by you");
    } else if (opts.acknowledgedBy) {
      parts.push("Claimed");
    }
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

function formatAlertAge(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function priorityBadge(priority: string, active: boolean) {
  if (!active) {
    return (
      <Badge size="sm" colorPalette="green">
        Resolved
      </Badge>
    );
  }
  if (priority === "HIGH") {
    return (
      <Badge size="sm" colorPalette="red">
        High
      </Badge>
    );
  }
  return (
    <Badge size="sm" colorPalette="orange">
      Medium
    </Badge>
  );
}

function alertAccent(priority: string, active: boolean): string {
  if (!active) return "gray.300";
  return priority === "HIGH" ? "red.400" : "orange.400";
}

function alertSoftBg(priority: string, active: boolean): string {
  if (!active) return "surface";
  return priority === "HIGH"
    ? "color-mix(in srgb, var(--chakra-colors-red-500) 8%, transparent)"
    : "color-mix(in srgb, var(--chakra-colors-orange-500) 8%, transparent)";
}

export default function AlertsPage() {
  const params = useParams();
  const router = useRouter();
  const workspaceId = params.workspaceId as string;
  const eventId = params.eventId as string;

  const myUserId = useSelector((state: RootState) => state.auth.user?.id);
  const authStatus = useSelector((state: RootState) => state.auth.status);
  const roster = useSelector((state: RootState) => state.roster.assignments);
  const rosterEventId = useSelector((state: RootState) => state.roster.eventId);

  const snooze = useLeadAlertSnooze(
    eventId,
    authStatus === "authenticated" && Boolean(eventId),
  );

  const [alerts, setAlerts] = useState<EventAlertListItem[]>([]);
  const [counts, setCounts] = useState<EventAlertListCounts>(EMPTY_COUNTS);
  const [filter, setFilter] = useState<ListFilter>("active");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [coverageRows, setCoverageRows] = useState<RoomCoverage[]>([]);
  const [coverageLoading, setCoverageLoading] = useState(false);

  const base = `/workspace/${workspaceId}/event/${eventId}`;

  const load = useCallback(
    async (opts?: { quiet?: boolean }) => {
      if (!opts?.quiet) setLoading(true);
      setError(null);
      try {
        const token = await getIdToken();
        if (!token) return;
        const data = await fetchEventAlerts(token, eventId);
        setAlerts(data.alerts);
        setCounts(data.counts);
        setSelectedId((prev) => {
          if (prev && data.alerts.some((a) => a.id === prev)) return prev;
          const firstActive = data.alerts.find(isActiveAlert);
          return firstActive?.id ?? data.alerts[0]?.id ?? null;
        });
      } catch (err) {
        console.error(err);
        setError("Could not load alerts.");
      } finally {
        if (!opts?.quiet) setLoading(false);
      }
    },
    [eventId],
  );

  useEffect(() => {
    if (authStatus === "authenticated") void load();
  }, [authStatus, load]);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    const timer = setInterval(() => {
      void load({ quiet: true });
    }, 12_000);
    return () => clearInterval(timer);
  }, [authStatus, load]);

  const filteredAlerts = useMemo(() => {
    if (filter === "active") return alerts.filter(isActiveAlert);
    if (filter === "pending") {
      return alerts.filter(
        (alert) => isActiveAlert(alert) && alert.priority === "MEDIUM",
      );
    }
    return alerts;
  }, [alerts, filter]);

  const selected = useMemo(
    () => alerts.find((a) => a.id === selectedId) ?? null,
    [alerts, selectedId],
  );

  useEffect(() => {
    if (!selected || !isActiveAlert(selected)) {
      setCoverageRows([]);
      return;
    }
    let cancelled = false;
    setCoverageLoading(true);
    void (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const { coverage } = await fetchRoomCoverage(
          token,
          eventId,
          selected.roomId,
        );
        if (!cancelled) setCoverageRows(coverage);
      } catch (err) {
        console.error(err);
        if (!cancelled) setCoverageRows([]);
      } finally {
        if (!cancelled) setCoverageLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selected, eventId]);

  const patchAlert = useCallback((next: EventAlertListItem) => {
    setAlerts((rows) => rows.map((row) => (row.id === next.id ? next : row)));
  }, []);

  const handleClaim = useCallback(async () => {
    if (!selected || !isActiveAlert(selected)) return;
    setBusyAlertId(selected.id);
    setActionError(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Not signed in");
      const result = await claimEventAlert(token, eventId, selected.id);
      patchAlert({
        ...selected,
        ...result.alert,
        roomName: selected.roomName,
        zoneId: selected.zoneId,
        zoneName: selected.zoneName,
        coverageMemberCount: selected.coverageMemberCount,
      });
      void load({ quiet: true });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not claim alert",
      );
    } finally {
      setBusyAlertId(null);
    }
  }, [selected, eventId, patchAlert, load]);

  const handleBackup = useCallback(async () => {
    if (!selected || !isActiveAlert(selected)) return;
    setBusyAlertId(selected.id);
    setActionError(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Not signed in");
      const result = await requestEventAlertBackup(token, eventId, selected.id);
      patchAlert({
        ...selected,
        ...result.alert,
        roomName: selected.roomName,
        zoneId: selected.zoneId,
        zoneName: selected.zoneName,
        coverageMemberCount: selected.coverageMemberCount,
      });
      void load({ quiet: true });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not request backup",
      );
    } finally {
      setBusyAlertId(null);
    }
  }, [selected, eventId, patchAlert, load]);

  const handleResolve = useCallback(async () => {
    if (!selected || !isActiveAlert(selected)) return;
    const alertId = selected.id;
    const previous = alerts;
    const previousCounts = counts;
    setBusyAlertId(alertId);
    setActionError(null);

    const remainingActive = alerts.filter(
      (row) => row.id !== alertId && isActiveAlert(row),
    );
    const optimistic: EventAlertListItem = {
      ...selected,
      status: "RESOLVED",
      resolvedAt: new Date().toISOString(),
    };
    setAlerts([
      ...remainingActive,
      optimistic,
      ...alerts.filter((row) => row.id !== alertId && row.status === "RESOLVED"),
    ]);
    setCounts({
      active: remainingActive.length,
      pending: remainingActive.filter((row) => row.priority === "MEDIUM")
        .length,
      urgent: remainingActive.filter((row) => row.priority === "HIGH").length,
      resolved: previousCounts.resolved + 1,
      all: remainingActive.length + previousCounts.resolved + 1,
    });
    setSelectedId(remainingActive[0]?.id ?? alertId);

    try {
      const token = await getIdToken();
      if (!token) throw new Error("Not signed in");
      await resolveEventAlert(token, eventId, alertId);
      void load({ quiet: true });
    } catch (err) {
      setAlerts(previous);
      setCounts(previousCounts);
      setSelectedId(alertId);
      setActionError(
        err instanceof Error ? err.message : "Could not resolve alert",
      );
    } finally {
      setBusyAlertId(null);
    }
  }, [selected, alerts, counts, eventId, load]);

  const selectedActive = selected ? isActiveAlert(selected) : false;
  const showClaim =
    selectedActive &&
    selected?.status === "OPEN" &&
    shouldShowClaimButton(selected.coverageMemberCount);
  const busy = selected ? busyAlertId === selected.id : false;
  const claimLabel = selected
    ? claimStatusLabel({
        status: selected.status,
        acknowledgedBy: selected.acknowledgedBy,
        myUserId,
        backupRequestedAt: selected.backupRequestedAt,
      })
    : null;

  const rosterLabels = useMemo(() => {
    const map = new Map<string, string>();
    if (rosterEventId !== eventId) return map;
    for (const a of roster) {
      map.set(
        a.membershipId,
        personLabel({ displayName: a.displayName, email: a.email }),
      );
    }
    return map;
  }, [roster, rosterEventId, eventId]);

  return (
    <>
    <Flex direction="column" flex={1} minH={0} h="100%" bg="bg">
      <HStack
        justify="space-between"
        align="center"
        gap={3}
        px={{ base: 4, md: 6 }}
        py={4}
        borderBottomWidth={1}
        borderBottomColor="cardBorder"
        bg="surface"
        flexShrink={0}
        flexWrap="wrap"
      >
        <VStack align="start" gap={0.5} minW={0}>
          <Text
            fontSize="xl"
            fontWeight="700"
            letterSpacing="-0.02em"
            color="text"
          >
            Alerts
          </Text>
          <Text fontSize="sm" color="gray.500">
            {counts.urgent} urgent · {counts.pending} pending · {counts.active}{" "}
            active
          </Text>
          {snooze.status}
        </VStack>
        <HStack gap={2} flexShrink={0}>
          {snooze.headerRight}
          <BaseButton
            variety="tertiary"
            title="Refresh"
            btnWidth="auto"
            onClick={() => void load()}
          />
        </HStack>
      </HStack>

      <Flex flex={1} minH={0} direction={{ base: "column", lg: "row" }}>
        <Box
          w={{ base: "100%", lg: "400px" }}
          flexShrink={0}
          borderRightWidth={{ base: 0, lg: 1 }}
          borderBottomWidth={{ base: 1, lg: 0 }}
          borderColor="cardBorder"
          bg="surface"
          display="flex"
          flexDirection="column"
          minH={{ base: "280px", lg: 0 }}
          maxH={{ base: "45vh", lg: "none" }}
        >
          <HStack gap={1} p={2} bg="bg" m={3} mb={0} borderRadius="lg">
            {(
              [
                ["active", `Active (${counts.active})`],
                ["pending", `Pending (${counts.pending})`],
                ["all", `All (${counts.all})`],
              ] as const
            ).map(([key, label]) => {
              const selectedFilter = filter === key;
              return (
                <Box
                  key={key}
                  as="button"
                  flex={1}
                  py={1.5}
                  px={1}
                  borderRadius="md"
                  bg={selectedFilter ? "surface" : "transparent"}
                  cursor="pointer"
                  onClick={() => setFilter(key)}
                >
                  <Text
                    fontSize="xs"
                    fontWeight="600"
                    color={selectedFilter ? "buttonPrimaryBg" : "gray.500"}
                    textAlign="center"
                    truncate
                  >
                    {label}
                  </Text>
                </Box>
              );
            })}
          </HStack>

          <Box flex={1} overflowY="auto" px={3} py={3}>
            {loading && alerts.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                Loading alerts…
              </Text>
            ) : null}

            {error ? (
              <VStack align="start" gap={2}>
                <Text fontSize="sm" color="red.500">
                  {error}
                </Text>
                <BaseButton
                  variety="tertiary"
                  title="Retry"
                  btnWidth="auto"
                  onClick={() => void load()}
                />
              </VStack>
            ) : null}

            {!loading && !error && filteredAlerts.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                {filter === "pending"
                  ? "No when-available requests."
                  : filter === "all"
                    ? "No alerts yet."
                    : "No active requests. Rooms are clear."}
              </Text>
            ) : null}

            <VStack align="stretch" gap={2}>
              {filteredAlerts.map((alert) => {
                const active = isActiveAlert(alert);
                const isSelected = alert.id === selectedId;
                const meta = [
                  alert.message?.trim() || "Help requested",
                  alert.zoneName,
                  formatAlertAge(
                    active ? alert.createdAt : alert.resolvedAt,
                  ),
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <Box
                    key={alert.id}
                    as="button"
                    textAlign="left"
                    w="100%"
                    cursor="pointer"
                    borderWidth={1}
                    borderColor={isSelected ? "blue.400" : "cardBorder"}
                    borderLeftWidth="3px"
                    borderLeftColor={alertAccent(alert.priority, active)}
                    borderRadius="md"
                    bg={
                      isSelected
                        ? "color-mix(in srgb, var(--chakra-colors-buttonPrimaryBg) 6%, transparent)"
                        : alertSoftBg(alert.priority, active)
                    }
                    px={3}
                    py={2.5}
                    opacity={active ? 1 : 0.75}
                    onClick={() => setSelectedId(alert.id)}
                  >
                    <HStack justify="space-between" align="start" gap={2}>
                      <Text
                        fontSize="sm"
                        fontWeight="700"
                        color="text"
                        truncate
                        flex={1}
                      >
                        {alert.roomName}
                      </Text>
                      {priorityBadge(alert.priority, active)}
                    </HStack>
                    <Text fontSize="xs" color="gray.500" mt={1} lineClamp={2}>
                      {meta}
                    </Text>
                  </Box>
                );
              })}
            </VStack>
          </Box>
        </Box>

        <Box flex={1} minW={0} minH={0} overflowY="auto" px={{ base: 4, md: 6 }} py={5}>
          {!selected ? (
            <VStack
              align="center"
              justify="center"
              gap={2}
              h="100%"
              minH="240px"
              textAlign="center"
            >
              <Text fontSize="md" fontWeight="600" color="text">
                Select an alert
              </Text>
              <Text fontSize="sm" color="gray.500" maxW="320px">
                Claim, request backup, or resolve here. Open the room for
                documents and full coverage tools.
              </Text>
            </VStack>
          ) : (
            <VStack align="stretch" gap={4} maxW="720px">
              <Box
                borderWidth={1}
                borderColor="cardBorder"
                borderRadius="lg"
                borderLeftWidth="4px"
                borderLeftColor={alertAccent(selected.priority, selectedActive)}
                bg={alertSoftBg(selected.priority, selectedActive)}
                px={4}
                py={4}
              >
                <HStack justify="space-between" align="start" gap={3} mb={2}>
                  <Box minW={0}>
                    <Text fontSize="lg" fontWeight="700" color="text">
                      {selected.roomName}
                    </Text>
                    <Text fontSize="sm" color="gray.500" mt={0.5}>
                      {[selected.zoneName, formatAlertAge(selected.createdAt)]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </Box>
                  {priorityBadge(selected.priority, selectedActive)}
                </HStack>
                <Text fontSize="md" color="text" whiteSpace="pre-wrap">
                  {selected.message?.trim() || "Help requested"}
                </Text>
                {claimLabel ? (
                  <Text fontSize="sm" color="gray.600" mt={2} fontWeight="600">
                    {claimLabel}
                  </Text>
                ) : null}
              </Box>

              {actionError ? (
                <Text fontSize="sm" color="red.500">
                  {actionError}
                </Text>
              ) : null}

              {selectedActive ? (
                <HStack gap={2} flexWrap="wrap">
                  {showClaim ? (
                    <BaseButton
                      title={busy ? "Working…" : "Claim"}
                      variety="secondary"
                      btnWidth="auto"
                      disabled={busy}
                      onClick={() => void handleClaim()}
                    />
                  ) : null}
                  <BaseButton
                    title={busy ? "Working…" : "Need backup"}
                    variety="secondary"
                    btnWidth="auto"
                    disabled={busy}
                    onClick={() => void handleBackup()}
                  />
                  <BaseButton
                    title={busy ? "Working…" : "Resolve"}
                    variety="primary"
                    btnWidth="auto"
                    disabled={busy}
                    onClick={() => void handleResolve()}
                  />
                </HStack>
              ) : (
                <Text fontSize="sm" color="gray.500">
                  This alert is resolved.
                </Text>
              )}

              <BaseCard title="Room coverage" titleAlign="start" variant="outline">
                <VStack align="stretch" gap={2}>
                  {coverageLoading ? (
                    <Text fontSize="sm" color="gray.500">
                      Loading coverage…
                    </Text>
                  ) : coverageRows.length === 0 ? (
                    <Text fontSize="sm" color="gray.500">
                      No room coverage assigned.
                    </Text>
                  ) : (
                    coverageRows.map((row) => {
                      const label =
                        personLabel({
                          displayName: row.membership.displayName,
                          email: row.membership.email,
                          fallback: "",
                        }) ||
                        rosterLabels.get(row.membershipId) ||
                        "Staff";
                      return (
                        <AdminListRow
                          key={row.id}
                          title={`${label} · rank ${row.eventRank}`}
                          compact
                        />
                      );
                    })
                  )}
                </VStack>
              </BaseCard>

              <HStack gap={2} flexWrap="wrap">
                <BaseButton
                  variety="secondary"
                  title="Open room"
                  btnWidth="auto"
                  onClick={() =>
                    router.push(`${base}/room/${selected.roomId}`)
                  }
                />
                {selected.zoneId ? (
                  <BaseButton
                    variety="tertiary"
                    title="Open zone"
                    btnWidth="auto"
                    onClick={() =>
                      router.push(`${base}/zones/${selected.zoneId}`)
                    }
                  />
                ) : null}
              </HStack>

              <Box>
                <SectionLabel>Details</SectionLabel>
                <VStack align="stretch" gap={1.5} mt={1}>
                  <Text fontSize="sm" color="gray.500">
                    Status: {selected.status}
                  </Text>
                  <Text fontSize="sm" color="gray.500">
                    Created: {new Date(selected.createdAt).toLocaleString()}
                  </Text>
                  {selected.requesterType ? (
                    <Text fontSize="sm" color="gray.500">
                      Requester: {selected.requesterType.toLowerCase()}
                    </Text>
                  ) : null}
                </VStack>
              </Box>
            </VStack>
          )}
        </Box>
      </Flex>
    </Flex>
    {snooze.sheet}
    </>
  );
}
