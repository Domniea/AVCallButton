import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useDispatch } from "react-redux";

import type { AppDispatch, Role } from "@av/store";
import {
  BULK_STAFF_EMAIL_CAP,
  createWorkspaceInviteThunk,
  fetchWorkspaceInvitesThunk,
  parseBulkStaffEmails,
  roleRank,
} from "@av/store";

import { BaseBottomSheet } from "../../../components/BaseBottomSheet";
import { BaseButton } from "../../../components/BaseButton";
import { BaseInput } from "../../../components/BaseInput";
import {
  Box,
  HStack,
  Text,
  VStack,
  useColorModeValue,
} from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";

function roleFromRank(rank: number): Role | null {
  const entry = (Object.entries(roleRank) as Array<[Role, number]>).find(
    ([, value]) => value === rank,
  );
  return entry?.[0] ?? null;
}

type RankOption = { rank: number; label: string };

type InviteWorkspaceModalProps = {
  isOpen: boolean;
  workspaceId: string;
  rankOptions: RankOption[];
  onClose: () => void;
  onSent?: (message: string) => void;
};

export default function InviteWorkspaceModal({
  isOpen,
  workspaceId,
  rankOptions,
  onClose,
  onSent,
}: InviteWorkspaceModalProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { text, muted } = useThemeColors();
  const surface = useColorModeValue("white", "gray.900");

  const [inviteRaw, setInviteRaw] = useState("");
  const [inviteRank, setInviteRank] = useState(roleRank.crew);
  const [roleSheetOpen, setRoleSheetOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  const preview = useMemo(
    () => parseBulkStaffEmails(inviteRaw),
    [inviteRaw],
  );

  const selectedRoleLabel =
    rankOptions.find((o) => o.rank === inviteRank)?.label ?? "Crew";

  useEffect(() => {
    if (!isOpen) return;
    setInviteRaw("");
    setInviteRank(roleRank.crew);
    setRoleSheetOpen(false);
    setSending(false);
    setProgress(null);
  }, [isOpen]);

  const handleClose = useCallback(() => {
    if (sending) return;
    setRoleSheetOpen(false);
    onClose();
  }, [onClose, sending]);

  const openRoleSheet = useCallback(() => {
    if (preview.emails.length === 0) {
      Alert.alert("Enter an email", "Add at least one valid email first.");
      return;
    }
    Keyboard.dismiss();
    // Let the email RN Modal dismiss before Actionsheet mounts its own
    // (same-tick swap often fails on Android).
    setTimeout(() => setRoleSheetOpen(true), 50);
  }, [preview.emails.length]);

  const onSend = useCallback(async () => {
    const role = roleFromRank(inviteRank);
    if (!role) {
      Alert.alert("Pick a role", "Choose a workspace role before inviting.");
      return;
    }
    if (preview.emails.length === 0) {
      Alert.alert("Enter an email", "Add at least one valid email.");
      return;
    }

    setSending(true);
    setProgress({ done: 0, total: preview.emails.length });
    let sent = 0;
    let failed = 0;
    const failures: string[] = [];

    for (let i = 0; i < preview.emails.length; i++) {
      const email = preview.emails[i]!;
      try {
        await dispatch(
          createWorkspaceInviteThunk({
            workspaceId,
            email,
            role,
          }),
        ).unwrap();
        sent += 1;
      } catch (err) {
        failed += 1;
        failures.push(
          `${email}: ${typeof err === "string" ? err : "failed"}`,
        );
      }
      setProgress({ done: i + 1, total: preview.emails.length });
    }

    setSending(false);
    setProgress(null);
    setRoleSheetOpen(false);
    void dispatch(fetchWorkspaceInvitesThunk(workspaceId));

    if (failed === 0) {
      const message =
        sent === 1
          ? `Invite sent to ${preview.emails[0]}.`
          : `Invites sent to ${sent} people.`;
      onSent?.(message);
      onClose();
      return;
    }
    if (sent === 0) {
      Alert.alert(
        "Could not invite",
        failures.slice(0, 3).join("\n") || "Try again.",
      );
      return;
    }
    onSent?.(`Sent ${sent}, failed ${failed}.`);
    Alert.alert("Some invites failed", failures.slice(0, 5).join("\n"));
    onClose();
  }, [
    dispatch,
    inviteRank,
    onClose,
    onSent,
    preview.emails,
    workspaceId,
  ]);

  const emailSummary =
    preview.emails.length === 1
      ? preview.emails[0]
      : `${preview.emails.length} people`;

  const submitLabel = sending
    ? "Sending…"
    : preview.emails.length > 1
      ? `Invite ${preview.emails.length} as ${selectedRoleLabel}`
      : `Invite as ${selectedRoleLabel}`;

  // Actionsheet also uses an RN Modal — nesting it under the email modal
  // means Continue appears to do nothing. Hide the email modal first.
  const emailModalVisible = isOpen && !roleSheetOpen;
  const roleSheetVisible = isOpen && roleSheetOpen;

  return (
    <>
      <RNModal
        visible={emailModalVisible}
        transparent
        animationType="fade"
        onRequestClose={handleClose}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.overlay}>
            <Pressable style={styles.backdrop} onPress={handleClose} />
            <Box
              bg={surface}
              borderRadius="xl"
              mx={4}
              p={5}
              maxW="440"
              w="100%"
              alignSelf="center"
              shadow="card"
              maxH="90%"
            >
              <HStack
                justifyContent="space-between"
                alignItems="center"
                mb={4}
              >
                <Text fontSize="lg" fontWeight="semibold" color={text}>
                  Invite to workspace
                </Text>
                <Pressable
                  onPress={handleClose}
                  hitSlop={12}
                  disabled={sending}
                >
                  <Text fontSize="xl" color={muted}>
                    ×
                  </Text>
                </Pressable>
              </HStack>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                style={styles.scroll}
              >
                <VStack space={4} alignItems="stretch">
                  <Text fontSize="sm" color={muted}>
                    Internal org access. Paste multiple emails if needed (up
                    to {BULK_STAFF_EMAIL_CAP}).
                  </Text>

                  <BaseInput
                    label={preview.emails.length > 1 ? "Emails" : "Email"}
                    value={inviteRaw}
                    onChangeText={setInviteRaw}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="email@company.com"
                    multiline
                    numberOfLines={4}
                    editable={!sending}
                    style={styles.textarea}
                  />

                  {inviteRaw.trim() ? (
                    <Text fontSize="sm" color={muted}>
                      {preview.emails.length} ready
                      {preview.duplicatesRemoved
                        ? ` · ${preview.duplicatesRemoved} duplicate${preview.duplicatesRemoved === 1 ? "" : "s"} removed`
                        : ""}
                      {preview.invalid.length
                        ? ` · ${preview.invalid.length} invalid`
                        : ""}
                      {preview.truncated
                        ? ` · capped at ${BULK_STAFF_EMAIL_CAP}`
                        : ""}
                    </Text>
                  ) : null}

                  {progress ? (
                    <Text fontSize="sm" color={muted}>
                      Inviting {progress.done} / {progress.total}…
                    </Text>
                  ) : null}
                </VStack>
              </ScrollView>

              <HStack space={3} mt={6} justifyContent="flex-end">
                <BaseButton
                  title="Cancel"
                  variety="tertiary"
                  btnWidth="auto"
                  isDisabled={sending}
                  onPress={handleClose}
                />
                <BaseButton
                  title="Continue"
                  variety="primary"
                  btnWidth="auto"
                  isDisabled={sending || preview.emails.length === 0}
                  onPress={openRoleSheet}
                />
              </HStack>
            </Box>
          </View>
        </KeyboardAvoidingView>
      </RNModal>

      <BaseBottomSheet
        isOpen={roleSheetVisible}
        onClose={() => {
          if (sending) return;
          // Back to email step (keeps what they typed).
          setRoleSheetOpen(false);
        }}
        title="Workspace role"
        subtitle={`Invite ${emailSummary}`}
        variant="options"
        closeOnItemPress={false}
        showCancel={!sending}
        cancelLabel="Back"
        items={rankOptions.map((opt) => ({
          key: String(opt.rank),
          label: opt.label,
          subtitle:
            opt.rank === roleRank.guest
              ? "Limited org access"
              : opt.rank === roleRank.manager
                ? "Can manage people & settings"
                : undefined,
          selected: inviteRank === opt.rank,
          isDisabled: sending,
          onPress: () => setInviteRank(opt.rank),
        }))}
        footer={
          <View style={styles.sheetFooter}>
            <BaseButton
              title={submitLabel}
              variety="primary"
              btnWidth="100%"
              isDisabled={sending || preview.emails.length === 0}
              onPress={() => void onSend()}
            />
          </View>
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  scroll: {
    maxHeight: 320,
  },
  textarea: {
    minHeight: 88,
    textAlignVertical: "top",
  },
  sheetFooter: {
    width: "100%",
    paddingTop: 4,
  },
});
