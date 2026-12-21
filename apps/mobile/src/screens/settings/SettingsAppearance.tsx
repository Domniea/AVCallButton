import React, { useCallback, useEffect, useState } from "react";
import { Switch } from "react-native";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ScreenLayout } from "../../../components/ScreenLayout";
import {
  HStack,
  Text,
  VStack,
  useColorMode,
} from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import {
  getReopenLastEvent,
  setReopenLastEvent,
} from "../../lib/appPreferences";

export default function SettingsAppearance() {
  const { preference, setPreference } = useColorMode();
  const { text, muted, primary } = useThemeColors();
  const [reopenLast, setReopenLast] = useState(true);

  useEffect(() => {
    void getReopenLastEvent().then(setReopenLast);
  }, []);

  const onToggleReopen = useCallback((value: boolean) => {
    setReopenLast(value);
    void setReopenLastEvent(value);
  }, []);

  return (
    <ScreenLayout title="Appearance" showBack showMenu={false} maxW="640">
      <BaseCard title="Theme" titleAlign="start" variant="outline">
        <Text fontSize="sm" color={muted} mb={4}>
          Match the device, or lock light or dark for this app.
        </Text>
        <HStack space={2} flexWrap="wrap">
          <BaseButton
            title="System"
            variety={preference === "system" ? "primary" : "secondary"}
            btnWidth="auto"
            onPress={() => setPreference("system")}
          />
          <BaseButton
            title="Light"
            variety={preference === "light" ? "primary" : "secondary"}
            btnWidth="auto"
            onPress={() => setPreference("light")}
          />
          <BaseButton
            title="Dark"
            variety={preference === "dark" ? "primary" : "secondary"}
            btnWidth="auto"
            onPress={() => setPreference("dark")}
          />
        </HStack>
      </BaseCard>

      <BaseCard title="Launch" titleAlign="start" variant="outline">
        <HStack alignItems="center" justifyContent="space-between">
          <VStack flex={1} space={0.5} pr={3}>
            <Text fontSize="md" fontWeight="semibold" color={text}>
              Reopen last event
            </Text>
            <Text fontSize="sm" color={muted}>
              Jump straight into your last workspace event after sign-in
            </Text>
          </VStack>
          <Switch
            value={reopenLast}
            onValueChange={onToggleReopen}
            trackColor={{ true: primary }}
          />
        </HStack>
      </BaseCard>
    </ScreenLayout>
  );
}
