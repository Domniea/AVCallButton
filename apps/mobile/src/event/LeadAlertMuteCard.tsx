import React, { useCallback, useEffect, useState } from "react";
import { fetchAuthSession } from "aws-amplify/auth";

import {
  fetchLeadAlertPushPrefs,
  updateLeadAlertPushPrefs,
  type LeadAlertPushPrefs,
} from "@av/store";

import { BaseButton } from "../../components/BaseButton";
import { BaseCard } from "../../components/BaseCard";
import { HStack, Text, VStack } from "../../components/ui/layout";
import { useThemeColors } from "../../hooks/useThemeColors";

type MutePreset = "1h" | "4h" | "day";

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

/** Lead-only: snooze guest-alert pushes (not coverage / Need backup / chat). */
export function LeadAlertMuteCard({
  eventId,
  enabled = true,
}: {
  eventId: string;
  enabled?: boolean;
}) {
  const { muted, text } = useThemeColors();
  const [prefs, setPrefs] = useState<LeadAlertPushPrefs | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
      const next = await fetchLeadAlertPushPrefs(token, eventId);
      setPrefs(next);
    } catch (err) {
      console.error("Failed to load lead alert mute prefs:", err);
      setError("Could not load alert push settings");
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
        const next = await updateLeadAlertPushPrefs(token, eventId, muteUntil);
        setPrefs(next);
      } catch (err) {
        console.error("Failed to update lead alert mute:", err);
        setError(
          err instanceof Error ? err.message : "Could not update mute",
        );
      } finally {
        setBusy(false);
      }
    },
    [eventId],
  );

  if (!prefs?.canMuteLeadAlerts) return null;

  const activeMute = prefs.muteUntil;

  return (
    <BaseCard title="Lead alert pushes" titleAlign="start" variant="outline">
      <VStack space={2}>
        <Text fontSize="sm" color={muted}>
          Snooze guest help buzzes you only get as lead. Room/zone coverage and
          Need backup still notify you. Board stays live.
        </Text>

        {activeMute ? (
          <Text fontSize="sm" color={text} fontWeight="semibold">
            Muted until {formatMuteUntil(activeMute)}
          </Text>
        ) : (
          <Text fontSize="sm" color={text}>
            Currently receiving lead alert pushes
          </Text>
        )}

        {error ? (
          <Text fontSize="sm" color="red.500">
            {error}
          </Text>
        ) : null}

        <HStack space={1.5} flexWrap="wrap" style={{ rowGap: 8 }}>
          <BaseButton
            title="1 hour"
            variety="tertiary"
            size="sm"
            btnWidth="auto"
            isDisabled={busy}
            onPress={() =>
              void applyMute(muteUntilForPreset("1h").toISOString())
            }
          />
          <BaseButton
            title="4 hours"
            variety="tertiary"
            size="sm"
            btnWidth="auto"
            isDisabled={busy}
            onPress={() =>
              void applyMute(muteUntilForPreset("4h").toISOString())
            }
          />
          <BaseButton
            title="Rest of day"
            variety="tertiary"
            size="sm"
            btnWidth="auto"
            isDisabled={busy}
            onPress={() =>
              void applyMute(muteUntilForPreset("day").toISOString())
            }
          />
          {activeMute ? (
            <BaseButton
              title="Turn alerts back on"
              variety="secondary"
              size="sm"
              btnWidth="auto"
              isDisabled={busy}
              onPress={() => void applyMute(null)}
            />
          ) : null}
        </HStack>
      </VStack>
    </BaseCard>
  );
}
