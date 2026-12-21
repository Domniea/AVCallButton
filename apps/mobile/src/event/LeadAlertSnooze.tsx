import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import { fetchAuthSession } from "aws-amplify/auth";
import { Ionicons } from "@expo/vector-icons";

import {
  fetchLeadAlertPushPrefs,
  updateLeadAlertPushPrefs,
  type LeadAlertPushPrefs,
} from "@av/store";

import { BaseBottomSheet } from "../../components/BaseBottomSheet";
import { Text } from "../../components/ui/layout";
import { useThemeColors } from "../../hooks/useThemeColors";

type MutePreset = "1h" | "4h" | "day";
type SnoozeIcon = React.ComponentProps<typeof Ionicons>["name"];

type SnoozeSheetItem = {
  key: string;
  label: string;
  subtitle: string;
  icon: SnoozeIcon;
  isDisabled: boolean;
  onPress: () => void;
};

function endOfLocalDay(from = new Date()): Date {
  const d = new Date(from);
  d.setHours(23, 59, 59, 999);
  return d;
}

function muteUntilForPreset(preset: MutePreset): Date {
  const now = Date.now();
  if (preset === "1h") return new Date(now + 60 * 60 * 1000);
  if (preset === "4h") return new Date(now + 4 * 60 * 60 * 1000);
  return endOfLocalDay();
}

function formatMuteUntil(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Lead-only snooze for guest-alert pushes.
 * Returns header control, optional muted status line, and the options sheet.
 */
export function useLeadAlertSnooze(eventId: string, enabled = true) {
  const { muted, text, primary, border, surface } = useThemeColors();
  const [prefs, setPrefs] = useState<LeadAlertPushPrefs | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled) {
      setPrefs(null);
      return;
    }
    setError(null);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) return;
      setPrefs(await fetchLeadAlertPushPrefs(token, eventId));
    } catch (err) {
      console.error("Failed to load lead alert mute prefs:", err);
      setError("Could not load snooze settings");
    }
  }, [enabled, eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyMute = useCallback(
    async (muteUntil: string | null) => {
      setBusy(true);
      setError(null);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) throw new Error("Not signed in");
        setPrefs(await updateLeadAlertPushPrefs(token, eventId, muteUntil));
      } catch (err) {
        console.error("Failed to update lead alert mute:", err);
        setError(
          err instanceof Error ? err.message : "Could not update snooze",
        );
      } finally {
        setBusy(false);
      }
    },
    [eventId],
  );

  const activeMute = prefs?.muteUntil ?? null;
  const canMute = Boolean(prefs?.canMuteLeadAlerts);

  const sheetItems = useMemo((): SnoozeSheetItem[] => {
    const items: SnoozeSheetItem[] = [
      {
        key: "1h",
        label: "Snooze 1 hour",
        subtitle: "Quiet lead-only pushes for the next hour",
        icon: "time-outline",
        isDisabled: busy,
        onPress: () => void applyMute(muteUntilForPreset("1h").toISOString()),
      },
      {
        key: "4h",
        label: "Snooze 4 hours",
        subtitle: "Through the next block of the event",
        icon: "timer-outline",
        isDisabled: busy,
        onPress: () => void applyMute(muteUntilForPreset("4h").toISOString()),
      },
      {
        key: "day",
        label: "Snooze rest of day",
        subtitle: "Until local midnight",
        icon: "moon-outline",
        isDisabled: busy,
        onPress: () => void applyMute(muteUntilForPreset("day").toISOString()),
      },
    ];
    if (activeMute) {
      items.push({
        key: "clear",
        label: "Turn alerts back on",
        subtitle: `Muted until ${formatMuteUntil(activeMute)}`,
        icon: "notifications-outline",
        isDisabled: busy,
        onPress: () => void applyMute(null),
      });
    }
    return items;
  }, [activeMute, applyMute, busy]);

  if (!canMute) {
    return {
      headerRight: null as React.ReactNode,
      status: null as React.ReactNode,
      sheet: null as React.ReactNode,
    };
  }

  const headerRight = (
    <Pressable
      onPress={() => setSheetOpen(true)}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={
        activeMute ? "Manage alert snooze" : "Snooze lead alert pushes"
      }
      style={({ pressed }) => [
        styles.headerBtn,
        {
          borderColor: border,
          backgroundColor: surface,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Ionicons
        name={activeMute ? "notifications-off-outline" : "notifications-outline"}
        size={16}
        color={activeMute ? primary : text}
      />
      <Text
        fontSize="xs"
        fontWeight="semibold"
        color={activeMute ? primary : text}
      >
        {activeMute ? "Muted" : "Snooze"}
      </Text>
    </Pressable>
  );

  const status = (
    <>
      {activeMute ? (
        <Pressable onPress={() => setSheetOpen(true)} hitSlop={4}>
          <Text fontSize="sm" color={muted}>
            Lead alerts muted until {formatMuteUntil(activeMute)}. Tap to
            change.
          </Text>
        </Pressable>
      ) : null}
      {error ? (
        <Text fontSize="sm" color="red.500">
          {error}
        </Text>
      ) : null}
    </>
  );

  const sheet = (
    <BaseBottomSheet
      isOpen={sheetOpen}
      onClose={() => setSheetOpen(false)}
      title="Snooze lead alerts"
      subtitle="Pauses guest-help buzzes you only get as lead. Coverage and Need backup still notify you."
      variant="chooser"
      showCancel={false}
      items={sheetItems}
    />
  );

  return { headerRight, status, sheet };
}

const styles = StyleSheet.create({
  headerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
});
