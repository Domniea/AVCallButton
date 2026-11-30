import React, { useCallback, useEffect, useState } from "react";
import { Linking, Platform } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { fetchAuthSession } from "aws-amplify/auth";
import * as Notifications from "expo-notifications";

import {
  fetchLeadAlertPushPrefs,
  sendTestPush,
  updateLeadAlertPushPrefs,
  type LeadAlertPushPrefs,
} from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { HStack, Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { getLastSession } from "../../lib/lastSession";
import { registerForPushNotifications } from "../../push/registerForPushNotifications";

function endOfLocalDay(from = new Date()): Date {
  const d = new Date(from);
  d.setHours(23, 59, 59, 999);
  return d;
}

/**
 * Device registration + lead-only mute.
 * Global alert/chat mute is intentionally omitted — crew must stay reachable.
 */
export default function SettingsNotifications() {
  const { text, muted } = useThemeColors();

  const [permission, setPermission] = useState<string>("undetermined");
  const [enableStatus, setEnableStatus] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [isEnabling, setIsEnabling] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [eventId, setEventId] = useState<string | null>(null);
  const [leadPrefs, setLeadPrefs] = useState<LeadAlertPushPrefs | null>(null);
  const [leadBusy, setLeadBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const { status } = await Notifications.getPermissionsAsync();
      setPermission(status);
    })();
  }, []);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const session = await getLastSession();
        setEventId(session?.eventId ?? null);
        if (!session?.eventId) {
          setLeadPrefs(null);
          return;
        }
        try {
          const auth = await fetchAuthSession();
          const token = auth.tokens?.idToken?.toString();
          if (!token) return;
          setLeadPrefs(await fetchLeadAlertPushPrefs(token, session.eventId));
        } catch {
          setLeadPrefs(null);
        }
      })();
    }, []),
  );

  const onEnableNotifications = useCallback(async () => {
    setIsEnabling(true);
    setEnableStatus(null);
    try {
      const sessionAuth = await fetchAuthSession();
      const authToken = sessionAuth.tokens?.idToken?.toString();
      if (!authToken) {
        setEnableStatus("Not signed in.");
        return;
      }

      const result = await registerForPushNotifications(authToken);
      setPermission(result.permission);

      if (result.registered) {
        setEnableStatus(
          "Notifications enabled for this device. Try Send test ping next.",
        );
      } else if (result.permission === "denied") {
        setEnableStatus(
          result.reason ??
            "Blocked in system settings. Open Settings and allow notifications for AV Call Button.",
        );
      } else {
        setEnableStatus(result.reason ?? "Permission was not granted.");
      }
    } catch (error) {
      console.error("Failed to enable notifications:", error);
      setEnableStatus("Could not enable notifications. Try again.");
    } finally {
      setIsEnabling(false);
    }
  }, []);

  const onSendTestPing = useCallback(async () => {
    setIsTesting(true);
    setTestStatus(null);
    try {
      const sessionAuth = await fetchAuthSession();
      const authToken = sessionAuth.tokens?.idToken?.toString();
      if (!authToken) {
        setTestStatus("Not signed in.");
        return;
      }

      const registration = await registerForPushNotifications(authToken);
      setPermission(registration.permission);

      if (!registration.registered) {
        setTestStatus(
          registration.reason ??
            "Enable notifications on this device first, then try again.",
        );
        return;
      }

      const result = await sendTestPush(authToken);
      if (result.sent > 0) {
        const osHint =
          Platform.OS === "ios"
            ? "If you don’t see a banner, check iOS Settings → Notifications → AV Call Button (and Focus / Do Not Disturb)."
            : "If you don’t see a banner, check Android notification settings for this app (and Do Not Disturb).";
        setTestStatus(
          `Sent ${result.sent} push${result.sent === 1 ? "" : "es"}. ${osHint}`,
        );
      } else {
        setTestStatus(
          "No active push subscriptions. Tap Enable notifications first.",
        );
      }
    } catch (error: unknown) {
      console.error("Test push failed:", error);
      const message =
        error &&
        typeof error === "object" &&
        "response" in error &&
        error.response &&
        typeof error.response === "object" &&
        "data" in error.response &&
        error.response.data &&
        typeof error.response.data === "object" &&
        "error" in error.response.data &&
        typeof error.response.data.error === "string"
          ? error.response.data.error
          : "Test ping failed. Enable notifications, then try again.";
      setTestStatus(message);
    } finally {
      setIsTesting(false);
    }
  }, []);

  const onLeadMute = useCallback(
    async (muteUntil: string | null) => {
      if (!eventId) return;
      setLeadBusy(true);
      try {
        const auth = await fetchAuthSession();
        const token = auth.tokens?.idToken?.toString();
        if (!token) return;
        setLeadPrefs(
          await updateLeadAlertPushPrefs(token, eventId, { muteUntil }),
        );
      } catch (err) {
        console.error("Lead mute failed:", err);
      } finally {
        setLeadBusy(false);
      }
    },
    [eventId],
  );

  return (
    <ScreenLayout title="Notifications" showBack showMenu={false} maxW="640">
      <BaseCard title="This device" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
          <Text fontSize="sm" color={muted}>
            Crew always receives alert and chat pushes — that’s the point of the
            app. Leads can snooze lead-only alert noise below.
          </Text>
          <Text fontSize="sm" color={muted}>
            Device permission:{" "}
            <Text fontWeight="medium" color={text}>
              {permission}
            </Text>
          </Text>
          <VStack space={4} alignItems="stretch" w="100%">
            <BaseButton
              title={isEnabling ? "Enabling…" : "Enable notifications"}
              variety="secondary"
              btnWidth="100%"
              isDisabled={isEnabling}
              onPress={() => void onEnableNotifications()}
            />
            <BaseButton
              title={isTesting ? "Sending…" : "Send test ping"}
              variety="primary"
              btnWidth="100%"
              isDisabled={isTesting}
              onPress={() => void onSendTestPing()}
            />
          </VStack>
          <BaseButton
            title="Open system settings"
            variety="tertiary"
            btnWidth="auto"
            onPress={() => void Linking.openSettings()}
          />
          {enableStatus ? (
            <Text fontSize="sm" color={text}>
              {enableStatus}
            </Text>
          ) : null}
          {testStatus ? (
            <Text fontSize="sm" color={text}>
              {testStatus}
            </Text>
          ) : null}
        </VStack>
      </BaseCard>

      {leadPrefs?.canMuteLeadAlerts ? (
        <BaseCard title="Lead alert mute" titleAlign="start" variant="outline">
          <VStack space={3} alignItems="stretch">
            <Text fontSize="sm" color={muted}>
              Silence pushes you only get because you’re an event lead. If
              you’re also on room/zone coverage, those alerts still notify you.
            </Text>
            <Text fontSize="sm" color={text}>
              {leadPrefs.muteUntil
                ? `Muted until ${new Date(leadPrefs.muteUntil).toLocaleString()}`
                : "Not muted"}
            </Text>
            <HStack space={2} flexWrap="wrap">
              <BaseButton
                title="1 hour"
                variety="tertiary"
                btnWidth="auto"
                size="sm"
                isDisabled={leadBusy}
                onPress={() =>
                  void onLeadMute(
                    new Date(Date.now() + 60 * 60 * 1000).toISOString(),
                  )
                }
              />
              <BaseButton
                title="Rest of day"
                variety="tertiary"
                btnWidth="auto"
                size="sm"
                isDisabled={leadBusy}
                onPress={() => void onLeadMute(endOfLocalDay().toISOString())}
              />
              <BaseButton
                title="Clear"
                variety="secondary"
                btnWidth="auto"
                size="sm"
                isDisabled={leadBusy || !leadPrefs.muteUntil}
                onPress={() => void onLeadMute(null)}
              />
            </HStack>
          </VStack>
        </BaseCard>
      ) : null}
    </ScreenLayout>
  );
}
