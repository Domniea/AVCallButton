import React from "react";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { HStack, Text, useColorMode } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";

export default function SettingsAppearance() {
  const { colorMode, setColorMode } = useColorMode();
  const { muted } = useThemeColors();

  return (
    <ScreenLayout title="Appearance" showBack showMenu={false} maxW="640">
      <BaseCard title="Theme" titleAlign="start" variant="outline">
        <Text fontSize="sm" color={muted} mb={4}>
          Choose light or dark mode for this app.
        </Text>
        <HStack space={2} flexWrap="wrap">
          <BaseButton
            title="Light"
            variety={colorMode === "light" ? "primary" : "secondary"}
            btnWidth="auto"
            onPress={() => setColorMode("light")}
          />
          <BaseButton
            title="Dark"
            variety={colorMode === "dark" ? "primary" : "secondary"}
            btnWidth="auto"
            onPress={() => setColorMode("dark")}
          />
        </HStack>
      </BaseCard>
    </ScreenLayout>
  );
}
