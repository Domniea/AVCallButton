import React, { useCallback, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getIdToken } from "@av/auth-client";

import type { AppDispatch, RootState } from "@av/store";
import {
  completeAvatarUploadThunk,
  deleteAvatarThunk,
  updateMeThunk,
} from "@av/store/src/auth";
import {
  pickProfileAvatarSource,
  uploadProfileAvatarBytes,
  type AvatarCropSource,
} from "../../lib/profileAvatar";

import { AvatarCropModal } from "../../../components/AvatarCropModal";
import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { BaseInput } from "../../../components/BaseInput";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { UserAvatar } from "../../../components/UserAvatar";
import { HStack, Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";

export default function SettingsProfile() {
  const dispatch = useDispatch<AppDispatch>();
  const { text, muted } = useThemeColors();
  const user = useSelector((state: RootState) => state.auth.user);

  const [displayNameDraft, setDisplayNameDraft] = useState("");
  const [profileStatus, setProfileStatus] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [cropSource, setCropSource] = useState<AvatarCropSource | null>(null);

  useEffect(() => {
    setDisplayNameDraft(user?.displayName ?? "");
  }, [user?.displayName]);

  const headerName =
    user?.displayName?.trim() || user?.email || user?.id || "Account";

  const onSaveDisplayName = useCallback(() => {
    const next = displayNameDraft.trim().replace(/\s+/g, " ");
    if (next.length < 1 || next.length > 80) {
      setProfileStatus("Name must be 1–80 characters.");
      return;
    }
    setSavingProfile(true);
    setProfileStatus(null);
    void dispatch(updateMeThunk({ displayName: next }))
      .unwrap()
      .then(() =>
        setProfileStatus("Saved. New chat messages will use this name."),
      )
      .catch((err: unknown) => {
        setProfileStatus(
          typeof err === "string" ? err : "Could not save display name.",
        );
      })
      .finally(() => setSavingProfile(false));
  }, [dispatch, displayNameDraft]);

  const onChangePhoto = useCallback(() => {
    setProfileStatus(null);
    void (async () => {
      try {
        const source = await pickProfileAvatarSource();
        if (source) setCropSource(source);
      } catch (err: unknown) {
        setProfileStatus(
          typeof err === "string"
            ? err
            : err instanceof Error
              ? err.message
              : "Could not open photo library.",
        );
      }
    })();
  }, []);

  const onCropConfirm = useCallback(
    (picked: { uri: string; contentType: string }) => {
      setCropSource(null);
      setUploadingPhoto(true);
      setProfileStatus(null);
      void (async () => {
        try {
          const token = await getIdToken();
          if (!token) throw new Error("No access token");
          const uploaded = await uploadProfileAvatarBytes(token, picked);
          await dispatch(completeAvatarUploadThunk(uploaded)).unwrap();
          setProfileStatus("Profile photo updated.");
        } catch (err: unknown) {
          setProfileStatus(
            typeof err === "string"
              ? err
              : err instanceof Error
                ? err.message
                : "Could not update profile photo.",
          );
        } finally {
          setUploadingPhoto(false);
        }
      })();
    },
    [dispatch],
  );

  const onRemovePhoto = useCallback(() => {
    setUploadingPhoto(true);
    setProfileStatus(null);
    void dispatch(deleteAvatarThunk())
      .unwrap()
      .then(() => setProfileStatus("Profile photo removed."))
      .catch((err: unknown) => {
        setProfileStatus(
          typeof err === "string"
            ? err
            : err instanceof Error
              ? err.message
              : "Could not remove profile photo.",
        );
      })
      .finally(() => setUploadingPhoto(false));
  }, [dispatch]);

  return (
    <ScreenLayout title="Profile" showBack showMenu={false} maxW="640">
      <BaseCard variant="elevated">
        <VStack space={4} alignItems="center">
          <UserAvatar
            name={headerName}
            imageUri={user?.avatarUrl}
            size={96}
          />
          <HStack space={2} flexWrap="wrap" justifyContent="center">
            <BaseButton
              title={
                uploadingPhoto
                  ? "Uploading…"
                  : user?.avatarUrl
                    ? "Change photo"
                    : "Add photo"
              }
              variety="tertiary"
              btnWidth="auto"
              isDisabled={uploadingPhoto}
              onPress={onChangePhoto}
            />
            {user?.avatarUrl ? (
              <BaseButton
                title="Remove photo"
                variety="tertiary"
                btnWidth="auto"
                isDisabled={uploadingPhoto}
                onPress={onRemovePhoto}
              />
            ) : null}
          </HStack>
        </VStack>
      </BaseCard>

      <BaseCard title="Display name" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
          <Text fontSize="sm" color={muted}>
            Shown in group chat as first name + last initial (e.g. Sevro B.). Your
            photo appears next to messages.
          </Text>
          <BaseInput
            value={displayNameDraft}
            onChangeText={setDisplayNameDraft}
            placeholder="First Last"
            autoCapitalize="words"
            autoCorrect
            returnKeyType="done"
            onSubmitEditing={onSaveDisplayName}
          />
          <Text fontSize="xs" color={muted}>
            {user?.email ?? ""}
          </Text>
          <HStack>
            <BaseButton
              title={savingProfile ? "Saving…" : "Save name"}
              variety="primary"
              btnWidth="auto"
              isDisabled={savingProfile}
              onPress={onSaveDisplayName}
            />
          </HStack>
          {profileStatus ? (
            <Text fontSize="sm" color={text}>
              {profileStatus}
            </Text>
          ) : null}
        </VStack>
      </BaseCard>

      <AvatarCropModal
        source={cropSource}
        onCancel={() => setCropSource(null)}
        onConfirm={onCropConfirm}
      />
    </ScreenLayout>
  );
}
