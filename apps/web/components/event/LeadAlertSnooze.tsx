"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { HStack, Text, VStack } from "@chakra-ui/react";
import { getIdToken } from "@av/auth-client";

import {
  fetchLeadAlertPushPrefs,
  updateLeadAlertPushPrefs,
  type LeadAlertPushPrefs,
} from "@av/store";

import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseModal } from "@/components/reusable/BaseModal";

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

/**
 * Lead-only snooze for guest-alert pushes (web).
 * Returns header control, optional status line, and options modal.
 */
export function useLeadAlertSnooze(eventId: string, enabled = true) {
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
      const token = await getIdToken();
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
        const token = await getIdToken();
        if (!token) throw new Error("Not signed in");
        setPrefs(await updateLeadAlertPushPrefs(token, eventId, muteUntil));
        setSheetOpen(false);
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

  const options = useMemo(
    () => [
      {
        key: "1h",
        title: "Snooze 1 hour",
        hint: "Quiet lead-only pushes for the next hour",
        onClick: () => void applyMute(muteUntilForPreset("1h").toISOString()),
      },
      {
        key: "4h",
        title: "Snooze 4 hours",
        hint: "Through the next block of the event",
        onClick: () => void applyMute(muteUntilForPreset("4h").toISOString()),
      },
      {
        key: "day",
        title: "Snooze rest of day",
        hint: "Until local midnight",
        onClick: () => void applyMute(muteUntilForPreset("day").toISOString()),
      },
      ...(activeMute
        ? [
            {
              key: "clear",
              title: "Turn alerts back on",
              hint: `Muted until ${formatMuteUntil(activeMute)}`,
              onClick: () => void applyMute(null),
            },
          ]
        : []),
    ],
    [activeMute, applyMute],
  );

  if (!canMute) {
    return {
      headerRight: null as ReactNode,
      status: null as ReactNode,
      sheet: null as ReactNode,
    };
  }

  const headerRight = (
    <BaseButton
      variety="tertiary"
      title={activeMute ? "Muted" : "Snooze"}
      btnWidth="auto"
      disabled={busy}
      onClick={() => setSheetOpen(true)}
    />
  );

  const status = (
    <VStack align="stretch" gap={1}>
      {activeMute ? (
        <Text
          fontSize="sm"
          color="gray.500"
          cursor="pointer"
          onClick={() => setSheetOpen(true)}
        >
          Lead alerts muted until {formatMuteUntil(activeMute)}. Click to
          change.
        </Text>
      ) : null}
      {error ? (
        <Text fontSize="sm" color="red.500">
          {error}
        </Text>
      ) : null}
    </VStack>
  );

  const sheet = (
    <BaseModal
      isOpen={sheetOpen}
      onClose={() => setSheetOpen(false)}
      title="Snooze lead alerts"
    >
      <BaseModal.Body>
        <VStack align="stretch" gap={3}>
          <Text fontSize="sm" color="gray.500">
            Pauses guest-help buzzes you only get as lead. Coverage and Need
            backup still notify you.
          </Text>
          {options.map((opt) => (
            <VStack key={opt.key} align="stretch" gap={1}>
              <BaseButton
                variety="secondary"
                title={opt.title}
                disabled={busy}
                onClick={opt.onClick}
              />
              <Text fontSize="xs" color="gray.500">
                {opt.hint}
              </Text>
            </VStack>
          ))}
        </VStack>
      </BaseModal.Body>
      <BaseModal.Footer>
        <HStack justify="flex-end" w="100%">
          <BaseButton
            variety="tertiary"
            title="Cancel"
            btnWidth="auto"
            type="button"
            onClick={() => setSheetOpen(false)}
          />
        </HStack>
      </BaseModal.Footer>
    </BaseModal>
  );

  return { headerRight, status, sheet };
}
