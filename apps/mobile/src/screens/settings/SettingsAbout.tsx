import React from "react";
import { Linking, Platform } from "react-native";
import Constants from "expo-constants";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";

const SUPPORT_EMAIL = "mailto:domniea@gmail.com";
const PRIVACY_URL = "https://avcallbutton.com/privacy";
const TERMS_URL = "https://avcallbutton.com/terms";

export default function SettingsAbout() {
  const { text, muted } = useThemeColors();

  const version =
    Constants.expoConfig?.version ??
    Constants.nativeAppVersion ??
    "1.0.0";
  const build =
    Constants.nativeBuildVersion ??
    Constants.expoConfig?.ios?.buildNumber ??
    Constants.expoConfig?.android?.versionCode?.toString() ??
    "—";
  const env =
    (Constants.expoConfig?.extra?.APP_ENV as string | undefined) ??
    process.env.EXPO_PUBLIC_APP_ENV ??
    "development";

  return (
    <ScreenLayout title="About" showBack showMenu={false} maxW="640">
      <BaseCard title="AV Call Button" titleAlign="start" variant="outline">
        <VStack space={2} alignItems="stretch">
          <Text fontSize="sm" color={text}>
            Version {version} ({build})
          </Text>
          <Text fontSize="sm" color={muted}>
            {Platform.OS} · {env}
          </Text>
        </VStack>
      </BaseCard>

      <BaseCard title="Legal & support" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
          <Text fontSize="sm" color={muted}>
            Privacy policy, terms, and support contact for App Store review and
            crew help.
          </Text>
          <BaseButton
            title="Privacy policy"
            variety="tertiary"
            btnWidth="auto"
            onPress={() => void Linking.openURL(PRIVACY_URL)}
          />
          <BaseButton
            title="Terms of use"
            variety="tertiary"
            btnWidth="auto"
            onPress={() => void Linking.openURL(TERMS_URL)}
          />
          <BaseButton
            title="Email support"
            variety="primary"
            btnWidth="auto"
            onPress={() => void Linking.openURL(SUPPORT_EMAIL)}
          />
        </VStack>
      </BaseCard>
    </ScreenLayout>
  );
}
