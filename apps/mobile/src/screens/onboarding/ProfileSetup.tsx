import React, { useCallback, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import { getIdToken } from "@av/auth-client";

import type { AppDispatch, RootState } from "@av/store";
import {
  completeAvatarUploadThunk,
  updateMeThunk,
} from "@av/store/src/auth";

import { AvatarCropModal } from "../../../components/AvatarCropModal";
import { BaseButton } from "../../../components/BaseButton";
import { BaseInput } from "../../../components/BaseInput";
import { UserAvatar } from "../../../components/UserAvatar";
import { VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import {
  pickProfileAvatarSource,
  uploadProfileAvatarBytes,
  type AvatarCropSource,
} from "../../lib/profileAvatar";

/**
 * First-run profile gate: display name required; photo optional.
 */
export default function ProfileSetup() {
  const dispatch = useDispatch<AppDispatch>();
  const insets = useSafeAreaInsets();
  const { bg, text, muted } = useThemeColors();
  const user = useSelector((state: RootState) => state.auth.user);

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoContentType, setPhotoContentType] = useState<string | null>(null);
  const [cropSource, setCropSource] = useState<AvatarCropSource | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const previewName = useMemo(() => {
    const trimmed = displayName.trim();
    return trimmed || user?.email || "You";
  }, [displayName, user?.email]);

  const onPickPhoto = useCallback(async () => {
    setError(null);
    try {
      const source = await pickProfileAvatarSource();
      if (source) setCropSource(source);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not open photo library.",
      );
    }
  }, []);

  const saveProfile = useCallback(
    (includePhoto: boolean) => {
      const next = displayName.trim().replace(/\s+/g, " ");
      if (next.length < 1 || next.length > 80) {
        setError("Enter your name (1–80 characters).");
        return;
      }
      setSaving(true);
      setError(null);
      void (async () => {
        try {
          await dispatch(updateMeThunk({ displayName: next })).unwrap();
          if (includePhoto && photoUri && photoContentType) {
            const token = await getIdToken();
            if (!token) throw new Error("No access token");
            const uploaded = await uploadProfileAvatarBytes(token, {
              uri: photoUri,
              contentType: photoContentType,
            });
            await dispatch(completeAvatarUploadThunk(uploaded)).unwrap();
          }
        } catch (err: unknown) {
          setError(
            typeof err === "string"
              ? err
              : err instanceof Error
                ? err.message
                : "Could not save your profile.",
          );
        } finally {
          setSaving(false);
        }
      })();
    },
    [dispatch, displayName, photoContentType, photoUri],
  );

  const onContinue = useCallback(() => {
    saveProfile(Boolean(photoUri && photoContentType));
  }, [photoContentType, photoUri, saveProfile]);

  /** Name only — photo stays optional (sims / no camera). */
  const onPickLater = useCallback(() => {
    setPhotoUri(null);
    setPhotoContentType(null);
    saveProfile(false);
  }, [saveProfile]);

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
              Crew will see your name and photo in chat. Initials are used until
              you add a photo.
            </Text>
          </VStack>

          <VStack space={3} alignItems="center">
            <UserAvatar name={previewName} imageUri={photoUri} size={96} />
            <BaseButton
              title={photoUri ? "Change photo" : "Add profile photo"}
              variety="tertiary"
              btnWidth="auto"
              isDisabled={saving}
              onPress={() => void onPickPhoto()}
            />
            <BaseButton
              title="Pick later"
              variety="tertiary"
              btnWidth="auto"
              isDisabled={saving}
              onPress={onPickLater}
            />
            <Text style={[styles.hint, { color: muted }]}>
              Photo is optional. Sims and devices without a camera can skip —
              add one anytime in Settings.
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
              Shown in group chat as first name + last initial (e.g. Sevro B.).
            </Text>
            {user?.email ? (
              <Text style={[styles.hint, { color: muted }]}>{user.email}</Text>
            ) : null}
          </VStack>

          {error ? (
            <Text style={[styles.error, { color: "#dc2626" }]}>{error}</Text>
          ) : null}

          <BaseButton
            title={
              saving
                ? "Saving…"
                : photoUri
                  ? "Continue with photo"
                  : "Continue"
            }
            variety="primary"
            btnWidth="100%"
            isDisabled={saving}
            onPress={onContinue}
          />
        </VStack>
      </ScrollView>

      <AvatarCropModal
        source={cropSource}
        onCancel={() => setCropSource(null)}
        onConfirm={(picked) => {
          setPhotoUri(picked.uri);
          setPhotoContentType(picked.contentType);
          setCropSource(null);
        }}
      />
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
