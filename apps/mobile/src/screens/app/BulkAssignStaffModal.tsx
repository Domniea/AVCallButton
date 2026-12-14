import React from "react";
import {
  Modal as RNModal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { fetchAuthSession } from "aws-amplify/auth";
import { useDispatch, useSelector } from "react-redux";

import type { AppDispatch, RootState } from "@av/store";
import {
  BULK_STAFF_EMAIL_CAP,
  fetchWorkspaceRolesThunk,
  normalizeStaffEmail,
  parseBulkStaffEmails,
  runBulkAssignStaff,
  summarizeBulkAssignResults,
  type BulkAssignStaffRowResult,
} from "@av/store";
import { fetchRosterThunk } from "@av/store/src/roster/roster.thunks";
import { roleRank } from "@av/store/src/permissions";

import { BaseButton } from "../../../components/BaseButton";
import { BaseInput } from "../../../components/BaseInput";
import { RankOptionPicker } from "../../../components/RankOptionPicker";
import {
  Box,
  HStack,
  Text,
  VStack,
  useColorModeValue,
} from "../../../components/ui/layout";
import { rankOptionsFromRoles } from "../../lib/workspaceRoleLabels";

type BulkAssignStaffModalProps = {
  isOpen: boolean;
  workspaceId: string;
  eventId: string;
  onClose: () => void;
  onDone?: (summary: string) => void;
};

export default function BulkAssignStaffModal({
  isOpen,
  workspaceId,
  eventId,
  onClose,
  onDone,
}: BulkAssignStaffModalProps) {
  const dispatch = useDispatch<AppDispatch>();
  const textColor = useColorModeValue("text", "textDark");
  const surface = useColorModeValue("surface", "surfaceDark");
  const muted = useColorModeValue("muted", "mutedDark");

  const [raw, setRaw] = React.useState("");
  const [inviteRank, setInviteRank] = React.useState(roleRank.crew);
  const [eventRank, setEventRank] = React.useState(roleRank.crew);
  const [busy, setBusy] = React.useState(false);
  const [progress, setProgress] = React.useState<{
    done: number;
    total: number;
  } | null>(null);
  const [results, setResults] = React.useState<BulkAssignStaffRowResult[] | null>(
    null,
  );
  const [error, setError] = React.useState<string | null>(null);

  const workspaceRoles = useSelector(
    (state: RootState) => state.workspace.rolesByWorkspaceId[workspaceId],
  );
  const assignments = useSelector(
    (state: RootState) => state.roster.assignments,
  );
  const pendingInvites = useSelector(
    (state: RootState) => state.roster.pendingInvites,
  );

  const assignableRanks = React.useMemo(
    () =>
      rankOptionsFromRoles(
        [roleRank.guest, roleRank.crew, roleRank.lead, roleRank.manager],
        workspaceRoles,
      ),
    [workspaceRoles],
  );

  const preview = React.useMemo(() => parseBulkStaffEmails(raw), [raw]);

  React.useEffect(() => {
    if (!isOpen) return;
    if (!workspaceRoles?.length) {
      void dispatch(fetchWorkspaceRolesThunk({ workspaceId }));
    }
  }, [dispatch, isOpen, workspaceId, workspaceRoles?.length]);

  const handleClose = () => {
    if (busy) return;
    setRaw("");
    setInviteRank(roleRank.crew);
    setEventRank(roleRank.crew);
    setProgress(null);
    setResults(null);
    setError(null);
    onClose();
  };

  const onSubmit = async () => {
    setError(null);
    setResults(null);
    if (preview.emails.length === 0) {
      setError("Paste at least one valid email.");
      return;
    }

    setBusy(true);
    setProgress({ done: 0, total: preview.emails.length });
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) throw new Error("Not signed in");

      const alreadyOnRoster = [
        ...assignments.map((a) => normalizeStaffEmail(a.email ?? "")),
        ...pendingInvites.map((p) => normalizeStaffEmail(p.email ?? "")),
      ].filter(Boolean);

      const rows = await runBulkAssignStaff({
        token,
        workspaceId,
        eventId,
        emails: preview.emails,
        inviteRank,
        eventRank,
        alreadyOnRoster,
        onProgress: (done, total) => setProgress({ done, total }),
      });

      setResults(rows);
      await dispatch(fetchRosterThunk(eventId)).unwrap();
      onDone?.(summarizeBulkAssignResults(rows));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Bulk assign failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <RNModal
      visible={isOpen}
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
            <HStack justifyContent="space-between" alignItems="center" mb={4}>
              <Text fontSize="lg" fontWeight="semibold" color={textColor}>
                Bulk invite
              </Text>
              <Pressable onPress={handleClose} hitSlop={12} disabled={busy}>
                <Text fontSize="xl" color={muted}>
                  ×
                </Text>
              </Pressable>
            </HStack>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={styles.scroll}
            >
              <VStack space={4}>
                <Text fontSize="sm" color={muted}>
                  Paste emails (one per line, or comma/CSV). Up to{" "}
                  {BULK_STAFF_EMAIL_CAP} per batch.
                </Text>

                <BaseInput
                  label="Emails"
                  value={raw}
                  onChangeText={setRaw}
                  placeholder={"tech1@example.com\ntech2@example.com"}
                  autoCapitalize="none"
                  multiline
                  numberOfLines={6}
                  editable={!busy}
                  style={styles.textarea}
                />

                {raw.trim() ? (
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

                <RankOptionPicker
                  label="Invite level (new to workspace)"
                  value={inviteRank}
                  hint="Sets workspace role and event rank to the same level."
                  options={assignableRanks}
                  onChange={setInviteRank}
                />

                <RankOptionPicker
                  label="Event rank (already in workspace)"
                  value={eventRank}
                  hint="Powers on this event only. Auto-capped per person."
                  options={assignableRanks}
                  onChange={setEventRank}
                />

                {progress && busy ? (
                  <Text fontSize="sm" color={muted}>
                    Assigning {progress.done} / {progress.total}…
                  </Text>
                ) : null}

                {results ? (
                  <VStack space={1}>
                    <Text fontSize="sm" fontWeight="semibold" color={textColor}>
                      Results — {summarizeBulkAssignResults(results)}
                    </Text>
                    {results.map((row) => (
                      <Text
                        key={row.email}
                        fontSize="xs"
                        color={
                          row.outcome === "failed"
                            ? "red.500"
                            : row.outcome === "skipped"
                              ? muted
                              : textColor
                        }
                      >
                        {row.email}: {row.message}
                      </Text>
                    ))}
                  </VStack>
                ) : null}

                {error ? (
                  <Text fontSize="sm" color="red.500">
                    {error}
                  </Text>
                ) : null}
              </VStack>
            </ScrollView>

            <HStack space={3} mt={6} justifyContent="flex-end">
              <BaseButton
                title={results ? "Close" : "Cancel"}
                variety="tertiary"
                btnWidth="auto"
                isDisabled={busy}
                onPress={handleClose}
              />
              {!results ? (
                <BaseButton
                  title={busy ? "Assigning…" : "Assign all"}
                  variety="primary"
                  btnWidth="auto"
                  isDisabled={busy || preview.emails.length === 0}
                  onPress={() => void onSubmit()}
                />
              ) : null}
            </HStack>
          </Box>
        </View>
      </KeyboardAvoidingView>
    </RNModal>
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
    maxHeight: 420,
  },
  textarea: {
    minHeight: 120,
    textAlignVertical: "top",
  },
});
