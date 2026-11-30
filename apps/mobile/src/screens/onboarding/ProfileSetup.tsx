import React, { useCallback, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import * as ImagePicker from "expo-image-picker";

import type { AppDispatch, RootState } from "@av/store";
import { updateMeThunk } from "@av/store/src/auth";

import { BaseButton } from "../../../components/BaseButton";
import { BaseInput } from "../../../components/BaseInput";
import { UserAvatar } from "../../../components/UserAvatar";
import { Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";

/**
 * First-run profile gate: display name required.
 * Photo picker stores a local preview for now; upload/API comes next.
 * Until a photo is saved server-side, chat/settings use initials.
 */
export default function ProfileSetup() {
  const dispatch = useDispatch<AppDispatch>();
  const insets = useSafeAreaInsets();
  const { bg, text, muted } = useThemeColors();
  const user = useSelector((state: RootState) => state.auth.user);

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const previewName = useMemo(() => {
    const trimmed = displayName.trim();
    return trimmed || user?.email || "You";
  }, [displayName, user?.email]);

  const onPickPhoto = useCallback(async () => {
    setError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("Photo library permission is required to add a profile photo.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setPhotoUri(result.assets[0].uri);
    }
  }, []);

  const onContinue = useCallback(() => {
    const next = displayName.trim().replace(/\s+/g, " ");
    if (next.length < 1 || next.length > 80) {
      setError("Enter your name (1–80 characters).");
      return;
    }
    setSaving(true);
    setError(null);
    void dispatch(updateMeThunk({ displayName: next }))
      .unwrap()
      // RootNavigator switches to Main once displayName is on the user.
      .catch((err: unknown) => {
        setError(
          typeof err === "string" ? err : "Could not save your profile.",
        );
      })
      .finally(() => setSaving(false));
  }, [dispatch, displayName]);

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <VStack space={6} alignItems="center">
          <VStack space={2} alignItems="center" w="100%">
            <Text
              style={[styles.title, { color: text }]}
              accessibilityRole="header"
            >
              Set up your profile
            </Text>
            <Text style={[styles.subtitle, { color: muted }]}>
              Crew will see your name in chat. Until a photo is uploaded, your
              initials stand in as your avatar.
            </Text>
          </VStack>

          <VStack space={3} alignItems="center">
            <UserAvatar name={previewName} imageUri={photoUri} size={96} />
            <BaseButton
              title={photoUri ? "Change photo" : "Add profile photo"}
              variety="tertiary"
              btnWidth="auto"
              onPress={() => void onPickPhoto()}
            />
            <Text style={[styles.hint, { color: muted }]}>
              Photo sync to the server is next — initials are used in chat for
              now{photoUri ? " (preview only on this device)" : ""}.
            </Text>
          </VStack>

          <VStack space={2} alignItems="stretch" w="100%">
            <Text style={[styles.label, { color: text }]}>Display name</Text>
            <BaseInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="First Last"
              autoCapitalize="words"
              autoCorrect
              autoFocus
              returnKeyType="done"
              onSubmitEditing={onContinue}
            />
            <Text style={[styles.hint, { color: muted }]}>
              Shown in group chat as first name + last initial (e.g. Ada L.).
            </Text>
            {user?.email ? (
              <Text style={[styles.hint, { color: muted }]}>{user.email}</Text>
            ) : null}
          </VStack>

          {error ? (
            <Text style={[styles.error, { color: "#dc2626" }]}>{error}</Text>
          ) : null}

          <BaseButton
            title={saving ? "Saving…" : "Continue"}
            variety="primary"
            btnWidth="100%"
            isDisabled={saving}
            onPress={onContinue}
          />
        </VStack>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    justifyContent: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
  hint: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
  error: {
    fontSize: 14,
    textAlign: "center",
  },
});
