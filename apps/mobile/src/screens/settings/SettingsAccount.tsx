import React, { useCallback, useState } from "react";
import { Alert } from "react-native";
import { useDispatch, useSelector } from "react-redux";
import { updatePassword } from "@av/auth-client";

import type { AppDispatch, RootState } from "@av/store";
import { deleteAccountThunk } from "@av/store/src/auth";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { BaseInput } from "../../../components/BaseInput";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { clearLastSession } from "../../lib/lastSession";

export default function SettingsAccount() {
  const dispatch = useDispatch<AppDispatch>();
  const { text, muted } = useThemeColors();
  const user = useSelector((state: RootState) => state.auth.user);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const onChangePassword = useCallback(() => {
    if (newPassword.length < 8) {
      setPasswordStatus("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus("New passwords do not match.");
      return;
    }
    setSavingPassword(true);
    setPasswordStatus(null);
    void (async () => {
      try {
        await updatePassword(oldPassword, newPassword);
        setOldPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setPasswordStatus("Password updated.");
      } catch (err) {
        console.error("Change password failed:", err);
        setPasswordStatus(
          "Could not change password. Check your current password and try again.",
        );
      } finally {
        setSavingPassword(false);
      }
    })();
  }, [confirmPassword, newPassword, oldPassword]);

  const onDeleteAccount = useCallback(() => {
    Alert.alert(
      "Delete account?",
      "This permanently deletes your AV Call Button account, profile, and push registrations. Workspace memberships are removed. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete account",
          style: "destructive",
          onPress: () => {
            setDeleting(true);
            void (async () => {
              try {
                await dispatch(deleteAccountThunk()).unwrap();
                await clearLastSession();
              } catch (err) {
                console.error("Delete account failed:", err);
                Alert.alert(
                  "Delete failed",
                  typeof err === "string"
                    ? err
                    : "Could not delete your account. Try again or contact support.",
                );
              } finally {
                setDeleting(false);
              }
            })();
          },
        },
      ],
    );
  }, [dispatch]);

  return (
    <ScreenLayout title="Account" showBack showMenu={false} maxW="640">
      <BaseCard title="Signed in" titleAlign="start" variant="outline">
        <Text fontSize="sm" color={muted}>
          {user?.email ?? "—"}
        </Text>
      </BaseCard>

      <BaseCard title="Change password" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
          <BaseInput
            value={oldPassword}
            onChangeText={setOldPassword}
            placeholder="Current password"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <BaseInput
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="New password"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <BaseInput
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Confirm new password"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <BaseButton
            title={savingPassword ? "Updating…" : "Update password"}
            variety="primary"
            btnWidth="auto"
            isDisabled={savingPassword}
            onPress={onChangePassword}
          />
          {passwordStatus ? (
            <Text fontSize="sm" color={text}>
              {passwordStatus}
            </Text>
          ) : null}
        </VStack>
      </BaseCard>

      <BaseCard title="Delete account" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
          <Text fontSize="sm" color={muted}>
            Required for App Store account deletion. Removes your login, profile
            photo, and device push tokens from AV Call Button.
          </Text>
          <BaseButton
            title={deleting ? "Deleting…" : "Delete my account"}
            variety="secondary"
            btnWidth="100%"
            isDisabled={deleting}
            onPress={onDeleteAccount}
          />
        </VStack>
      </BaseCard>
    </ScreenLayout>
  );
}
