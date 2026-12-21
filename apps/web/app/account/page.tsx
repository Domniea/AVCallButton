"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Box, HStack, Text, VStack } from "@chakra-ui/react";
import { useDispatch, useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import { fetchAuthSession } from "aws-amplify/auth";
import { getIdToken } from "@av/auth-client";

import type { AppDispatch, RootState } from "@av/store";
import { sendTestPush } from "@av/store";
import {
  completeAvatarUploadThunk,
  deleteAvatarThunk,
  logoutThunk,
  updateMeThunk,
} from "@av/store/src/auth";

import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseInput } from "@/components/reusable/BaseInput";
import { PageShell } from "@/components/reusable/PageShell";
import { UserAvatar } from "@/components/reusable/UserAvatar";
import {
  SettingsGrid,
  SettingsPanel,
} from "@/components/settings/SettingsPanel";
import { useColorMode } from "@/components/ui/color-mode";
import {
  prepareProfileAvatar,
  uploadProfileAvatarBytes,
} from "@/lib/profileAvatar";
import { registerForWebPush } from "@/lib/push/registerWebPush";

type NotificationPermissionState = NotificationPermission | "unsupported";

function readNotificationPermission(): NotificationPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export default function AccountPage() {
  const dispatch = useDispatch<AppDispatch>();
  const router = useRouter();
  const { colorMode, setColorMode } = useColorMode();
  const authStatus = useSelector((state: RootState) => state.auth.status);
  const user = useSelector((state: RootState) => state.auth.user);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [permission, setPermission] = useState<NotificationPermissionState>(
    "default",
  );
  const [enableStatus, setEnableStatus] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [isEnabling, setIsEnabling] = useState(false);
  const [isTesting, setIsTesting] = useState(false);

  const [displayNameDraft, setDisplayNameDraft] = useState("");
  const [profileStatus, setProfileStatus] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      router.replace("/");
    }
  }, [authStatus, router]);

  useEffect(() => {
    setPermission(readNotificationPermission());
  }, []);

  useEffect(() => {
    setDisplayNameDraft(user?.displayName ?? "");
  }, [user?.displayName]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const headerName =
    user?.displayName?.trim() || user?.email || user?.id || "Account";

  const onLogout = async () => {
    try {
      await dispatch(logoutThunk()).unwrap();
      router.replace("/");
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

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

  const onPickPhoto = useCallback(() => {
    setProfileStatus(null);
    fileInputRef.current?.click();
  }, []);

  const onFileSelected = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setUploadingPhoto(true);
      setProfileStatus(null);
      try {
        const prepared = await prepareProfileAvatar(file);
        setLocalPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return prepared.previewUrl;
        });
        const token = await getIdToken();
        if (!token) throw new Error("No access token");
        const uploaded = await uploadProfileAvatarBytes(token, prepared);
        await dispatch(completeAvatarUploadThunk(uploaded)).unwrap();
        setProfileStatus("Profile photo updated.");
        setLocalPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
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
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    },
    [dispatch],
  );

  const onRemovePhoto = useCallback(() => {
    setUploadingPhoto(true);
    setProfileStatus(null);
    void dispatch(deleteAvatarThunk())
      .unwrap()
      .then(() => {
        setLocalPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
        setProfileStatus("Profile photo removed.");
      })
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

  const onEnableNotifications = useCallback(async () => {
    setIsEnabling(true);
    setEnableStatus(null);
    try {
      const session = await fetchAuthSession();
      const authToken = session.tokens?.idToken?.toString();
      if (!authToken) {
        setEnableStatus("Not signed in.");
        return;
      }

      await registerForWebPush(authToken);
      const nextPermission = readNotificationPermission();
      setPermission(nextPermission);

      if (nextPermission === "granted") {
        setEnableStatus(
          "Notifications enabled for this browser. Try Send test ping next.",
        );
      } else if (nextPermission === "denied") {
        setEnableStatus(
          "Blocked in the browser. Use the lock icon in the address bar → Notifications → Allow.",
        );
      } else {
        setEnableStatus("Permission was not granted.");
      }
    } catch (error) {
      console.error("Failed to enable notifications:", error);
      setEnableStatus("Could not enable notifications. Check the console.");
    } finally {
      setIsEnabling(false);
    }
  }, []);

  const onSendTestPing = useCallback(async () => {
    setIsTesting(true);
    setTestStatus(null);
    try {
      const session = await fetchAuthSession();
      const authToken = session.tokens?.idToken?.toString();
      if (!authToken) {
        setTestStatus("Not signed in.");
        return;
      }

      await registerForWebPush(authToken);
      setPermission(readNotificationPermission());

      const result = await sendTestPush(authToken);
      if (result.sent > 0) {
        setTestStatus(
          `Sent ${result.sent} push${result.sent === 1 ? "" : "es"}. If you don’t see a banner, check macOS System Settings → Notifications → Chrome (or Safari).`,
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

  if (authStatus === "idle" || authStatus === "loading") {
    return (
      <Box
        height="100vh"
        bg="bg"
        display="flex"
        alignItems="center"
        justifyContent="center"
      >
        <Text color="gray.500">Checking session…</Text>
      </Box>
    );
  }

  if (authStatus === "unauthenticated") {
    return null;
  }

  const avatarPreview = localPreviewUrl ?? user?.avatarUrl ?? null;

  return (
    <PageShell
      title="Account"
      maxW="1120px"
      subtitle={user?.email ?? user?.id}
      backHref="/dashboard"
      backLabel="Dashboard"
      headerRight={
        <BaseButton variety="secondary" btnWidth="auto" onClick={onLogout}>
          Log out
        </BaseButton>
      }
    >
      <SettingsGrid>
        <SettingsPanel
          wide
          title="Profile"
          description="How you show up in chat and across the app."
        >
          <HStack
            align={{ base: "stretch", md: "flex-start" }}
            gap={6}
            flexWrap="wrap"
          >
            <VStack align="center" gap={3} minW="140px">
              <UserAvatar
                name={headerName}
                imageUri={avatarPreview}
                size={96}
              />
              <HStack gap={2} flexWrap="wrap" justify="center">
                <BaseButton
                  variety="tertiary"
                  btnWidth="auto"
                  disabled={uploadingPhoto}
                  onClick={onPickPhoto}
                >
                  {uploadingPhoto
                    ? "Uploading…"
                    : user?.avatarUrl || localPreviewUrl
                      ? "Change photo"
                      : "Add photo"}
                </BaseButton>
                {user?.avatarUrl || localPreviewUrl ? (
                  <BaseButton
                    variety="tertiary"
                    btnWidth="auto"
                    disabled={uploadingPhoto}
                    onClick={onRemovePhoto}
                  >
                    Remove
                  </BaseButton>
                ) : null}
              </HStack>
            </VStack>

            <VStack align="stretch" gap={3} flex={1} minW="220px">
              <Text fontSize="sm" fontWeight="600" color="text">
                Display name
              </Text>
              <BaseInput
                value={displayNameDraft}
                onChange={(e) => setDisplayNameDraft(e.target.value)}
                placeholder="First Last"
                autoComplete="name"
              />
              <Text fontSize="xs" color="gray.500">
                Shown in group chat as first name + last initial (e.g. Sevro B.).
              </Text>
              <HStack>
                <BaseButton
                  variety="primary"
                  btnWidth="auto"
                  disabled={savingProfile}
                  onClick={onSaveDisplayName}
                >
                  {savingProfile ? "Saving…" : "Save name"}
                </BaseButton>
              </HStack>
              {profileStatus ? (
                <Text fontSize="sm" color="text">
                  {profileStatus}
                </Text>
              ) : null}
            </VStack>
          </HStack>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            style={{ display: "none" }}
            onChange={(e) => void onFileSelected(e.target.files?.[0])}
          />
        </SettingsPanel>

        <SettingsPanel
          title="Appearance"
          description="Theme for this browser."
        >
          <HStack gap={2} flexWrap="wrap">
            <BaseButton
              variety={colorMode === "light" ? "primary" : "secondary"}
              btnWidth="auto"
              onClick={() => setColorMode("light")}
            >
              Light
            </BaseButton>
            <BaseButton
              variety={colorMode === "dark" ? "primary" : "secondary"}
              btnWidth="auto"
              onClick={() => setColorMode("dark")}
            >
              Dark
            </BaseButton>
          </HStack>
        </SettingsPanel>

        <SettingsPanel
          title="Notifications"
          description={`Browser permission: ${permission}`}
        >
          <VStack align="stretch" gap={3}>
            <Text fontSize="sm" color="gray.500">
              Enable pushes in this browser, then send a test through the API.
            </Text>
            <HStack gap={3} flexWrap="wrap">
              <BaseButton
                variety="secondary"
                btnWidth="auto"
                disabled={isEnabling}
                onClick={() => void onEnableNotifications()}
              >
                {isEnabling ? "Enabling…" : "Enable"}
              </BaseButton>
              <BaseButton
                variety="primary"
                btnWidth="auto"
                disabled={isTesting}
                onClick={() => void onSendTestPing()}
              >
                {isTesting ? "Sending…" : "Test ping"}
              </BaseButton>
            </HStack>
            {enableStatus ? (
              <Text fontSize="sm" color="text">
                {enableStatus}
              </Text>
            ) : null}
            {testStatus ? (
              <Text fontSize="sm" color="text">
                {testStatus}
              </Text>
            ) : null}
          </VStack>
        </SettingsPanel>
      </SettingsGrid>
    </PageShell>
  );
}
