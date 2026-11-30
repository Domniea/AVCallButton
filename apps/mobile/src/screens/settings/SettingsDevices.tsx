import React, { useCallback, useState } from "react";
import { Alert } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { fetchAuthSession } from "aws-amplify/auth";

import {
  deleteDeviceToken,
  listDeviceTokens,
  type DeviceTokenRecord,
} from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ListRow } from "../../../components/ListRow";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";

function platformLabel(platform: DeviceTokenRecord["platform"]): string {
  if (platform === "IOS") return "iPhone / iPad";
  if (platform === "ANDROID") return "Android";
  return "Web browser";
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function SettingsDevices() {
  const { text, muted } = useThemeColors();
  const [devices, setDevices] = useState<DeviceTokenRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setStatus(null);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) {
        setStatus("Not signed in.");
        setDevices([]);
        return;
      }
      setDevices(await listDeviceTokens(token));
    } catch (err) {
      console.error("Failed to list devices:", err);
      setStatus("Could not load devices.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onRevoke = useCallback(
    (device: DeviceTokenRecord) => {
      Alert.alert(
        "Sign out this device?",
        `Stop push notifications on this ${platformLabel(device.platform).toLowerCase()}?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Revoke",
            style: "destructive",
            onPress: () => {
              setBusyId(device.id);
              void (async () => {
                try {
                  const session = await fetchAuthSession();
                  const token = session.tokens?.idToken?.toString();
                  if (!token) return;
                  await deleteDeviceToken(token, device.id);
                  setDevices((prev) => prev.filter((d) => d.id !== device.id));
                } catch (err) {
                  console.error("Failed to revoke device:", err);
                  Alert.alert("Could not revoke device", "Try again.");
                } finally {
                  setBusyId(null);
                }
              })();
            },
          },
        ],
      );
    },
    [],
  );

  return (
    <ScreenLayout title="Devices" showBack showMenu={false} maxW="640">
      <BaseCard title="Push registrations" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
          <Text fontSize="sm" color={muted}>
            Devices that can receive AV Call Button pushes. Revoke a lost phone
            so it stops getting alerts.
          </Text>
          {loading ? (
            <Text fontSize="sm" color={muted}>
              Loading…
            </Text>
          ) : null}
          {!loading && devices.length === 0 ? (
            <Text fontSize="sm" color={muted}>
              No devices registered yet. Enable notifications first.
            </Text>
          ) : null}
          {devices.map((device) => (
            <ListRow
              key={device.id}
              title={platformLabel(device.platform)}
              subtitle={`Last active ${formatWhen(device.updatedAt)}`}
              rightElement={
                <BaseButton
                  title={busyId === device.id ? "…" : "Revoke"}
                  variety="tertiary"
                  btnWidth="auto"
                  size="sm"
                  isDisabled={busyId === device.id}
                  onPress={() => onRevoke(device)}
                />
              }
            />
          ))}
          {status ? (
            <Text fontSize="sm" color={text}>
              {status}
            </Text>
          ) : null}
          <BaseButton
            title="Refresh"
            variety="tertiary"
            btnWidth="auto"
            onPress={() => void load()}
          />
        </VStack>
      </BaseCard>
    </ScreenLayout>
  );
}
